import type { DocumentVersion } from "@/api/types";
import { Button } from "@/ui/Button";
import { Select } from "@/ui/Select";
import type { VersionChoice } from "../useVersionChoice";

interface CompareBarProps {
  versions: DocumentVersion[];
  choice: VersionChoice;
}

export function CompareBar({ versions, choice }: CompareBarProps) {
  const { shown, previous, comparing, choose } = choice;
  const version = shown.current ? undefined : shown.number;
  const others = versions.filter(({ number }) => number !== shown.number);
  if (others.length === 0) return null;

  if (!comparing || !previous) {
    return (
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-muted">
        Version {shown.number}
        <Button variant="link" onClick={() => choose({ version, against: previous?.number ?? others[0]?.number })}>
          Show what changed
        </Button>
      </div>
    );
  }

  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-muted">
      <span className="flex items-center gap-2.5">
        <span>
          What changed in version {shown.number} since{others.length === 1 && ` version ${previous.number}`}
        </span>
        {others.length > 1 && (
          <Select
            label="Compare with"
            value={String(previous.number)}
            options={others.map(({ number }) => ({ value: String(number), label: `version ${number}` }))}
            onChange={(against) => choose({ version, against: Number(against) })}
            className="h-9 text-ink"
          />
        )}
      </span>
      <Button variant="link" onClick={() => choose({ version, plain: true })}>
        Show the text only
      </Button>
    </div>
  );
}
