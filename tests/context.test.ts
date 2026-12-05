import { describe, expect, it } from "vitest";
import { messageChars, shrinkConversation, type ShrinkStats } from "../src/context.ts";
import type { ChatMessage } from "../src/models.ts";

function toolMessage(id: string, content: string): ChatMessage {
  return { role: "tool", tool_call_id: id, content };
}

function assistantCall(id: string, name: string, args: Record<string, unknown>): ChatMessage {
  return {
    role: "assistant",
    content: null,
    tool_calls: [
      {
        id,
        type: "function",
        function: { name, arguments: JSON.stringify(args) },
      },
    ],
  };
}

describe("shrinkConversation", () => {
  it("leaves a short conversation unchanged", () => {
    const messages: ChatMessage[] = [
      { role: "system", content: "system" },
      { role: "user", content: "issue" },
      toolMessage("t1", "small result"),
    ];
    const before = messages.map((message) => message.content);
    const stats = shrinkConversation(messages, 10_000);
    expect(stats.shortened).toBe(0);
    expect(messages.map((message) => message.content)).toEqual(before);
  });

  it("shortens old tool results and keeps the recent ones whole", () => {
    const messages: ChatMessage[] = [{ role: "system", content: "system" }, { role: "user", content: "issue" }];
    for (let i = 0; i < 8; i++) {
      messages.push(assistantCall(`c${i}`, "read_file", { path: `src/file${i}.ts` }));
      messages.push(toolMessage(`c${i}`, `contents of file ${i}\n${"x".repeat(2_000)}`));
    }
    const recent = messages[messages.length - 1]!.content;
    const stats: ShrinkStats = shrinkConversation(messages, 5_000);
    expect(stats.shortened).toBeGreaterThan(0);
    expect(stats.after).toBeLessThan(stats.before);
    expect(messages[0]!.content).toBe("system");
    expect(messages[1]!.content).toBe("issue");
    expect(messages[messages.length - 1]!.content).toBe(recent);
    const oldest = messages.find((message) => message.role === "tool")!;
    expect(oldest.content).toContain("[shortened read_file src/file0.ts");
    expect(oldest.content).toContain("Call the tool again");
  });

  it("keeps the latest test result even when it is no longer recent", () => {
    const messages: ChatMessage[] = [
      { role: "system", content: "system" },
      assistantCall("tests", "run_tests", {}),
      toolMessage("tests", `TESTS_FAILED\n${"stack ".repeat(400)}`),
    ];
    const testResult = messages[2]!.content;
    for (let i = 0; i < 8; i++) {
      messages.push(assistantCall(`c${i}`, "read_file", { path: `f${i}.ts` }));
      messages.push(toolMessage(`c${i}`, "y".repeat(2_000)));
    }
    shrinkConversation(messages, 4_000);
    expect(messages[2]!.content).toBe(testResult);
  });

  it("counts tool-call arguments as well as message text", () => {
    const messages: ChatMessage[] = [assistantCall("c", "read_file", { path: "src/util/sort.ts" })];
    expect(messageChars(messages)).toBeGreaterThan("src/util/sort.ts".length);
  });
});
