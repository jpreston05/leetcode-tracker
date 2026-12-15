"use client";

import Link from "next/link";
import { STATUS_FILTERS, type StatusFilter } from "@/lib/filters";
import { gradeChip, statusChip } from "@/lib/ui";

const STATUS_LABEL: Record<StatusFilter, string> = {
  clean: "Clean",
  shaky: "Shaky",
  failed: "Failed",
  retired: "Retired",
};

// active chip wears its role colour; the label always carries the meaning
const ACTIVE_CHIP: Record<StatusFilter, string> = {
  clean: gradeChip.clean,
  shaky: gradeChip.shaky,
  failed: gradeChip.failed,
  retired: statusChip.retired,
};
const IDLE_CHIP = "chip bg-raised text-muted hover:text-ink";

/**
 * Search, topic, and status for the problems list. Plain GET form + links, so
 * every filter lives in the URL; the topic select submits as soon as it changes.
 */
export default function ProblemFilters({
  q,
  topic,
  status,
  topics,
}: {
  q: string;
  topic: string;
  status: StatusFilter | null;
  topics: string[];
}) {
  const hrefWith = (next: StatusFilter | null) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (topic) params.set("topic", topic);
    if (next) params.set("status", next);
    const qs = params.toString();
    return qs ? `/problems?${qs}` : "/problems";
  };

  return (
    <div className="mb-6 flex flex-col gap-3">
      <form action="/problems" className="flex flex-wrap items-center gap-3">
        <input
          type="search"
          name="q"
          defaultValue={q}
          placeholder="Search title, topic, or number…"
          className="field max-w-xs"
          aria-label="Search problems"
        />
        <select
          name="topic"
          defaultValue={topics.find((t) => t.toLowerCase() === topic.toLowerCase()) ?? ""}
          onChange={(e) => e.currentTarget.form?.requestSubmit()}
          aria-label="Filter by topic"
          className="field w-auto"
        >
          <option value="">All topics</option>
          {topics.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
        {status && <input type="hidden" name="status" value={status} />}
      </form>

      <nav aria-label="Filter by status" className="flex flex-wrap items-center gap-2 text-xs">
        <Link
          href={hrefWith(null)}
          aria-current={status === null ? "page" : undefined}
          className={status === null ? "chip bg-brand-soft text-brand-ink" : IDLE_CHIP}
        >
          All
        </Link>
        {STATUS_FILTERS.map((s) => (
          <Link
            key={s}
            href={hrefWith(status === s ? null : s)}
            aria-current={status === s ? "page" : undefined}
            className={status === s ? ACTIVE_CHIP[s] : IDLE_CHIP}
          >
            {STATUS_LABEL[s]}
          </Link>
        ))}
        <span className="text-faint">· grades are each problem&apos;s latest, in review only</span>
      </nav>
    </div>
  );
}
