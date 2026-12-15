"use client";

import { useCallback, useEffect, useState } from "react";
import { fetchSolutionFiles, type SolutionFile } from "@/lib/solutions";

export type SolutionFilesState =
  | { status: "loading" }
  | { status: "ready"; files: SolutionFile[] }
  | { status: "error" };

/**
 * The solutions repo's file list, fetched once when a logging form opens.
 * `recheck` fetches again, for a solution pushed after the form opened.
 */
export function useSolutionFiles(enabled: boolean) {
  const [state, setState] = useState<SolutionFilesState>({ status: "loading" });

  const load = useCallback(() => {
    let cancelled = false;
    fetchSolutionFiles()
      .then((files) => !cancelled && setState({ status: "ready", files }))
      .catch(() => !cancelled && setState({ status: "error" }));
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => (enabled ? load() : undefined), [enabled, load]);

  const recheck = () => {
    setState({ status: "loading" });
    load();
  };

  return { state, recheck };
}
