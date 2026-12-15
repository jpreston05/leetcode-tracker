import type { Difficulty } from "./types";
import { DIFFICULTIES } from "./types";
import { titleFromLeetCodeUrl } from "./ui";

/**
 * The solutions repo: one markdown file per attempt, at
 * `YYYY/YYYY-MM/YYYY-MM-DD/<leetcode number>.md`. Logging forms look up the
 * file for the attempt's date and autofill from it. Nothing is ever logged
 * from the repo on its own.
 */
export const SOLUTIONS_REPO = "jpreston05/leetcode-solutions";
const BRANCH = "main";

export interface SolutionFile {
  path: string;
  date: string; // YYYY-MM-DD, from the folder name
  number: number;
}

const PATH_RE = /^\d{4}\/\d{4}-\d{2}\/(\d{4}-\d{2}-\d{2})\/(\d+)\.md$/;

/** Keeps only solution files, read from their paths. */
export function parseSolutionPaths(paths: string[]): SolutionFile[] {
  return paths.flatMap((path) => {
    const m = path.match(PATH_RE);
    return m ? [{ path, date: m[1], number: Number(m[2]) }] : [];
  });
}

/** The file for one problem on one date, if you pushed one. */
export function solutionOn(files: SolutionFile[], number: number, date: string): SolutionFile | undefined {
  return files.find((f) => f.number === number && f.date === date);
}

/** Files pushed on `date` for problems not in the tracker yet: new solves to log. */
export function newSolvesOn(files: SolutionFile[], date: string, tracked: ReadonlySet<number>): SolutionFile[] {
  return files.filter((f) => f.date === date && !tracked.has(f.number)).sort((a, b) => a.number - b.number);
}

export function solutionFileUrl(path: string): string {
  return `https://github.com/${SOLUTIONS_REPO}/blob/${BRANCH}/${path}`;
}

/** The fields a new solve can take from a solution file. */
export interface SolvePrefill {
  url: string;
  title: string;
  leetcode_number: number;
  difficulty: Difficulty | null;
  solution_url: string;
}

/** Reads the file's front matter (title, question_id, question_link, difficulty). */
export function prefillFromSolution(file: SolutionFile, markdown: string): SolvePrefill {
  const front = new Map<string, string>();
  const lines = markdown.split(/\r?\n/);
  if (lines[0] === "---") {
    for (const line of lines.slice(1)) {
      if (line === "---") break;
      const colon = line.indexOf(":");
      if (colon > 0) front.set(line.slice(0, colon).trim(), line.slice(colon + 1).trim().replace(/^"(.*)"$/, "$1"));
    }
  }
  const field = (key: string) => front.get(key) ?? "";

  const link = field("question_link");
  const slug = link.match(/leetcode\.com\/problems\/([a-z0-9-]+)/i)?.[1];
  const difficulty = DIFFICULTIES.find((d) => d.toLowerCase() === field("difficulty").toLowerCase()) ?? null;
  return {
    url: slug ? `https://leetcode.com/problems/${slug}/` : link,
    title: titleFromLeetCodeUrl(link) ?? field("title").replace(/-/g, " "),
    leetcode_number: file.number,
    difficulty,
    solution_url: solutionFileUrl(file.path),
  };
}

// --- network (browser): the repo is public, so no token is needed ---

export async function fetchSolutionFiles(): Promise<SolutionFile[]> {
  const res = await fetch(`https://api.github.com/repos/${SOLUTIONS_REPO}/git/trees/${BRANCH}?recursive=1`, {
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`GitHub ${res.status}`);
  const { tree } = (await res.json()) as { tree: { path: string; type: string }[] };
  return parseSolutionPaths(tree.filter((t) => t.type === "blob").map((t) => t.path));
}

export async function fetchSolutionText(path: string): Promise<string> {
  const res = await fetch(`https://api.github.com/repos/${SOLUTIONS_REPO}/contents/${path}?ref=${BRANCH}`, {
    headers: { Accept: "application/vnd.github.raw+json" },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`GitHub ${res.status}`);
  return res.text();
}
