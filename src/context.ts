/**
 * Keep the conversation from growing without a limit.
 *
 * Every tool result is appended to the message list, and file contents are
 * the bulky part. On a large repo the agent may read many files. If we send
 * all of them back on every later step, the model spends its attention on
 * files it has already moved on from.
 *
 * Before each model call we shorten *old* tool results. The system prompt,
 * the original issue, and the most recent tool results stay whole, because
 * that is what the model needs for the next edit. A shortened result keeps
 * its first lines and says which tool it came from, so the model can call
 * that tool again if it still needs the rest.
 */

import type { ChatMessage } from "./models.ts";

/** About 8k tokens. Enough for the issue, the test summary, and a few files. */
export const CONTEXT_CHAR_BUDGET = 32_000;

/** Tool results newer than this are never shortened. */
export const KEEP_RECENT_TOOL_RESULTS = 6;

const SHORT_KEEP = 400;

export function messageChars(messages: ChatMessage[]): number {
  let total = 0;
  for (const message of messages) {
    total += message.content?.length ?? 0;
    for (const call of message.tool_calls ?? []) {
      total += call.function.name.length + call.function.arguments.length;
    }
  }
  return total;
}

export type ShrinkStats = {
  shortened: number;
  before: number;
  after: number;
};

/**
 * Shorten old tool results in place until the conversation fits the budget,
 * or until only the recent results are left. Returns how much changed.
 */
export function shrinkConversation(
  messages: ChatMessage[],
  budgetChars = CONTEXT_CHAR_BUDGET,
): ShrinkStats {
  const before = messageChars(messages);
  if (before <= budgetChars) return { shortened: 0, before, after: before };

  const toolIndexes: number[] = [];
  messages.forEach((message, index) => {
    if (message.role === "tool") toolIndexes.push(index);
  });

  const protect = new Set(toolIndexes.slice(-KEEP_RECENT_TOOL_RESULTS));
  // The latest test result is the feedback the model is acting on. Keep it
  // even when it is no longer one of the most recent tool calls.
  for (let i = toolIndexes.length - 1; i >= 0; i--) {
    const index = toolIndexes[i]!;
    const content = messages[index]!.content ?? "";
    if (content.startsWith("TESTS_")) {
      protect.add(index);
      break;
    }
  }

  let shortened = 0;
  for (const index of toolIndexes) {
    if (protect.has(index)) continue;
    if (messageChars(messages) <= budgetChars) break;
    const message = messages[index]!;
    const content = message.content ?? "";
    if (content.includes("[shortened ")) continue;
    const next = shortenToolResult(messages, message);
    if (next.length >= content.length) continue;
    messages[index] = { ...message, content: next };
    shortened += 1;
  }

  return { shortened, before, after: messageChars(messages) };
}

function shortenToolResult(messages: ChatMessage[], message: ChatMessage): string {
  const content = message.content ?? "";
  const label = describeToolCall(messages, message.tool_call_id);
  const head = content.slice(0, SHORT_KEEP);
  return (
    `[shortened ${label}; was ${content.length} characters. ` +
    `Call the tool again if you still need the rest.]\n${head}`
  );
}

/** "read_file src/util/sort.ts", looked up from the assistant message that asked. */
function describeToolCall(messages: ChatMessage[], toolCallId: string | undefined): string {
  if (!toolCallId) return "tool result";
  for (const message of messages) {
    for (const call of message.tool_calls ?? []) {
      if (call.id !== toolCallId) continue;
      const name = call.function.name;
      let detail = "";
      try {
        const args = JSON.parse(call.function.arguments) as Record<string, unknown>;
        if (typeof args.path === "string" && args.path) detail = ` ${args.path}`;
        else if (typeof args.pattern === "string" && args.pattern) detail = ` /${args.pattern}/`;
      } catch {
        // A malformed arguments string still has a tool name we can show.
      }
      return `${name}${detail}`;
    }
  }
  return "tool result";
}
