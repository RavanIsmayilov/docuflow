import { ArrowDown, ArrowUp, X, type LucideIcon } from "lucide-react";
import { STEP_COPY } from "@/lib/steps";
import { StepSettings } from "./StepSettings";
import type { DraftStep, PipelineDraftActions } from "./usePipelineDraft";

interface StepEditorProps {
  step: DraftStep;
  index: number;
  count: number;
  actions: PipelineDraftActions;
}

export function StepEditor({ step, index, count, actions }: StepEditorProps) {
  const { name, hint } = STEP_COPY[step.kind];
  const skippable = actions.draft.failure_policy === "skip_optional" && step.kind !== "text_extraction";
  return (
    <li className="border-b border-line py-3.5">
      <div className="grid grid-cols-[1.75rem_minmax(0,1fr)_auto] gap-x-2">
        <span className="text-muted tabular-nums">{index + 1}.</span>
        <div>
          <p className="font-semibold">{name}</p>
          <p className="text-sm text-muted">{hint}</p>
        </div>
        <div className="flex">
          <IconButton icon={ArrowUp} label={`Move ${name} up`} disabled={index === 0} onClick={() => actions.moveStep(index, index - 1)} />
          <IconButton icon={ArrowDown} label={`Move ${name} down`} disabled={index === count - 1} onClick={() => actions.moveStep(index, index + 1)} />
          <IconButton icon={X} label={`Remove ${name}`} onClick={() => actions.removeStep(step.key)} />
        </div>
        <div className="col-start-2 col-end-4">
          <StepSettings step={step} onChange={(config) => actions.configure(step.key, config)} />
          {skippable && (
            <label className="mt-3 flex items-center gap-2.5">
              <input
                type="checkbox"
                checked={step.optional}
                className="size-4.5 accent-action"
                onChange={(event) => actions.setOptional(step.key, event.target.checked)}
              />
              Optional
            </label>
          )}
        </div>
      </div>
    </li>
  );
}

interface IconButtonProps {
  icon: LucideIcon;
  label: string;
  disabled?: boolean;
  onClick: () => void;
}

function IconButton({ icon: Icon, label, disabled = false, onClick }: IconButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      className="grid size-9 place-items-center rounded-full text-muted hover:bg-paper hover:text-ink disabled:opacity-30"
      onClick={onClick}
    >
      <Icon aria-hidden className="size-4" />
    </button>
  );
}
