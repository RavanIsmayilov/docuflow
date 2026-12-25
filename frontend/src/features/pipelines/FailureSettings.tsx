import type { FailurePolicy } from "@/api/types";
import { POLICY_COPY } from "@/lib/steps";
import { Field } from "@/ui/Field";
import { Select } from "@/ui/Select";
import type { PipelineDraft, PipelineDraftActions } from "./usePipelineDraft";

interface FailureSettingsProps {
  draft: PipelineDraft;
  set: PipelineDraftActions["set"];
}

const OPTIONS = (Object.entries(POLICY_COPY) as [FailurePolicy, string][]).map(([value, label]) => ({ value, label }));

export function FailureSettings({ draft, set }: FailureSettingsProps) {
  return (
    <section>
      <h2 className="mb-3 text-xl font-bold tracking-tight">If a step fails</h2>
      <div className="flex flex-wrap items-end gap-5">
        <Select
          label="If a step fails"
          value={draft.failure_policy}
          options={OPTIONS}
          onChange={(failure_policy) => set({ failure_policy })}
        />
        {draft.failure_policy === "retry" && (
          <Field
            className="w-32"
            label="Extra tries"
            type="number"
            min={0}
            max={10}
            required
            value={draft.max_retries}
            onChange={(event) => set({ max_retries: event.target.valueAsNumber || 0 })}
          />
        )}
      </div>
    </section>
  );
}
