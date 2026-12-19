import { computeStreaks, daysUntil, greetingFor } from "./dates";
import { buildTodayQueue } from "./queue";
import { QUOTES } from "./quotes";
import { progress, quoteIndexFor, reviewsOf } from "./stats";
import type { Attempt, Difficulty, Question } from "./types";

/**
 * The daily reminder email, built from the same queue, streak and quote logic
 * as the dashboard (so the two can't drift). Pure: the GitHub Action's script
 * (scripts/daily-reminder.ts) fetches the rows and sends what this returns.
 */

export type ReminderQuestion = Pick<
  Question,
  | "id"
  | "leetcode_number"
  | "title"
  | "url"
  | "difficulty"
  | "topic"
  | "date_solved"
  | "next_due"
  | "retired_on"
  | "interval_days"
>;
export type ReminderAttempt = Pick<Attempt, "question_id" | "grade" | "attempted_on" | "created_at">;

export interface ReminderInput {
  today: string; // NZ date, YYYY-MM-DD
  hour: number; // NZ wall-clock hour, for the greeting
  questions: ReminderQuestion[];
  attempts: ReminderAttempt[];
  appUrl?: string; // the dashboard; no button without it
}

export interface Reminder {
  subject: string;
  html: string;
  text: string;
}

// Email clients can't read CSS variables: these are the light-theme role
// tokens from globals.css, converted to hex. Light only, on purpose: Gmail
// re-tints light emails for its own dark mode.
const C = {
  canvas: "#f5fafb",
  surface: "#ffffff",
  raised: "#e7f2f3",
  line: "#d6e2e5",
  ink: "#112431",
  muted: "#445562",
  faint: "#576570",
  brand: "#2fd8d0",
  brandInk: "#00696f",
  onFill: "#061d2b",
  sunInk: "#815c0a",
  sunSoft: "#fdf5cb",
  skyInk: "#175fa4",
  skySoft: "#e0f3ff",
  coralInk: "#ba2b2e",
  coralSoft: "#ffe9e6",
};

// Same pairing as difficultyChip in ui.ts; the word always rides along.
const DIFFICULTY: Record<Difficulty, { fg: string; bg: string }> = {
  Easy: { fg: "#176e4a", bg: "#d7fae6" },
  Medium: { fg: "#a24e10", bg: "#ffedd6" },
  Hard: { fg: C.coralInk, bg: C.coralSoft },
};

const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const MONO = "ui-monospace,SFMono-Regular,Menlo,Consolas,monospace";

export function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** "Mon 20 Jul", built by hand so it doesn't vary with the runner's ICU data. */
function niceDate(today: string): string {
  const d = new Date(`${today}T12:00:00`);
  const weekday = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d.getDay()];
  const month = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][d.getMonth()];
  return `${weekday} ${d.getDate()} ${month}`;
}

export function buildReminder({ today, hour, questions, attempts, appUrl }: ReminderInput): Reminder {
  // Today's counts, exactly as the dashboard works them out (src/app/page.tsx).
  const solvedToday = questions.filter((q) => q.date_solved === today).length;
  const reviewedToday = new Set(reviewsOf(attempts).filter((r) => r.attempted_on === today).map((r) => r.question_id))
    .size;
  const queue = buildTodayQueue(questions, today, solvedToday, reviewedToday);
  const newLeft = queue.newSlots - queue.newSlotsFilled;
  const reviewsLeft = queue.reviews.length;
  const allDone = reviewsLeft === 0 && newLeft === 0;

  const streak = computeStreaks([...new Set(attempts.map((a) => a.attempted_on))], today).current;
  const overall = progress(questions);
  const quote = QUOTES[quoteIndexFor(today, QUOTES.length)];
  const date = niceDate(today);

  // Dated subject + rotating quote: Gmail otherwise threads identical
  // same-subject mail and hides the repeated text as "quoted".
  const planParts = [
    reviewsLeft > 0 ? plural(reviewsLeft, "review") : null,
    newLeft > 0 ? `${newLeft} new` : null,
  ].filter(Boolean);
  const subject = allDone ? `Today's plan is done, nice work · ${date}` : `${planParts.join(" + ")} today · ${date}`;

  const statsLine = [
    streak > 0 ? `${streak}-day streak` : "Start a streak today",
    `${overall.solved}/${overall.total} solved`,
    `${overall.retired} retired`,
  ].join(" · ");

  const summary = allDone
    ? "Everything planned for today is logged. Rest up, or get ahead if you're keen."
    : queue.due.length === 0 && reviewedToday === 0
      ? "No reviews due today, so it's a fresh-problem day."
      : `${plural(reviewsLeft, "review")} to go${newLeft > 0 ? `, plus ${newLeft === 2 ? "two new problems" : "one new problem"}` : ""}.`;

  // ---- plain-text part (also what notification previews fall back to) ----
  const textLines = [
    `${greetingFor(hour)}, Jack`,
    statsLine,
    "",
    summary,
    ...queue.reviews.map((q) => {
      const late = -daysUntil(q.next_due!, today);
      return `- ${q.leetcode_number}. ${q.title} (${q.difficulty}, ${q.topic}${late > 0 ? `, ${late}d late` : ""}) ${q.url}`;
    }),
    queue.moreDue > 0 ? `+${queue.moreDue} more due, rolling into the next few days.` : null,
    "",
    appUrl ? `Open today's queue: ${appUrl}` : null,
    "",
    quote,
  ].filter((l) => l !== null);

  // ---- HTML part: table layout + inline styles, the only thing every client renders ----
  const reviewRows = queue.reviews
    .map((q) => {
      const late = -daysUntil(q.next_due!, today);
      const d = DIFFICULTY[q.difficulty];
      const status =
        late > 0
          ? chip(`${late}d late`, C.coralInk, C.coralSoft)
          : chip("due today", C.skyInk, C.skySoft);
      return `
        <tr><td style="padding:0 0 10px">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${C.line};border-radius:14px;background:${C.surface}">
            <tr><td style="padding:14px 16px">
              <a href="${escapeHtml(q.url)}" style="color:${C.ink};font-weight:700;font-size:15px;text-decoration:none">
                <span style="font-family:${MONO};font-weight:400;color:${C.faint};margin-right:6px">${q.leetcode_number}</span>${escapeHtml(q.title)}
                <span style="color:${C.brandInk};font-weight:600;font-size:13px;white-space:nowrap">&nbsp;LeetCode&nbsp;&#8599;</span>
              </a>
              <div style="margin-top:8px;font-size:12px;color:${C.muted}">
                ${chip(q.difficulty, d.fg, d.bg)}&nbsp; ${escapeHtml(q.topic)} &nbsp;<span style="font-family:${MONO}">· ${q.interval_days}-day gap</span>&nbsp; ${status}
              </div>
            </td></tr>
          </table>
        </td></tr>`;
    })
    .join("");

  const newRow =
    newLeft > 0
      ? `
        <tr><td style="padding:0 0 10px">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-radius:14px;background:${C.sunSoft}">
            <tr><td style="padding:14px 16px;font-size:14px;color:${C.ink}">
              <strong>+ ${newLeft === 2 ? "Two new problems" : "One new problem"}</strong>
              <span style="color:${C.sunInk}">&nbsp;· pick the next from the 150${newLeft === 2 ? " (light review day)" : ""}</span>
            </td></tr>
          </table>
        </td></tr>`
      : "";

  const more =
    queue.moreDue > 0
      ? `<tr><td style="padding:0 0 10px;font-family:${MONO};font-size:12px;color:${C.muted}">+${queue.moreDue} more due · they roll into the next few days</td></tr>`
      : "";

  const button = appUrl
    ? `<tr><td style="padding:8px 0 22px">
        <a href="${escapeHtml(appUrl)}" style="display:inline-block;background:${C.brand};color:${C.onFill};font-weight:700;font-size:15px;text-decoration:none;padding:12px 22px;border-radius:999px">${allDone ? "Open the tracker" : "Open today's queue"} &rarr;</a>
      </td></tr>`
    : "";

  const sectionLabel = (label: string) =>
    `<tr><td style="padding:14px 0 8px;font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:${C.faint}">${label}</td></tr>`;

  const html = `<!DOCTYPE html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:0;background:${C.canvas}">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0">${escapeHtml(`${summary} ${statsLine}`)}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.canvas}">
    <tr><td align="center" style="padding:24px 12px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;font-family:${FONT};color:${C.ink}">
        <tr><td style="font-family:${MONO};font-size:12px;color:${C.muted}">${escapeHtml(date)}</td></tr>
        <tr><td style="padding:4px 0 6px;font-size:24px;font-weight:800;letter-spacing:-.01em">${greetingFor(hour)}, Jack</td></tr>
        <tr><td style="padding:0 0 4px">
          <span style="display:inline-block;background:${C.raised};border-radius:999px;padding:4px 12px;font-family:${MONO};font-size:12px;color:${C.ink}">${streak > 0 ? "&#128293; " : ""}${escapeHtml(statsLine)}</span>
        </td></tr>
        <tr><td style="padding:10px 0 0;font-size:15px;line-height:1.5;color:${C.muted}">${escapeHtml(summary)}</td></tr>
        ${reviewRows ? sectionLabel("Reviews") + reviewRows + more : more}
        ${newRow ? sectionLabel("New") + newRow : ""}
        ${button}
        <tr><td style="padding:20px 0 0;border-top:1px solid ${C.line};font-size:14px;font-style:italic;line-height:1.5;color:${C.muted}">${escapeHtml(quote)}</td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;

  return { subject, html, text: textLines.join("\n") };
}

function chip(label: string, fg: string, bg: string): string {
  return `<span style="display:inline-block;background:${bg};color:${fg};border-radius:999px;padding:2px 9px;font-size:12px;font-weight:600;white-space:nowrap">${escapeHtml(label)}</span>`;
}
