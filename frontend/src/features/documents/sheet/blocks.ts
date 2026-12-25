import type { Extension } from "@/api/types";

export type Block =
  | { kind: "paragraph"; text: string }
  | { kind: "code"; text: string }
  | { kind: "table"; rows: string[][] };

export function withoutTitle(text: string, title: string) {
  const [first = "", ...rest] = text.trimStart().split("\n");
  return first.trim().toLowerCase() === title.toLowerCase() ? rest.join("\n") : text;
}

function formatJson(line: string) {
  try {
    return JSON.stringify(JSON.parse(line), null, 2);
  } catch {
    return line;
  }
}

export function toBlocks(text: string, extension: Extension): Block[] {
  const lines = text.split("\n").filter((line) => line.trim() !== "");
  if (extension === "json") return lines.map((line) => ({ kind: "code", text: formatJson(line) }));
  const blocks: Block[] = [];
  for (const line of lines) {
    const last = blocks.at(-1);
    if (!line.includes("\t")) blocks.push({ kind: "paragraph", text: line });
    else if (last?.kind === "table") last.rows.push(line.split("\t"));
    else blocks.push({ kind: "table", rows: [line.split("\t")] });
  }
  return blocks;
}
