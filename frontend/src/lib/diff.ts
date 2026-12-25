import { diffArrays } from "diff";

export interface Segment {
  kind: "same" | "added" | "removed";
  text: string;
}

export interface DiffLine {
  segments: Segment[];
  changed: boolean;
}

export interface TextDiff {
  lines: DiffLine[];
  added: number;
  removed: number;
  edited: number;
}

const SIMILARITY = 0.4;
const TOKEN = /[\p{L}\p{N}$€£](?:[^\s]*[\p{L}\p{N}%])?|\s+|\S/gu;

function whole(kind: Segment["kind"], text: string): DiffLine {
  return { segments: [{ kind, text }], changed: kind !== "same" };
}

function compareWords(before: string, after: string): Segment[] {
  return diffArrays(before.match(TOKEN) ?? [], after.match(TOKEN) ?? []).map(({ added, removed, value }) => ({
    kind: added ? "added" : removed ? "removed" : "same",
    text: value.join(""),
  }));
}

function similarity(segments: Segment[], before: string, after: string) {
  const shared = segments.reduce((sum, { kind, text }) => sum + (kind === "same" ? text.trim().length : 0), 0);
  return shared / Math.max(before.length, after.length, 1);
}

function pairLines(removed: string[], added: string[], diff: TextDiff) {
  let cursor = 0;
  for (const before of removed) {
    let match = -1;
    let segments: Segment[] = [];
    for (let index = cursor; index < added.length; index += 1) {
      const candidate = compareWords(before, added[index]!);
      if (similarity(candidate, before, added[index]!) >= SIMILARITY) {
        match = index;
        segments = candidate;
        break;
      }
    }
    if (match === -1) {
      diff.lines.push(whole("removed", before));
      diff.removed += 1;
      continue;
    }
    pushAdded(added.slice(cursor, match), diff);
    diff.lines.push({ segments, changed: true });
    diff.edited += 1;
    cursor = match + 1;
  }
  pushAdded(added.slice(cursor), diff);
}

function pushAdded(lines: string[], diff: TextDiff) {
  for (const line of lines) {
    diff.lines.push(whole("added", line));
    diff.added += 1;
  }
}

function toLines(text: string) {
  return text.split("\n").filter((line) => line.trim() !== "");
}

export function compareTexts(before: string, after: string): TextDiff {
  const diff: TextDiff = { lines: [], added: 0, removed: 0, edited: 0 };
  let pending: string[] = [];
  for (const { added, removed, value } of diffArrays(toLines(before), toLines(after))) {
    if (removed) {
      pending = value;
      continue;
    }
    if (added) {
      pairLines(pending, value, diff);
    } else {
      pairLines(pending, [], diff);
      diff.lines.push(...value.map((line) => whole("same", line)));
    }
    pending = [];
  }
  pairLines(pending, [], diff);
  return diff;
}
