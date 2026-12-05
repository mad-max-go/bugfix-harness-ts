/**
 * Pretty-print a JSONL trace file:
 *   npx tsx src/show-trace.ts eval_results/traces/01_sum_to_n_harness.jsonl
 *
 * This is just a viewer — it does not re-run the agent.
 */

import path from "node:path";
import { loadEvents } from "./tracing.ts";

// Trace timestamps are stored in UTC. Display them in the user's zone.
const DISPLAY_ZONE = "Asia/Calcutta";

function formatClock(ts: unknown): string {
  if (typeof ts !== "string" || !ts) return "";
  const ms = Date.parse(ts);
  if (Number.isNaN(ms)) return ts.length >= 19 ? ts.slice(11, 19) : ts;
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: DISPLAY_ZONE,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
    timeZoneName: "short",
  }).formatToParts(new Date(ms));
  const get = (type: string) => parts.find((p) => p.type === type)?.value || "";
  return `${get("hour")}:${get("minute")}:${get("second")} ${get("timeZoneName") || "Asia/Calcutta"}`;
}

function clip(text: unknown, width = 800): string {
  if (text === null || text === undefined) return "";
  const rendered = typeof text === "string" ? text : JSON.stringify(text);
  if (rendered.length <= width) return rendered;
  return `${rendered.slice(0, width)}...[${rendered.length - width} more chars]`;
}

function indent(text: string, prefix = "         "): string {
  return text
    .split("\n")
    .map((line) => (line ? prefix + line : prefix.trimEnd()))
    .join("\n");
}

export function formatEvent(event: Record<string, unknown>): string {
  const kind = String(event.event ?? "?");
  const header = `${formatClock(event.ts)}  ${kind.toUpperCase()}`;

  if (kind === "config") {
    return (
      `${header}  model=${event.model}  sandbox=${event.sandbox_mode}\n` +
      `         repo=${event.repo}\n` +
      `         issue=${event.issue}`
    );
  }
  if (kind === "run_start") {
    const extras = ["mode", "max_steps", "file_count"]
      .filter((k) => k in event)
      .map((k) => `${k}=${event[k]}`)
      .join(", ");
    return `${header}  ${extras}`.trimEnd();
  }
  if (kind === "model_request") {
    const chars = event.context_chars !== undefined ? `  chars=${event.context_chars}` : "";
    return `${header}  step=${event.step}  messages=${event.message_count}${chars}`;
  }
  if (kind === "context_shrink") {
    return (
      `${header}  step=${event.step}  shortened=${event.shortened}  ` +
      `${event.before_chars} -> ${event.after_chars} chars`
    );
  }
  if (kind === "model_response") {
    const usage = (event.usage as Record<string, unknown> | null) || {};
    const tokens = event.usage
      ? `  tokens ${usage.prompt_tokens}/${usage.completion_tokens}`
      : "";
    const dur = event.duration_ms !== undefined ? `  ${event.duration_ms}ms` : "";
    const lines = [`${header}  step=${event.step}${dur}${tokens}`];
    if (event.content) lines.push(indent(clip(event.content)));
    if (event.reasoning_content) {
      lines.push(indent(`[reasoning] ${clip(event.reasoning_content)}`));
    }
    for (const tc of (event.tool_calls as Array<Record<string, unknown>> | undefined) || []) {
      lines.push(indent(`tool ${tc.name}(${JSON.stringify(tc.arguments)})`));
    }
    if (!event.content && !event.tool_calls && !event.reasoning_content) {
      lines.push(indent("(empty response)"));
    }
    return lines.join("\n");
  }
  if (kind === "model_error") {
    return `${header}  step=${event.step}  ${event.error}`;
  }
  if (kind === "tool_call") {
    return `${header}  ${event.name}  id=${event.id}\n${indent(clip(event.arguments))}`;
  }
  if (kind === "tool_result") {
    const ok = event.ok ? "ok" : "ERR";
    const dur = event.duration_ms !== undefined ? `  ${event.duration_ms}ms` : "";
    return `${header}  ${event.name}  ${ok}${dur}\n${indent(clip(event.result))}`;
  }
  if (kind === "patches_applied") {
    return `${header}  files=${JSON.stringify(event.files)}`;
  }
  if (kind === "final_tests") {
    return `${header}\n${indent(clip(event.result))}`;
  }
  if (kind === "run_end") {
    return (
      `${header}  success=${event.success}  steps=${event.steps}  ` +
      `${event.duration_s}s  reason=${event.reason}\n` +
      indent(clip(event.summary))
    );
  }
  const bits = Object.entries(event)
    .filter(([k]) => k !== "ts" && k !== "event" && k !== "raw")
    .map(([k, v]) => `${k}=${clip(v, 120)}`);
  return `${header}  ${bits.join("  ")}`;
}

export async function render(filePath: string): Promise<string> {
  const events = await loadEvents(filePath);
  const lines = [`Trace: ${filePath}`, "=".repeat(60)];
  for (const event of events) lines.push(formatEvent(event));
  if (events.length === 0) lines.push("(empty trace)");
  return `${lines.join("\n")}\n`;
}

export async function main(argv = process.argv.slice(2)): Promise<number> {
  if (argv.length === 0 || argv[0] === "-h" || argv[0] === "--help") {
    console.log("Usage: npx tsx src/show-trace.ts <file.jsonl>");
    return argv.length === 0 ? 2 : 0;
  }
  try {
    process.stdout.write(await render(argv[0]!));
    return 0;
  } catch (err) {
    console.error(`error reading ${argv[0]}: ${(err as Error).message}`);
    return 2;
  }
}

const entry = process.argv[1] ? path.basename(process.argv[1]) : "";
if (entry === "show-trace.ts" || entry === "show-trace.js") {
  process.exit(await main());
}
