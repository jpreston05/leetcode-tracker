import { describe, expect, it } from "vitest";
import { buildReminder, escapeHtml, type ReminderAttempt, type ReminderQuestion } from "./reminder";

const TODAY = "2026-07-20";
let n = 0;
const q = (over: Partial<ReminderQuestion> = {}): ReminderQuestion => {
  n++;
  return {
    id: `q${n}`,
    leetcode_number: n,
    title: `Problem ${n}`,
    url: `https://leetcode.com/problems/p${n}/`,
    difficulty: "Medium",
    topic: "Arrays & Hashing",
    date_solved: "2026-07-01",
    next_due: "2026-07-30",
    retired_on: null,
    interval_days: 3,
    ...over,
  };
};
const attempt = (question_id: string, attempted_on: string, created_at = `${attempted_on}T01:00:00Z`): ReminderAttempt => ({
  question_id,
  attempted_on,
  created_at,
  grade: "clean",
});
const build = (questions: ReminderQuestion[], attempts: ReminderAttempt[] = [], appUrl?: string) =>
  buildReminder({ today: TODAY, hour: 8, questions, attempts, appUrl });

describe("buildReminder", () => {
  it("lists the top 2 due reviews, most overdue first, with a +N more line", () => {
    const qs = [q({ next_due: TODAY }), q({ next_due: "2026-07-17" }), q({ next_due: "2026-07-19" })];
    const r = build(qs);
    expect(r.subject).toBe("2 reviews + 1 new today · Mon 20 Jul");
    expect(r.text).toContain("- 2. Problem 2 (Medium, Arrays & Hashing, 3d late)");
    expect(r.text).toContain("- 3. Problem 3");
    expect(r.text).not.toContain("- 1. Problem 1");
    expect(r.text).toContain("+1 more due");
    expect(r.html).toContain("3d late");
    expect(r.html).toContain('href="https://leetcode.com/problems/p2/"');
  });

  it("offers two new problems on a light day", () => {
    const r = build([q({ next_due: TODAY })]);
    expect(r.subject).toBe("1 review + 2 new today · Mon 20 Jul");
    expect(r.html).toContain("Two new problems");
  });

  it("counts reviews already logged today, like the dashboard", () => {
    const done = q({ next_due: "2026-07-23" }); // reviewed this morning, rescheduled
    const due = q({ next_due: TODAY });
    const attempts = [attempt(done.id, "2026-07-01"), attempt(done.id, TODAY)];
    const r = build([done, due, q({ next_due: TODAY })], attempts);
    expect(r.subject.startsWith("1 review + 1 new today")).toBe(true);
  });

  it("says nice work once the day's plan is logged", () => {
    // nothing due = a light day with two new slots; both filled
    const a = q({ date_solved: TODAY });
    const b = q({ date_solved: TODAY });
    const r = build([a, b], [attempt(a.id, TODAY), attempt(b.id, TODAY)]);
    expect(r.subject).toBe("Today's plan is done, nice work · Mon 20 Jul");
  });

  it("shows the streak and progress line", () => {
    const a = q();
    const r = build([a, q({ retired_on: "2026-07-10", next_due: null })], [
      attempt(a.id, "2026-07-18"),
      attempt(a.id, "2026-07-19"),
    ]);
    expect(r.text).toContain("2-day streak · 2/150 solved · 1 retired");
  });

  it("adds the dashboard button only when there's a URL", () => {
    expect(build([q()]).html).not.toContain("Open today");
    expect(build([q()], [], "https://example.com").html).toContain('href="https://example.com"');
  });

  it("escapes titles", () => {
    expect(build([q({ title: "<b>A & B</b>", next_due: TODAY })]).html).toContain("&lt;b&gt;A &amp; B&lt;/b&gt;");
    expect(escapeHtml('"x"')).toBe("&quot;x&quot;");
  });
});
