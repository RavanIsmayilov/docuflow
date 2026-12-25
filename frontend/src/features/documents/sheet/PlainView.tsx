import type { DocumentVersion } from "@/api/types";
import { LoadError } from "@/ui/Notice";
import { Skeleton } from "@/ui/Skeleton";
import { useVersionText } from "../useVersionJob";
import { toBlocks, withoutTitle, type Block } from "./blocks";
import { MissingText } from "./MissingText";
import { TextTable } from "./TextTable";
import { useVisibleRows } from "./useVisibleRows";

interface PlainViewProps {
  version: DocumentVersion;
  title: string;
}

export function PlainView({ version, title }: PlainViewProps) {
  const { text, latest, isPending, error, refetch } = useVersionText(version.id);
  if (error) return <LoadError error={error} onRetry={refetch} />;
  if (isPending) return <Skeleton rows={8} />;
  if (text === undefined) return <MissingText version={version} job={latest} />;
  return <TextBody key={version.id} blocks={toBlocks(withoutTitle(text, title), version.extension)} />;
}

function TextBody({ blocks }: { blocks: Block[] }) {
  const { visible, more } = useVisibleRows(blocks);
  if (blocks.length === 0) return <p className="text-muted">No text was found in this file.</p>;
  return (
    <>
      <div className="space-y-3.5 text-lg leading-relaxed">
        {visible.map((block, index) => (
          <TextBlock key={index} {...block} />
        ))}
      </div>
      {more}
    </>
  );
}

function TextBlock(block: Block) {
  if (block.kind === "table") return <TextTable rows={block.rows} />;
  if (block.kind === "code") {
    return <pre className="overflow-x-auto rounded-lg bg-paper p-4 font-mono text-sm leading-relaxed">{block.text}</pre>;
  }
  return <p className="max-w-[68ch] wrap-anywhere">{block.text}</p>;
}
