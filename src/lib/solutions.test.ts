import { describe, expect, it } from "vitest";
import { newSolvesOn, parseSolutionPaths, prefillFromSolution, solutionFileUrl, solutionOn } from "./solutions";

const files = parseSolutionPaths([
  "README.md",
  "template.md",
  "scripts/generate_index.py",
  "2026/2026-12/2026-12-14/155.md",
  "2026/2026-12/2026-12-15/33.md",
  "2026/2026-12/2026-12-15/3.md",
  "2026/2026-12/2026-12-15/notes.md",
]);

describe("parseSolutionPaths", () => {
  it("keeps dated solution files only", () => {
    expect(files).toEqual([
      { path: "2026/2026-12/2026-12-14/155.md", date: "2026-12-14", number: 155 },
      { path: "2026/2026-12/2026-12-15/33.md", date: "2026-12-15", number: 33 },
      { path: "2026/2026-12/2026-12-15/3.md", date: "2026-12-15", number: 3 },
    ]);
  });
});

describe("solutionOn", () => {
  it("matches the problem on that exact date only", () => {
    expect(solutionOn(files, 155, "2026-12-14")?.path).toBe("2026/2026-12/2026-12-14/155.md");
    expect(solutionOn(files, 155, "2026-12-15")).toBeUndefined();
  });
});

describe("newSolvesOn", () => {
  it("lists that day's files for untracked problems, by number", () => {
    expect(newSolvesOn(files, "2026-12-15", new Set()).map((f) => f.number)).toEqual([3, 33]);
    expect(newSolvesOn(files, "2026-12-15", new Set([3])).map((f) => f.number)).toEqual([33]);
    expect(newSolvesOn(files, "2026-12-13", new Set())).toEqual([]);
  });
});

describe("prefillFromSolution", () => {
  const md = `---
title: "Search-in-Rotated-Sorted-Array"
question_id: "33"
question_link: "https://leetcode.com/problems/search-in-rotated-sorted-array/description/"
difficulty: "Medium"
---
Binary search...`;

  it("reads the front matter into new-solve fields", () => {
    expect(prefillFromSolution(files[1], md)).toEqual({
      url: "https://leetcode.com/problems/search-in-rotated-sorted-array/",
      title: "Search In Rotated Sorted Array",
      leetcode_number: 33,
      difficulty: "Medium",
      solution_url: solutionFileUrl("2026/2026-12/2026-12-15/33.md"),
    });
  });
  it("survives CRLF files and a missing link", () => {
    const crlf = '---\r\ntitle: "Two-Sum-II"\r\ndifficulty: "easy"\r\n---\r\nbody';
    expect(prefillFromSolution(files[0], crlf)).toMatchObject({ title: "Two Sum II", difficulty: "Easy", url: "" });
  });
});
