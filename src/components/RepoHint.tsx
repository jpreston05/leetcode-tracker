import type { SolutionFilesState } from "@/components/useSolutionFiles";

/** One quiet line under a form field: what the solutions repo lookup found. */
export default function RepoHint({
  repo,
  found,
  missing,
  onRecheck,
}: {
  repo: SolutionFilesState;
  found?: string | false;
  missing: string;
  onRecheck: () => void;
}) {
  if (repo.status === "loading") return <p className="text-xs text-faint">Checking your solutions repo…</p>;
  if (repo.status === "error") {
    return <p className="text-xs text-faint">Couldn&apos;t reach GitHub, so nothing was filled in.</p>;
  }
  if (found) {
    return (
      <p className="flex items-center gap-1.5 text-xs font-semibold text-mint-ink">
        <span aria-hidden>✓</span>
        {found}
      </p>
    );
  }
  return (
    <p className="text-xs text-faint">
      {missing}{" "}
      <button type="button" onClick={onRecheck} className="underline underline-offset-2 hover:text-ink">
        Check again
      </button>
    </p>
  );
}
