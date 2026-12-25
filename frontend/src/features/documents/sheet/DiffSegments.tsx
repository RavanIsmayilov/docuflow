import type { Segment } from "@/lib/diff";

const TAGS = { same: "span", added: "mark", removed: "del" } as const;

export function DiffSegments({ segments }: { segments: Segment[] }) {
  return segments.map(({ kind, text }, index) => {
    const Tag = TAGS[kind];
    return <Tag key={index}>{text}</Tag>;
  });
}
