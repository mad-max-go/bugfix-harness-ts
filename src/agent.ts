/**
 * The agent loop — the heart of this project, in plain language:
 *
 *   1. Start a conversation with the issue, the file list, and a summary of
 *      the tests as they fail right now.
 *   2. Send that conversation to the model.
 *   3. If the model asks to use a tool (read a file, edit, run tests, …),
 *      we run the tool, append the result, and go back to step 2.
 *   4. Stop when the model calls "finish", or when we hit the step limit.
 *
 * Two pieces of bookkeeping matter once the repo no longer fits in one prompt:
 *
 *   - Old tool results are shortened (see context.ts) so a long exploration
 *     does not crowd out the file the model is about to edit.
 *   - "I'm done, and it works" is not accepted until the latest test run
 *     actually passed. The model gets one reminder, then it may stop anyway
 *     so a stuck run cannot loop forever.
 *
 * There is no agent framework here: just a for-loop and a list of messages.
 */

import { messageChars, shrinkConversation } from "./context.ts";
import type { ChatMessage, ModelClient, ModelResponse, Usage } from "./models.ts";
import { ModelError, toAssistantMessage } from "./models.ts";
import { briefTestResult } from "./test-summary.ts";
import { TOOL_SCHEMAS, Tools } from "./tools.ts";
import type { Tracer } from "./tracing.ts";

export const SYSTEM_PROMPT = `You are a careful bug-fix agent working in a copy of a repository.

You will be given a bug report, the list of files, and a summary of the tests as they stand now. Use the tools to inspect the code, make the smallest correct edit, and run the tests.

How to work:
- Start from a failing test. Open that test file, then the function it calls, then the helpers that function imports. The bug is often in a helper, not in the file that shows the symptom.
- Do not read every file. Search for a function or file name first.
- Prefer a small, exact edit_file change. If old_str is not found or is not unique, read the file again and copy the exact text, including spaces.
- Do not change tests unless the issue says the tests themselves are wrong.
- After every edit, run_tests. If they fail, read the failure and keep going.
- Call finish with success=true only after the latest run_tests reported TESTS_PASSED. If you are stuck, call finish with success=false.

Stay inside the repository. Paths are relative to the repo root.
`;

export const MAX_STEPS_DEFAULT = 15;

/** How many times we send the model back to work after it tries to finish early. */
const FINISH_REMINDERS = 1;

export type AgentResult = {
  finished: boolean;
  success: boolean;
  steps: number;
  durationS: number;
  summary: string;
  reason: string;
  testOutput: string;
  lastResponse: ModelResponse | null;
  usageTotals: Usage;
};

export type AgentOptions = {
  maxSteps?: number;
  systemPrompt?: string;
  toolChoice?: "auto" | "none" | "required" | Record<string, unknown> | null;
};

export class Agent {
  readonly model: ModelClient;
  readonly tools: Tools;
  readonly tracer: Tracer;
  readonly maxSteps: number;
  readonly systemPrompt: string;
  readonly toolChoice: AgentOptions["toolChoice"];

  constructor(model: ModelClient, tools: Tools, tracer: Tracer, options: AgentOptions = {}) {
    this.model = model;
    this.tools = tools;
    this.tracer = tracer;
    this.maxSteps = options.maxSteps ?? MAX_STEPS_DEFAULT;
    this.systemPrompt = options.systemPrompt ?? SYSTEM_PROMPT;
    this.toolChoice = options.toolChoice ?? "auto";
  }

  async run(issueText: string): Promise<AgentResult> {
    const tRun = performance.now();
    this.tracer.event("run_start", { mode: "harness", max_steps: this.maxSteps });
    const opening = await this.openingMessage(issueText);
    const messages: ChatMessage[] = [
      { role: "system", content: this.systemPrompt },
      { role: "user", content: opening.text },
    ];
    // The tests we ran before the loop count: a later "success" claim has to
    // beat this, not an imagined green run.
    let testsPassed = opening.testsPassed;
    let finishReminders = 0;
    let promptTokens = 0;
    let completionTokens = 0;
    let lastResponse: ModelResponse | null = null;

    for (let step = 1; step <= this.maxSteps; step++) {
      const shrunk = shrinkConversation(messages);
      if (shrunk.shortened > 0) {
        this.tracer.event("context_shrink", {
          step,
          shortened: shrunk.shortened,
          before_chars: shrunk.before,
          after_chars: shrunk.after,
        });
      }
      this.tracer.event("model_request", {
        step,
        message_count: messages.length,
        context_chars: messageChars(messages),
      });
      const t0 = performance.now();
      let response: ModelResponse;
      try {
        response = await this.model.complete(messages, TOOL_SCHEMAS, this.toolChoice ?? "auto");
      } catch (err) {
        const durationMs = performance.now() - t0;
        const message = err instanceof ModelError ? err.message : String(err);
        this.tracer.event("model_error", {
          step,
          error: message,
          duration_ms: round2(durationMs),
        });
        const result = this.makeResult({
          finished: false,
          success: false,
          steps: step,
          durationS: (performance.now() - tRun) / 1000,
          summary: message,
          reason: "model_error",
          lastResponse,
          usageTotals: sumUsage(promptTokens, completionTokens),
        });
        this.end(result);
        return result;
      }
      const durationMs = performance.now() - t0;
      lastResponse = response;
      if (response.usage) {
        promptTokens += response.usage.prompt_tokens || 0;
        completionTokens += response.usage.completion_tokens || 0;
      }
      // reasoning_content is logged here, but toAssistantMessage() drops it
      // so it never goes back into the conversation.
      this.tracer.event("model_response", {
        step,
        content: response.content,
        reasoning_content: response.reasoning_content,
        tool_calls: response.tool_calls.map((tc) => ({
          id: tc.id,
          name: tc.name,
          arguments: tc.arguments,
        })),
        usage: usageDict(response.usage),
        duration_ms: round2(durationMs),
      });
      messages.push(toAssistantMessage(response));

      if (response.tool_calls.length === 0) {
        messages.push({
          role: "user",
          content: "Please call a tool, or call finish if you are done.",
        });
        continue;
      }

      let finished = false;
      let finishSummary = "";
      let finishSuccess = false;
      let lastTestOutput = "";
      for (const tc of response.tool_calls) {
        this.tracer.event("tool_call", {
          step,
          id: tc.id,
          name: tc.name,
          arguments: tc.arguments,
        });
        const t1 = performance.now();
        let ok: boolean;
        let resultText: string;
        if (tc.name === "finish") {
          const decision = decideFinish(testsPassed, finishReminders);
          if (decision === "remind") {
            finishReminders += 1;
            ok = true;
            resultText = finishReminder();
          } else {
            ok = true;
            finishSummary = String(tc.arguments.summary ?? "");
            finishSuccess = Boolean(tc.arguments.success);
            resultText = `finished: ${finishSummary}`;
            finished = true;
          }
        } else {
          const executed = await this.tools.execute(tc.name, tc.arguments);
          ok = executed.ok;
          resultText = executed.result;
          if (tc.name === "run_tests" && ok) {
            lastTestOutput = resultText;
            testsPassed = testsPassedNow(resultText);
          }
        }
        this.tracer.event("tool_result", {
          step,
          id: tc.id,
          name: tc.name,
          ok,
          result: resultText,
          duration_ms: round2(performance.now() - t1),
        });
        messages.push({
          role: "tool",
          tool_call_id: tc.id,
          content: resultText,
        });
      }

      if (finished) {
        const result = this.makeResult({
          finished: true,
          success: finishSuccess,
          steps: step,
          durationS: (performance.now() - tRun) / 1000,
          summary: finishSummary,
          reason: "finish",
          testOutput: lastTestOutput,
          lastResponse,
          usageTotals: sumUsage(promptTokens, completionTokens),
        });
        this.end(result);
        return result;
      }
    }

    const result = this.makeResult({
      finished: false,
      success: false,
      steps: this.maxSteps,
      durationS: (performance.now() - tRun) / 1000,
      summary: "Reached the max-step limit without calling finish.",
      reason: "max_steps",
      lastResponse,
      usageTotals: sumUsage(promptTokens, completionTokens),
    });
    this.end(result);
    return result;
  }

  /**
   * The model starts knowing the file list and which tests fail. That is the
   * same information a person would collect before reading code, and it saves
   * the first steps for the files that matter. It is not the file contents:
   * those still have to be read with tools.
   */
  private async openingMessage(issueText: string): Promise<{ text: string; testsPassed: boolean }> {
    const listed = await this.timedTool(0, "opening_list", "list_files", { path: "." });
    const tested = await this.timedTool(0, "opening_tests", "run_tests", {});
    const testsPassed = tested.ok && testsPassedNow(tested.result);
    const testNote = tested.ok ? briefTestResult(tested.result) : tested.result;
    const text = [
      "Fix the following issue in the repository.",
      "",
      issueText.trim(),
      "",
      "Files in the repository:",
      listed.result,
      "",
      "Tests just run (summary):",
      testNote,
      "",
      "Trace a failing test into the code it calls, including helpers imported from other files. " +
        "Search or read those files, make a small edit, run tests again, and call finish when you are done.",
    ].join("\n");
    return { text, testsPassed };
  }

  private async timedTool(
    step: number,
    id: string,
    name: string,
    args: Record<string, unknown>,
  ): Promise<{ ok: boolean; result: string }> {
    this.tracer.event("tool_call", { step, id, name, arguments: args });
    const t0 = performance.now();
    const executed = await this.tools.execute(name, args);
    this.tracer.event("tool_result", {
      step,
      id,
      name,
      ok: executed.ok,
      result: executed.result,
      duration_ms: round2(performance.now() - t0),
    });
    return executed;
  }

  private makeResult(
    partial: Omit<AgentResult, "testOutput"> & { testOutput?: string },
  ): AgentResult {
    return { testOutput: "", ...partial };
  }

  private end(result: AgentResult): void {
    this.tracer.event("run_end", {
      mode: "harness",
      finished: result.finished,
      success: result.success,
      steps: result.steps,
      duration_s: Number(result.durationS.toFixed(4)),
      reason: result.reason,
      summary: result.summary,
      usage: usageDict(result.usageTotals),
    });
  }
}

/**
 * Accept a finish when tests have passed, or when we have already reminded
 * the model once. One reminder catches a premature "I'm done". A second
 * finish is accepted so a stuck model can still stop.
 */
export function decideFinish(testsPassed: boolean, remindersSent: number): "stop" | "remind" {
  if (testsPassed) return "stop";
  if (remindersSent >= FINISH_REMINDERS) return "stop";
  return "remind";
}

function finishReminder(): string {
  return (
    "Not finished. Tests have not passed yet, so the session stays open. " +
    "Follow the failing test into the code it calls, including helpers imported from other files. " +
    "Make a small edit, run_tests again, and call finish only after TESTS_PASSED. " +
    "If you are truly stuck after that, call finish again with success=false."
  );
}

function testsPassedNow(result: string): boolean {
  return result.startsWith("TESTS_PASSED");
}

function sumUsage(prompt: number, completion: number): Usage {
  const total = prompt + completion;
  return {
    prompt_tokens: prompt || null,
    completion_tokens: completion || null,
    total_tokens: total || null,
  };
}

function usageDict(usage: Usage | null): Record<string, number | null> | null {
  if (!usage) return null;
  const data = {
    prompt_tokens: usage.prompt_tokens,
    completion_tokens: usage.completion_tokens,
    total_tokens: usage.total_tokens,
  };
  if (data.prompt_tokens === null && data.completion_tokens === null && data.total_tokens === null) {
    return null;
  }
  return data;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
