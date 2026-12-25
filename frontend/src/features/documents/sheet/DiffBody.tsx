import type { DiffLine, TextDiff } from "@/lib/diff";
import { plural } from "@/lib/format";
import { DiffSegments } from "./DiffSegments";
import { DiffTable } from "./DiffTable";
import { groupLines } from "./groupLines";
import { useVisibleRows } from "./useVisibleRows";

function describe({ edited, added, removed }: TextDiff) {
  const parts = [
    edited > 0 && `${plural(edited, "line")} edited`,
    added > 0 && `${added} added`,
    removed > 0 && `${removed} removed`,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(", ") : "The text is the same in both versions.";
}

function Paragraph({ segments }: DiffLine) {
  return (
    <p className="max-w-[68ch] whitespace-pre-wrap wrap-anywhere">
      <DiffSegments segments={segments} />
    </p>
  );
}

export function DiffBody({ diff }: { diff: TextDiff }) {
  const { visible, more } = useVisibleRows(diff.lines);
  return (
    <>
      <p className="mb-6 font-semibold">{describe(diff)}</p>
      <div className="space-y-3.5 text-lg leading-relaxed">
        {groupLines(visible).map((group, index) =>
          group.tabular ? <DiffTable key={index} lines={group.lines} /> : <Paragraph key={index} {...group.lines[0]!} />,
        )}
      </div>
      {more}
    </>
  );
}
