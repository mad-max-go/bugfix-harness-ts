/**
 * The agent loop — the heart of this project, in plain language:
 *
 *   1. Start a conversation with the issue text and a short system prompt.
 *   2. Send that conversation to the model.
 *   3. If the model asks to use a tool (read a file, edit, run tests, …),
 *      we run the tool, append the result, and go back to step 2.
 *   4. Stop when the model calls "finish", or when we hit the step limit.
 *
 * There is no agent framework here: just a for-loop and a list of messages.
 */

import type { ChatMessage, ModelClient, ModelResponse, Usage } from "./models.ts";
import { ModelError, toAssistantMessage } from "./models.ts";
import { TOOL_SCHEMAS, Tools } from "./tools.ts";
import type { Tracer } from "./tracing.ts";

export const SYSTEM_PROMPT = `You are a careful bug-fix agent working in a local repository snapshot.

You will be given a bug report (a GitHub issue or a text file). Use the tools to
inspect the code, make the smallest correct edit, and run tests.

Rules:
- Stay inside the repository. Paths are relative to the repo root.
- Prefer a unique, exact string replacement with edit_file. If a string is not
  unique, include more surrounding context and try again.
- Use create_file to add a file that does not exist yet. It will not overwrite
  an existing file.
- Do not change tests unless the issue says the tests themselves are wrong.
- Run tests after you edit. If they fail, keep going until they pass or you
  are stuck.
- When you are done — tests passing or not — call the finish tool with a short
  summary and success=true only if the tests passed.
`;

export const MAX_STEPS_DEFAULT = 15;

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
    const messages: ChatMessage[] = [
      { role: "system", content: this.systemPrompt },
      {
        role: "user",
        content:
          "Fix the following issue in the repository.\n\n" +
          `${issueText.trim()}\n\n` +
          "Use the tools to inspect and edit the code, run tests, and call finish when you are done.",
      },
    ];
    const tRun = performance.now();
    this.tracer.event("run_start", { mode: "harness", max_steps: this.maxSteps });
    let promptTokens = 0;
    let completionTokens = 0;
    let lastResponse: ModelResponse | null = null;

    for (let step = 1; step <= this.maxSteps; step++) {
      this.tracer.event("model_request", { step, message_count: messages.length });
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
          ok = true;
          finishSummary = String(tc.arguments.summary ?? "");
          finishSuccess = Boolean(tc.arguments.success);
          resultText = `finished: ${finishSummary}`;
          finished = true;
        } else {
          const executed = await this.tools.execute(tc.name, tc.arguments);
          ok = executed.ok;
          resultText = executed.result;
          if (tc.name === "run_tests") lastTestOutput = resultText;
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
