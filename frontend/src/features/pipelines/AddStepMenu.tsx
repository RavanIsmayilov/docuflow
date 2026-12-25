import { Plus } from "lucide-react";
import type { StepKind } from "@/api/types";
import { STEP_COPY, STEP_KINDS } from "@/lib/steps";
import { Button } from "@/ui/Button";
import { Menu, MenuItem } from "@/ui/Menu";

export function AddStepMenu({ onAdd }: { onAdd: (kind: StepKind) => void }) {
  return (
    <Menu
      trigger={
        <Button>
          <Plus aria-hidden className="size-4" /> Add a step
        </Button>
      }
    >
      <div className="max-h-80 overflow-y-auto">
        {STEP_KINDS.map((kind) => (
          <MenuItem key={kind} onSelect={() => onAdd(kind)}>
            {STEP_COPY[kind].name}
          </MenuItem>
        ))}
      </div>
    </Menu>
  );
}
