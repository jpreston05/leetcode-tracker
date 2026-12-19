/**
 * Sends the daily reminder email. Run by .github/workflows/daily-reminder.yml:
 *   npx tsx scripts/daily-reminder.ts
 *
 * Env: SUPABASE_URL, SUPABASE_SECRET_KEY (service role, reads past RLS; lives
 * only in GitHub secrets), RESEND_API_KEY, REMINDER_EMAIL, APP_URL (optional).
 * DRY_RUN=1 writes reminder.html instead of sending (needs only the Supabase vars).
 */
import { writeFileSync } from "node:fs";
import { nzHour, todayISO } from "../src/lib/dates";
import { buildReminder, type ReminderAttempt, type ReminderQuestion } from "../src/lib/reminder";

function env(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing env var ${name}`);
  return value;
}

async function select<T>(path: string): Promise<T[]> {
  const key = env("SUPABASE_SECRET_KEY");
  const res = await fetch(`${env("SUPABASE_URL")}/rest/v1/${path}`, {
    headers: { apikey: key, Authorization: `Bearer ${key}` },
  });
  if (!res.ok) throw new Error(`Supabase ${path.split("?")[0]}: ${res.status} ${await res.text()}`);
  return res.json() as Promise<T[]>;
}

async function main() {
  const [questions, attempts] = await Promise.all([
    select<ReminderQuestion>(
      "questions?select=id,leetcode_number,title,url,difficulty,topic,date_solved,next_due,retired_on,interval_days"
    ),
    select<ReminderAttempt>("attempts?select=question_id,grade,attempted_on,created_at"),
  ]);

  const reminder = buildReminder({
    today: todayISO(),
    hour: nzHour(),
    questions,
    attempts,
    appUrl: process.env.APP_URL || undefined,
  });

  if (process.env.DRY_RUN) {
    writeFileSync("reminder.html", reminder.html);
    console.log(`${reminder.subject}\n\n${reminder.text}\n\nWrote reminder.html`);
    return;
  }

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env("RESEND_API_KEY")}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: "LeetCode Tracker <onboarding@resend.dev>",
      to: [env("REMINDER_EMAIL")],
      subject: reminder.subject,
      html: reminder.html,
      text: reminder.text,
    }),
  });
  if (!res.ok) throw new Error(`Resend: ${res.status} ${await res.text()}`);
  console.log(`Sent: ${reminder.subject}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
