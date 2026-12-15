import { describe, expect, it } from "vitest";
import { filterProblems, lastGrades, parseStatus, type FilterableProblem } from "./filters";

const row = (n: number, title: string, topic: string, lastGrade: FilterableProblem["lastGrade"], retired = false) => ({
  leetcode_number: n,
  title,
  topic,
  lastGrade,
  retired,
});

const rows = [
  row(1, "Two Sum", "Arrays & Hashing", "clean"),
  row(20, "Valid Parentheses", "Stack", "shaky"),
  row(200, "Number of Islands", "Graphs", "failed"),
  row(217, "Contains Duplicate", "Arrays & Hashing", "clean", true),
  row(155, "Min Stack", "Stack", "shaky"),
];
const numbers = (r: typeof rows) => r.map((p) => p.leetcode_number);

describe("filterProblems", () => {
  it("returns everything with no filters", () => {
    expect(filterProblems(rows, {})).toHaveLength(5);
  });
  it("searches by exact number, or title/topic text", () => {
    expect(numbers(filterProblems(rows, { q: "20" }))).toEqual([20]);
    expect(numbers(filterProblems(rows, { q: "stack" }))).toEqual([20, 155]);
    expect(numbers(filterProblems(rows, { q: "  islands " }))).toEqual([200]);
  });
  it("filters by topic, ignoring case", () => {
    expect(numbers(filterProblems(rows, { topic: "arrays & hashing" }))).toEqual([1, 217]);
  });
  it("grade filters cover in-review problems only", () => {
    expect(numbers(filterProblems(rows, { status: "clean" }))).toEqual([1]);
    expect(numbers(filterProblems(rows, { status: "shaky" }))).toEqual([20, 155]);
    expect(numbers(filterProblems(rows, { status: "retired" }))).toEqual([217]);
  });
  it("combines filters", () => {
    expect(numbers(filterProblems(rows, { topic: "Stack", status: "shaky", q: "min" }))).toEqual([155]);
  });
});

describe("parseStatus", () => {
  it("accepts known statuses only", () => {
    expect(parseStatus("shaky")).toBe("shaky");
    expect(parseStatus("bogus")).toBeNull();
    expect(parseStatus(undefined)).toBeNull();
  });
});

describe("lastGrades", () => {
  it("keeps each question's latest grade", () => {
    const m = lastGrades([
      { question_id: "a", grade: "failed" },
      { question_id: "b", grade: "clean" },
      { question_id: "a", grade: "shaky" },
    ]);
    expect(m.get("a")).toBe("shaky");
    expect(m.get("b")).toBe("clean");
  });
});
