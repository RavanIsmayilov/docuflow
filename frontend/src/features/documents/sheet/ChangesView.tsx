import { useMemo } from "react";
import type { DocumentVersion } from "@/api/types";
import { compareTexts } from "@/lib/diff";
import { LoadError } from "@/ui/Notice";
import { Skeleton } from "@/ui/Skeleton";
import { useVersionText } from "../useVersionJob";
import { withoutTitle } from "./blocks";
import { DiffBody } from "./DiffBody";
import { MissingText } from "./MissingText";

interface ChangesViewProps {
  before: DocumentVersion;
  after: DocumentVersion;
  title: string;
}

export function ChangesView({ before, after, title }: ChangesViewProps) {
  const left = useVersionText(before.id);
  const right = useVersionText(after.id);
  const diff = useMemo(
    () =>
      left.text === undefined || right.text === undefined
        ? null
        : compareTexts(withoutTitle(left.text, title), withoutTitle(right.text, title)),
    [left.text, right.text, title],
  );

  const failed = [left, right].find(({ error }) => error);
  if (failed?.error) return <LoadError error={failed.error} onRetry={failed.refetch} />;
  if (left.isPending || right.isPending) return <Skeleton rows={8} />;
  if (right.text === undefined) return <MissingText version={after} job={right.latest} />;
  if (left.text === undefined) return <MissingText version={before} job={left.latest} />;
  return diff && <DiffBody diff={diff} />;
}
