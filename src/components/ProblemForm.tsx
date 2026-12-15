"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import GradeFields from "@/components/GradeFields";
import RepoHint from "@/components/RepoHint";
import { useSolutionFiles } from "@/components/useSolutionFiles";
import { logAttempt, recomputeQuestion } from "@/lib/attempts";
import { todayISO } from "@/lib/dates";
import { fetchSolutionText, newSolvesOn, prefillFromSolution, type SolutionFile } from "@/lib/solutions";
import { createClient } from "@/lib/supabase/client";
import { DIFFICULTIES, type Grade, type Question } from "@/lib/types";
import { titleFromLeetCodeUrl } from "@/lib/ui";

// Create + edit form. Creating also logs the first solve as attempt #1 (its
// time + grade, with confidence, set the first review). Editing changes the
// problem's details only; the solve date and grades live in its attempts.
//
// Creating also checks the solutions repo for files pushed on the solve date
// for problems not tracked yet: one is filled in automatically, several let
// you pick. Topic, time, and grade always stay yours to fill in.
export default function ProblemForm({ initial, trackedNumbers = [] }: { initial?: Question; trackedNumbers?: number[] }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [url, setUrl] = useState(initial?.url ?? "");
  const [title, setTitle] = useState(initial?.title ?? "");
  const [leetcodeNumber, setLeetcodeNumber] = useState(initial?.leetcode_number.toString() ?? "");
  const [difficulty, setDifficulty] = useState<string>(initial?.difficulty ?? "");
  const [dateSolved, setDateSolved] = useState(todayISO());
  const [solutionUrl, setSolutionUrl] = useState(initial?.solution_url ?? "");
  const [minutes, setMinutes] = useState("");
  const [grade, setGrade] = useState<Grade | null>(null);

  // --- solutions repo autofill (create only) ---
  const { state: repo, recheck } = useSolutionFiles(!initial);
  const [filledFrom, setFilledFrom] = useState<SolutionFile | null>(null);
  const [fillFailed, setFillFailed] = useState(false);
  const candidates =
    repo.status === "ready" ? newSolvesOn(repo.files, dateSolved, new Set(trackedNumbers)) : [];

  // Picking a file overwrites; the automatic fill only fills empty fields.
  const fill = useCallback(async (file: SolutionFile, overwrite: boolean) => {
    setFillFailed(false);
    try {
      const p = prefillFromSolution(file, await fetchSolutionText(file.path));
      const put = (set: (fn: (v: string) => string) => void, value: string | null) =>
        value && set((current) => (overwrite || !current.trim() ? value : current));
      put(setUrl, p.url);
      put(setTitle, p.title);
      put(setLeetcodeNumber, String(p.leetcode_number));
      put(setDifficulty, p.difficulty);
      put(setSolutionUrl, p.solution_url);
      setFilledFrom(file);
    } catch {
      setFillFailed(true);
    }
  }, []);

  // exactly one new file on this date: fill it in (once per file)
  const only = candidates.length === 1 ? candidates[0] : null;
  const autoFilled = useRef<string | null>(null);
  useEffect(() => {
    if (!only || autoFilled.current === only.path) return;
    autoFilled.current = only.path;
    void fill(only, false);
  }, [only, fill]);

  // Paste a LeetCode URL -> prefill the title from its slug (only if empty).
  function autofillFromUrl(value: string) {
    if (title.trim()) return;
    const parsed = titleFromLeetCodeUrl(value);
    if (parsed) setTitle(parsed);
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!initial && grade === null) {
      setError("Pick a grade for this solve.");
      return;
    }
    setError(null);
    setSaving(true);

    const form = new FormData(e.currentTarget);
    const solvedOn = initial ? initial.date_solved : dateSolved;
    const values = {
      leetcode_number: Number(leetcodeNumber),
      title,
      url,
      difficulty,
      topic: form.get("topic"),
      confidence: Number(form.get("confidence")),
      date_solved: solvedOn,
      notes: (form.get("notes") as string) || null,
      solution_url: solutionUrl.trim() || null,
    };

    const supabase = createClient();
    const { data, error } = initial
      ? await supabase.from("questions").update(values).eq("id", initial.id).select("id").single()
      : await supabase.from("questions").insert(values).select("id").single();

    if (error) {
      setError(
        error.code === "23505"
          ? "That LeetCode number is already tracked."
          : error.message
      );
      setSaving(false);
      return;
    }

    try {
      if (initial) {
        await recomputeQuestion(supabase, data.id); // confidence sets the first interval
      } else {
        await logAttempt(supabase, data.id, {
          attempted_on: solvedOn,
          minutes: Number(minutes),
          grade,
          solution_url: null, // the problem's own GitHub link covers the first solve
          notes: null,
        });
      }
    } catch (err) {
      // The problem is saved; the dashboard self-heals an unscheduled question.
      setError((err as { message?: string }).message ?? "Saved, but scheduling failed.");
      setSaving(false);
      return;
    }

    // Land on the problem's page so its notes photos can be attached immediately.
    router.push(`/problems/${data.id}`);
    router.refresh();
  }

  const others = candidates.filter((f) => f.path !== filledFrom?.path);

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-5">
      {!initial && (
        <div className="flex flex-col gap-2 rounded-xl bg-raised/60 px-4 py-3">
          {filledFrom && filledFrom.date === dateSolved ? (
            <p className="flex items-center gap-1.5 text-xs font-semibold text-mint-ink">
              <span aria-hidden>✓</span>
              Filled from your repo: {filledFrom.date}/{filledFrom.number}.md. Add the topic, time, and grade.
            </p>
          ) : fillFailed ? (
            <p className="text-xs text-faint">Couldn&apos;t read that file from GitHub, so nothing was filled in.</p>
          ) : candidates.length > 1 ? (
            <p className="text-xs font-semibold text-muted">
              You pushed {candidates.length} new solutions that day. Which one is this?
            </p>
          ) : only ? (
            <p className="text-xs text-faint">Reading #{only.number} from your repo…</p>
          ) : (
            <RepoHint repo={repo} missing="No new solutions in your repo for this date." onRecheck={recheck} />
          )}
          {others.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              {filledFrom && <span className="text-xs text-faint">Not this one?</span>}
              {others.map((f) => (
                <button
                  key={f.path}
                  type="button"
                  onClick={() => fill(f, true)}
                  className="chip data bg-surface text-ink transition-colors duration-150 hover:bg-brand-soft hover:text-brand-ink"
                >
                  #{f.number}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      <label className="flex flex-col gap-1.5 text-sm font-semibold text-muted">
        URL
        <input
          name="url"
          type="url"
          required
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://leetcode.com/problems/two-sum/"
          className="field"
          onBlur={(e) => autofillFromUrl(e.target.value)}
        />
      </label>

      <label className="flex flex-col gap-1.5 text-sm font-semibold text-muted">
        Title
        <input
          name="title"
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Two Sum"
          className="field"
        />
      </label>

      <div className="grid grid-cols-2 gap-4">
        <label className="flex flex-col gap-1.5 text-sm font-semibold text-muted">
          LeetCode number
          <input
            name="leetcode_number"
            type="number"
            min={1}
            required
            value={leetcodeNumber}
            onChange={(e) => setLeetcodeNumber(e.target.value)}
            placeholder="1"
            className="field data"
          />
        </label>
        {!initial && (
          <label className="flex flex-col gap-1.5 text-sm font-semibold text-muted">
            Date solved
            <input
              name="date_solved"
              type="date"
              value={dateSolved}
              onChange={(e) => setDateSolved(e.target.value)}
              max={todayISO()}
              required
              className="field data"
            />
          </label>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <label className="flex flex-col gap-1.5 text-sm font-semibold text-muted">
          Difficulty
          <select
            name="difficulty"
            required
            value={difficulty}
            onChange={(e) => setDifficulty(e.target.value)}
            className="field"
          >
            <option value="" disabled>
              Choose…
            </option>
            {DIFFICULTIES.map((d) => (
              <option key={d}>{d}</option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-semibold text-muted">
          Topic
          <input
            name="topic"
            required
            defaultValue={initial?.topic}
            placeholder="two-pointers"
            className="field"
          />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-semibold text-muted">
          Confidence
          <select
            name="confidence"
            defaultValue={initial?.confidence ?? 3}
            required
            className="field data"
          >
            {[1, 2, 3, 4, 5].map((n) => (
              <option key={n} value={n}>
                {n} / 5
              </option>
            ))}
          </select>
        </label>
      </div>

      {!initial && (
        <GradeFields minutes={minutes} grade={grade} onMinutesChange={setMinutes} onGradeChange={setGrade} />
      )}

      <label className="flex flex-col gap-1.5 text-sm font-semibold text-muted">
        GitHub solution <span className="font-normal text-faint">(optional)</span>
        <input
          name="solution_url"
          type="url"
          value={solutionUrl}
          onChange={(e) => setSolutionUrl(e.target.value)}
          placeholder="https://github.com/you/leetcode/…"
          className="field"
        />
      </label>

      <label className="flex flex-col gap-1.5 text-sm font-semibold text-muted">
        Notes <span className="font-normal text-faint">(optional)</span>
        <textarea
          name="notes"
          rows={4}
          defaultValue={initial?.notes ?? ""}
          placeholder="Key insight, pattern, the thing future-you forgets…"
          className="field resize-y"
        />
      </label>

      {error && <p className="text-sm text-danger">{error}</p>}

      <button type="submit" disabled={saving} className="btn-primary self-start">
        {saving ? "Saving…" : initial ? "Save changes" : "Add to logbook ✨"}
      </button>
    </form>
  );
}
