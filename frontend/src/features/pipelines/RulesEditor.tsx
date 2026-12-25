import type { ClassificationRule } from "@/api/types";
import { Button } from "@/ui/Button";
import { Field } from "@/ui/Field";
import { TagInput } from "@/ui/TagInput";

interface RulesEditorProps {
  rules: ClassificationRule[];
  onChange: (rules: ClassificationRule[]) => void;
}

const EMPTY_RULE: ClassificationRule = { label: "", required_keywords: [], optional_keywords: [], minimum_score: 0.5 };

export function RulesEditor({ rules, onChange }: RulesEditorProps) {
  function change(index: number, next: Partial<ClassificationRule>) {
    onChange(rules.map((rule, position) => (position === index ? { ...rule, ...next } : rule)));
  }

  return (
    <div className="mt-3 space-y-3">
      {rules.map((rule, index) => (
        <div key={index} className="grid gap-4 rounded-lg bg-paper p-4 sm:grid-cols-3">
          <Field
            label="Type"
            value={rule.label}
            required
            maxLength={100}
            onChange={(event) => change(index, { label: event.target.value })}
          />
          <TagInput
            label="Must contain"
            tags={rule.required_keywords}
            onChange={(required_keywords) => change(index, { required_keywords })}
          />
          <TagInput
            label="May contain"
            tags={rule.optional_keywords}
            onChange={(optional_keywords) => change(index, { optional_keywords })}
          />
          <Button
            variant="danger"
            className="justify-self-start"
            onClick={() => onChange(rules.filter((_, position) => position !== index))}
          >
            Remove {rule.label || "this type"}
          </Button>
        </div>
      ))}
      <Button variant="link" onClick={() => onChange([...rules, EMPTY_RULE])}>
        Add a type
      </Button>
    </div>
  );
}
