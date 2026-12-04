/**
 * "grep-style" context selection: the third arm of the eval.
 *
 * The bare baseline pastes in every file it can fit, which is only fair on
 * repos small enough to fit. Real work starts from a file tree and a search:
 * you grep for a term from the report and read what comes back.
 *
 * This module does exactly that, cheaply and deterministically:
 *   1. pull keywords out of the issue text (identifiers, quoted snippets),
 *   2. score every file by path hits (weighted) and content hits,
 *   3. show the model the whole tree (paths + sizes, no contents),
 *      plus the full contents of the highest-scoring files under the cap,
 *   4. list everything that was not shown, so the model knows it exists.
 *
 * Everything is a pure function of the files and the issue text, so a run is
 * reproducible and easy to unit test.
 */

/** Words that appear in every issue and every path; matching on them is noise. */
const STOPWORDS = new Set([
  "the", "and", "but", "for", "not", "you", "your", "our", "with", "from",
  "this", "that", "these", "those", "when", "what", "where", "which", "while",
  "have", "has", "had", "was", "were", "are", "is", "been", "being", "does",
  "did", "doesn", "isn", "can", "cannot", "should", "would", "could", "will",
  "than", "then", "them", "they", "there", "here", "into", "onto", "over",
  "under", "about", "after", "before", "some", "any", "all", "only", "also",
  "very", "just", "like", "look", "looks", "seems", "always", "never", "same",
  "bug", "bugs", "issue", "problem", "report", "please", "find", "fix", "fixed",
  "change", "changes", "code", "file", "files", "test", "tests", "src", "lib",
  "index", "util", "utils", "dist", "node", "package", "readme", "json",
  "return", "returns", "value", "values", "thing", "things", "case", "cases",
]);

/** Identifiers, quoted snippets and dotted paths, most specific first. */
export function issueKeywords(text: string, limit = 12): string[] {
  const scores = new Map<string, number>();
  const add = (raw: string, weight: number): void => {
    const word = raw.trim().toLowerCase();
    if (word.length < 3 || word.length > 48) return;
    if (STOPWORDS.has(word)) return;
    if (!/[a-z_]/.test(word)) return;
    scores.set(word, (scores.get(word) ?? 0) + weight);
  };

  // Backticked / quoted spans win: they are usually identifiers or messages.
  for (const match of text.matchAll(/[`"']([^`"'\n]{3,48})[`"']/g)) {
    const quoted = match[1]!.trim();
    add(quoted, 3);
    // A quoted sentence still carries useful words.
    for (const word of quoted.split(/[^A-Za-z0-9_]+/)) add(word, 1);
  }
  // Plain identifiers, camelCase and snake_case included.
  for (const match of text.matchAll(/[A-Za-z_][A-Za-z0-9_]*/g)) add(match[0], 1);

  return [...scores.entries()]
    .sort(
      ([a, sa], [b, sb]) =>
        sb - sa || b.length - a.length || a.localeCompare(b),
    )
    .slice(0, limit)
    .map(([word]) => word);
}

function countOccurrences(haystack: string, needle: string, cap = 20): number {
  let count = 0;
  let from = 0;
  while (count < cap) {
    const at = haystack.indexOf(needle, from);
    if (at === -1) break;
    count += 1;
    from = at + needle.length;
  }
  return count;
}

/** Higher is more relevant. Path hits are weighted 5x, content hits 1x. */
export function scoreFile(rel: string, content: string, keywords: string[]): number {
  const lowerPath = rel.toLowerCase();
  const lower = content.toLowerCase();
  let score = 0;
  for (const keyword of keywords) {
    if (lowerPath.includes(keyword)) score += 5;
    score += countOccurrences(lower, keyword);
  }
  return score;
}

export type GrepSelection = {
  /** path -> contents, for the files that go into the prompt. */
  included: Record<string, string>;
  /** Files that matched or were left out because they did not fit. */
  omitted: { path: string; chars: number; score: number }[];
  /** Every candidate path with its size, so the prompt can show the tree. */
  tree: { path: string; chars: number }[];
  totalChars: number;
  includedChars: number;
  capChars: number;
  keywords: string[];
};

/**
 * Pick files for the grep prompt.
 *
 * Ranked by score, then filled greedily under the cap (whole files only, the
 * model answers with whole files). If any room is left after every matching
 * file is in, the remaining space is filled alphabetically, so a tiny repo
 * still ends up fully visible instead of empty.
 */
export function selectGrepContext(
  files: Record<string, string>,
  issueText: string,
  capChars: number,
): GrepSelection {
  const keywords = issueKeywords(issueText);
  const tree = Object.keys(files)
    .sort()
    .map((path) => ({ path, chars: files[path]!.length }));

  const ranked = Object.keys(files)
    .map((path) => ({ path, score: scoreFile(path, files[path]!, keywords) }))
    .sort((a, b) => b.score - a.score || a.path.localeCompare(b.path));

  const included: Record<string, string> = {};
  const omitted: GrepSelection["omitted"] = [];
  let totalChars = 0;
  let includedChars = 0;

  const take = (path: string, score: number): void => {
    const content = files[path]!;
    if (includedChars + content.length <= capChars) {
      included[path] = content;
      includedChars += content.length;
    } else {
      omitted.push({ path, chars: content.length, score });
    }
  };

  for (const entry of ranked) {
    if (entry.score === 0) break; // ranked is sorted, so nothing better is left
    take(entry.path, entry.score);
  }
  // Fill leftover space alphabetically with the files nobody matched.
  for (const entry of ranked) {
    if (entry.score > 0) continue;
    if (included[entry.path] !== undefined) continue;
    if (includedChars >= capChars) {
      omitted.push({ path: entry.path, chars: files[entry.path]!.length, score: 0 });
      continue;
    }
    take(entry.path, 0);
  }

  for (const content of Object.values(files)) totalChars += content.length;
  omitted.sort((a, b) => a.path.localeCompare(b.path));

  return {
    included,
    omitted,
    tree,
    totalChars,
    includedChars,
    capChars,
    keywords,
  };
}
