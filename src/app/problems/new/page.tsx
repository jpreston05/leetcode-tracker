import AppNav from "@/components/AppNav";
import ProblemForm from "@/components/ProblemForm";
import { createClient } from "@/lib/supabase/server";

export default async function NewProblemPage() {
  // Already-tracked numbers, so the repo autofill only offers genuinely new solves.
  const supabase = await createClient();
  const { data } = await supabase.from("questions").select("leetcode_number");
  const trackedNumbers = (data ?? []).map((q) => q.leetcode_number as number);

  return (
    <>
      <AppNav />
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-10 sm:px-6">
        <div className="mb-8">
          <h1 className="text-3xl font-extrabold tracking-tight">Log a new solve</h1>
          <p className="mt-1 text-sm text-muted">
            Your time, grade, and confidence set the first review: a week out if it went well, tomorrow if not.
          </p>
        </div>
        <div className="card p-5 sm:p-7">
          <ProblemForm trackedNumbers={trackedNumbers} />
        </div>
      </main>
    </>
  );
}
