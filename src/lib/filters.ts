import type { Grade } from "./types";

/** Problems-page status filters: the latest grade of a problem still in review, or retired. */
export const STATUS_FILTERS = ["clean", "shaky", "failed", "retired"] as const;
export type StatusFilter = (typeof STATUS_FILTERS)[number];

export function parseStatus(value: string | undefined): StatusFilter | null {
  return STATUS_FILTERS.find((s) => s === value) ?? null;
}

/** Each question's most recent grade. `attempts` must be oldest-first. */
export function lastGrades(attempts: { question_id: string; grade: Grade | null }[]): Map<string, Grade | null> {
  const last = new Map<string, Grade | null>();
  for (const a of attempts) last.set(a.question_id, a.grade);
  return last;
}

export interface FilterableProblem {
  leetcode_number: number;
  title: string;
  topic: string;
  retired: boolean;
  lastGrade: Grade | null;
}

export interface ProblemFilters {
  q?: string;
  topic?: string;
  status?: StatusFilter | null;
}

/**
 * Search + topic + status, all combined. A number searches the problem
 * number; text matches title or topic. Grade filters only cover problems
 * still in review (retired ones always ended clean), so "shaky" is a to-do list.
 */
export function filterProblems<P extends FilterableProblem>(rows: P[], { q, topic, status }: ProblemFilters): P[] {
  const query = q?.trim().toLowerCase() ?? "";
  const wantTopic = topic?.trim().toLowerCase() ?? "";
  return rows.filter((p) => {
    if (query) {
      const hit = /^\d+$/.test(query)
        ? p.leetcode_number === Number(query)
        : p.title.toLowerCase().includes(query) || p.topic.toLowerCase().includes(query);
      if (!hit) return false;
    }
    if (wantTopic && p.topic.toLowerCase() !== wantTopic) return false;
    if (status === "retired") return p.retired;
    if (status) return !p.retired && p.lastGrade === status;
    return true;
  });
}
