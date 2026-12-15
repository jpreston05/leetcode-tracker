import type { Question } from "./types";

/** Reviews in a normal day; the rest roll forward unless you ask for more. */
export const MAX_DAILY_REVIEWS = 2;

export type QueueProblem = Pick<Question, "id" | "leetcode_number" | "next_due" | "retired_on">;

export interface TodayQueue<P extends QueueProblem> {
  due: P[]; // every review still due, most overdue first
  reviews: P[]; // the ones to show: MAX_DAILY_REVIEWS minus reviews already done today
  moreDue: number; // due but not shown
  reviewedToday: number;
  newSlots: number; // 1, or 2 on a light review day
  newSlotsFilled: number; // first solves already logged today, capped at newSlots
  solvedToday: number; // all first solves today, including bonus ones past the slots
}

/** Active problems due on or before today, most overdue first. */
export function dueReviews<P extends QueueProblem>(problems: P[], today: string): P[] {
  return problems
    .filter((p) => p.retired_on === null && p.next_due !== null && p.next_due <= today)
    .sort((a, b) => a.next_due!.localeCompare(b.next_due!) || a.leetcode_number - b.leetcode_number);
}

/**
 * The reviews still on today's plate. `allowance` is the day's review budget:
 * MAX_DAILY_REVIEWS normally, raised by one each time you ask for the next.
 */
export function reviewsToShow<P>(due: P[], allowance: number, reviewedToday: number): P[] {
  return due.slice(0, Math.max(0, allowance - reviewedToday));
}

export interface DayProgress {
  done: number;
  total: number; // the day's plan: new slots + planned reviews (normally 3)
  extra: number; // bonus work beyond the plan: "Solve another" + "Try the next one"
  segments: { kind: "new" | "review"; done: boolean }[]; // new slots first, then reviews
}

/** How far through today's plan you are. */
export function todayProgress(queue: TodayQueue<QueueProblem>): DayProgress {
  const plannedReviews = Math.min(MAX_DAILY_REVIEWS, queue.due.length + queue.reviewedToday);
  const reviewsDone = Math.min(queue.reviewedToday, plannedReviews);
  const segments = [
    ...Array.from({ length: queue.newSlots }, (_, i) => ({ kind: "new" as const, done: i < queue.newSlotsFilled })),
    ...Array.from({ length: plannedReviews }, (_, i) => ({ kind: "review" as const, done: i < reviewsDone })),
  ];
  return {
    done: queue.newSlotsFilled + reviewsDone,
    total: queue.newSlots + plannedReviews,
    extra: queue.solvedToday - queue.newSlotsFilled + queue.reviewedToday - reviewsDone,
    segments,
  };
}

/**
 * Today's work: up to 2 reviews (minus those already done today) plus 1
 * new-problem slot, or 2 when the day's review load is under 2. Nothing is
 * rescheduled here: reviews that don't fit are simply still due tomorrow,
 * where most-overdue-first keeps them moving.
 */
export function buildTodayQueue<P extends QueueProblem>(
  problems: P[],
  today: string,
  solvedToday: number,
  reviewedToday: number
): TodayQueue<P> {
  const due = dueReviews(problems, today);
  const reviews = reviewsToShow(due, MAX_DAILY_REVIEWS, reviewedToday);
  // judge the day by its whole load, so finishing reviews doesn't add a slot
  const newSlots = due.length + reviewedToday < 2 ? 2 : 1;
  return {
    due,
    reviews,
    moreDue: due.length - reviews.length,
    reviewedToday,
    newSlots,
    newSlotsFilled: Math.min(solvedToday, newSlots),
    solvedToday,
  };
}

/**
 * Reviews you could pull in once today's are done: active, scheduled problems
 * not touched today, soonest-due first. Overdue ones lead, so "next in line"
 * works through the backlog before reviewing anything early.
 */
export function pullCandidates<P extends QueueProblem>(problems: P[], touchedToday: ReadonlySet<string>): P[] {
  return problems
    .filter((p) => p.retired_on === null && p.next_due !== null && !touchedToday.has(p.id))
    .sort((a, b) => a.next_due!.localeCompare(b.next_due!) || a.leetcode_number - b.leetcode_number);
}

/** The next review to pull in, optionally from one topic. */
export function nextInLine<P extends QueueProblem & { topic: string }>(candidates: P[], topic?: string): P | null {
  return candidates.find((p) => topic === undefined || p.topic === topic) ?? null;
}
