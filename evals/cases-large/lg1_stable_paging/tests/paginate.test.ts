import { test } from "node:test";
import assert from "node:assert/strict";
import { rankedPage, allPages } from "../src/api/paginate.ts";

type Item = { id: string; score: number };

const items = (ids: string[], score = 10): Item[] => ids.map((id) => ({ id, score }));
const ids = (page: { items: Item[] }): string[] => page.items.map((item) => item.id);

test("higher scores rank first", () => {
  const mixed: Item[] = [
    { id: "a", score: 1 },
    { id: "b", score: 9 },
    { id: "c", score: 5 },
  ];
  assert.deepEqual(ids(rankedPage(mixed, (item) => item.score, 1, 3)), ["b", "c", "a"]);
});

test("tied scores come out in the same order whatever the input order", () => {
  const forward = items(["p3", "p1", "p2", "p4"]);
  const backward = items(["p4", "p2", "p1", "p3"]);
  assert.deepEqual(
    ids(rankedPage(forward, (item) => item.score, 1, 4)),
    ids(rankedPage(backward, (item) => item.score, 1, 4)),
  );
});

test("pages are disjoint and cover every item once", () => {
  const many = items(["p3", "p1", "p2", "p4", "p6", "p5"]);
  const pages = allPages(many, (item) => item.score, 2);
  const seen = pages.flatMap(ids);
  assert.equal(seen.length, 6);
  assert.equal(new Set(seen).size, 6);
  assert.deepEqual(seen, ["p1", "p2", "p3", "p4", "p5", "p6"]);
});
