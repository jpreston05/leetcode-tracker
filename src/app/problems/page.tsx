import Link from "next/link";
import AppNav from "@/components/AppNav";
import EmptyScene from "@/components/EmptyScene";
import ProblemFilters from "@/components/ProblemFilters";
import ProblemsList, { type ProblemListRow } from "@/components/ProblemsList";
import { createClient } from "@/lib/supabase/server";
import { todayISO } from "@/lib/dates";
import { filterProblems, lastGrades, parseStatus } from "@/lib/filters";
import type { Attempt, Grade, PublicAttempt, PublicQuestion, Question } from "@/lib/types";

export default async function ProblemsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; topic?: string; status?: string }>;
}) {
  const params = await searchParams;
  const q = params.q?.trim() ?? "";
  const topic = params.topic?.trim() ?? "";
  const status = parseStatus(params.status);
  const supabase = await createClient();
  const today = todayISO();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const isOwner = !!user;

  // Fetch the whole logbook (≤150 rows) and filter in memory, so the topic
  // list and status filters see every problem. Owner reads the base tables
  // (with schedule); the public view reads the anon-safe views.
  let allRows: (ProblemListRow & { lastGrade: Grade | null })[];
  let listError: string | null;

  if (isOwner) {
    type OwnerRow = Question & { attempts: Pick<Attempt, "grade" | "attempted_on" | "created_at">[] };
    const { data, error } = await supabase
      .from("questions")
      .select("*, attempts(grade, attempted_on, created_at)")
      .order("leetcode_number")
      .overrideTypes<OwnerRow[]>();
    listError = error?.message ?? null;
    allRows = (data ?? []).map(({ attempts, ...question }) => {
      const chronological = [...attempts].sort(
        (a, b) => a.attempted_on.localeCompare(b.attempted_on) || a.created_at.localeCompare(b.created_at)
      );
      return {
        ...question,
        retired: question.retired_on !== null,
        attempts: attempts.length,
        lastGrade: chronological.at(-1)?.grade ?? null,
      };
    });
  } else {
    const [questionsRes, attemptsRes] = await Promise.all([
      supabase.from("public_questions").select("*").order("leetcode_number").overrideTypes<PublicQuestion[]>(),
      supabase
        .from("public_attempts")
        .select("question_id, seq, grade")
        .order("seq")
        .overrideTypes<Pick<PublicAttempt, "question_id" | "seq" | "grade">[]>(),
    ]);
    listError = questionsRes.error?.message ?? attemptsRes.error?.message ?? null;
    const attempts = attemptsRes.data ?? [];
    const grades = lastGrades(attempts);
    const counts = new Map<string, number>();
    for (const a of attempts) counts.set(a.question_id, (counts.get(a.question_id) ?? 0) + 1);
    allRows = (questionsRes.data ?? []).map((question) => ({
      ...question,
      attempts: counts.get(question.id) ?? 0,
      lastGrade: grades.get(question.id) ?? null,
    }));
  }

  const rows = filterProblems(allRows, { q, topic, status });
  const topics = [...new Set(allRows.map((r) => r.topic))].sort();
  const filtered = Boolean(q || topic || status);

  return (
    <>
      <AppNav isOwner={isOwner} />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:px-6">
        <div className="mb-6 flex items-baseline gap-2">
          <h1 className="text-3xl font-extrabold tracking-tight">Problems</h1>
          {allRows.length > 0 && (
            <span className="chip data bg-brand-soft text-brand-ink">
              {filtered ? `${rows.length} of ${allRows.length}` : allRows.length}
            </span>
          )}
        </div>

        {allRows.length > 0 && <ProblemFilters q={q} topic={topic} status={status} topics={topics} />}

        {listError && <p className="text-sm text-danger">{listError}</p>}

        {rows.length === 0 &&
          !listError &&
          (filtered ? (
            <p className="text-sm text-muted">
              No matches.{" "}
              <Link href="/problems" className="underline">
                Clear filters.
              </Link>
            </p>
          ) : isOwner ? (
            <EmptyScene
              title="The logbook is empty"
              body="Every problem you add gets reviewed until you can solve it cleanly after three weeks away."
              action={{ href: "/problems/new", label: "Add your first solve" }}
            />
          ) : (
            <p className="text-sm text-muted">No problems logged yet.</p>
          ))}

        {rows.length > 0 && (
          <ProblemsList rows={rows} today={today} />
        )}
      </main>
    </>
  );
}
