"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useCelebrate } from "@/components/CelebrationProvider";
import GradeFields from "@/components/GradeFields";
import RepoHint from "@/components/RepoHint";
import { useSolutionFiles } from "@/components/useSolutionFiles";
import { logAttempt, updateAttempt } from "@/lib/attempts";
import { todayISO } from "@/lib/dates";
import { solutionFileUrl, solutionOn } from "@/lib/solutions";
import { createClient } from "@/lib/supabase/client";
import type { Attempt, Grade } from "@/lib/types";

/**
 * Log a new attempt on a question, or edit an existing one (`initial`).
 * A new attempt that retires the problem gets a celebration. When logging a
 * new one, the GitHub link autofills from the solutions repo file for this
 * problem on the attempt's date (never an older one).
 */
export default function LogAttemptForm({
  questionId,
  leetcodeNumber,
  title,
  initial,
  onDone,
}: {
  questionId: string;
  leetcodeNumber: number;
  title: string;
  initial?: Attempt;
  onDone: () => void;
}) {
  const router = useRouter();
  const celebrate = useCelebrate();
  const [minutes, setMinutes] = useState(initial?.minutes?.toString() ?? "");
  const [grade, setGrade] = useState<Grade | null>(initial?.grade ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [date, setDate] = useState(initial?.attempted_on ?? todayISO());
  // null = not typed in yet, so show whatever the repo has for this date
  const [solutionUrl, setSolutionUrl] = useState<string | null>(initial ? (initial.solution_url ?? "") : null);
  const { state: repo, recheck } = useSolutionFiles(!initial);
  const match = repo.status === "ready" ? solutionOn(repo.files, leetcodeNumber, date) : undefined;
  const linkValue = solutionUrl ?? (match ? solutionFileUrl(match.path) : "");

  // Migrated rows may lack a grade/time; don't force one onto them when editing.
  const legacyGrade = initial !== undefined && initial.grade === null;
  const legacyMinutes = initial !== undefined && initial.minutes === null;

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (grade === null && !legacyGrade) {
      setError("Pick a grade.");
      return;
    }
    setBusy(true);
    setError(null);

    const form = new FormData(e.currentTarget);
    const values = {
      attempted_on: date,
      minutes: minutes ? Number(minutes) : null,
      grade,
      solution_url: linkValue.trim() || null,
      notes: (form.get("notes") as string).trim() || null,
    };

    try {
      const supabase = createClient();
      if (initial) {
        await updateAttempt(supabase, initial, values);
      } else {
        const schedule = await logAttempt(supabase, questionId, values);
        if (schedule?.retiredOn === values.attempted_on) {
          celebrate({ tone: "retire", title: "Retired!", body: `${title} is locked in. It's out of your queue for good.` });
        }
      }
    } catch (err) {
      setError((err as { message?: string }).message ?? "Couldn't save the attempt.");
      setBusy(false);
      return;
    }
    onDone();
    router.refresh();
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex flex-col gap-4 transition-[opacity,transform] duration-200 ease-strong starting:translate-y-1 starting:opacity-0"
    >
      <label className="flex max-w-48 flex-col gap-1.5 text-sm font-semibold text-muted">
        Date
        <input
          name="attempted_on"
          type="date"
          required
          max={todayISO()}
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="field data"
        />
      </label>

      <GradeFields
        minutes={minutes}
        grade={grade}
        onMinutesChange={setMinutes}
        onGradeChange={setGrade}
        minutesRequired={!legacyMinutes}
      />

      <div className="flex flex-col gap-1.5">
        <label className="flex flex-col gap-1.5 text-sm font-semibold text-muted">
          GitHub link <span className="font-normal text-faint">(optional)</span>
          <input
            name="solution_url"
            type="url"
            value={linkValue}
            onChange={(e) => setSolutionUrl(e.target.value)}
            placeholder="https://github.com/you/leetcode/…"
            className="field"
          />
        </label>
        {!initial && solutionUrl === null && (
          <RepoHint
            repo={repo}
            found={match && `Found in your repo: ${match.date}/${match.number}.md`}
            missing={`Nothing pushed for #${leetcodeNumber} on this date yet.`}
            onRecheck={recheck}
          />
        )}
      </div>

      <label className="flex flex-col gap-1.5 text-sm font-semibold text-muted">
        Notes <span className="font-normal text-faint">(optional)</span>
        <textarea
          name="notes"
          rows={2}
          defaultValue={initial?.notes ?? ""}
          placeholder="What tripped you up?"
          className="field resize-y"
        />
      </label>

      {error && <p className="text-sm text-danger">{error}</p>}

      <div className="flex gap-2">
        <button type="submit" disabled={busy} className="btn-primary">
          {busy ? "Saving…" : initial ? "Save attempt" : "Log attempt"}
        </button>
        <button type="button" onClick={onDone} disabled={busy} className="btn-ghost">
          Cancel
        </button>
      </div>
    </form>
  );
}
