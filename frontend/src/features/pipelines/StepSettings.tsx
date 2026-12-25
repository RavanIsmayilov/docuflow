import type { PipelineStep, StepConfig } from "@/api/types";
import { Field } from "@/ui/Field";
import { RulesEditor } from "./RulesEditor";

interface StepSettingsProps {
  step: PipelineStep;
  onChange: (config: StepConfig) => void;
}

const MAX_KEYWORDS = 100;

export function StepSettings({ step: { kind, config }, onChange }: StepSettingsProps) {
  switch (kind) {
    case "regex_extraction":
      return (
        <Field
          className="mt-3 max-w-md"
          label="Pattern"
          value={config.pattern ?? ""}
          maxLength={500}
          placeholder="INV-[0-9]{4}"
          onChange={(event) => onChange({ pattern: event.target.value })}
        />
      );
    case "keyword_extraction":
      return (
        <Field
          className="mt-3 max-w-40"
          label="How many"
          type="number"
          min={1}
          max={MAX_KEYWORDS}
          required
          value={config.keyword_count ?? 20}
          onChange={(event) => onChange({ keyword_count: event.target.valueAsNumber || 1 })}
        />
      );
    case "classification":
      return <RulesEditor rules={config.rules ?? []} onChange={(rules) => onChange({ rules })} />;
    default:
      return null;
  }
}
