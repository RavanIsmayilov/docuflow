import type { DiffLine, Segment } from "@/lib/diff";

export interface LineGroup {
  tabular: boolean;
  lines: DiffLine[];
}

const isTabular = ({ segments }: DiffLine) => segments.some(({ text }) => text.includes("\t"));

export function groupLines(lines: DiffLine[]) {
  const groups: LineGroup[] = [];
  for (const line of lines) {
    const tabular = isTabular(line);
    const last = groups.at(-1);
    if (tabular && last?.tabular) last.lines.push(line);
    else groups.push({ tabular, lines: [line] });
  }
  return groups;
}

export function toCells({ segments }: DiffLine) {
  const cells: Segment[][] = [[]];
  for (const { kind, text } of segments) {
    text.split("\t").forEach((part, index) => {
      if (index > 0) cells.push([]);
      if (part) cells.at(-1)!.push({ kind, text: part });
    });
  }
  return cells;
}
