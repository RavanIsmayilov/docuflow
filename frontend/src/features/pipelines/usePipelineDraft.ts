import { useState } from "react";
import type { PipelineInput, PipelineStep, StepConfig, StepKind } from "@/api/types";
import { createStep } from "@/lib/steps";

export interface DraftStep extends PipelineStep {
  key: string;
}

export type PipelineDraft = Omit<PipelineInput, "steps"> & { steps: DraftStep[] };

const withKey = (step: PipelineStep): DraftStep => ({ ...step, key: crypto.randomUUID() });

export function toInput({ steps, ...draft }: PipelineDraft): PipelineInput {
  return { ...draft, name: draft.name.trim(), steps: steps.map(({ key: _key, ...step }) => step) };
}

function toDraft(input: PipelineInput): PipelineDraft {
  const { name, description, enabled, failure_policy, max_retries, timeout_seconds } = input;
  return { name, description, enabled, failure_policy, max_retries, timeout_seconds, steps: input.steps.map(withKey) };
}

export function usePipelineDraft(initial: PipelineInput) {
  const [draft, setDraft] = useState(() => toDraft(initial));

  function setSteps(change: (steps: DraftStep[]) => DraftStep[]) {
    setDraft((current) => ({ ...current, steps: change(current.steps) }));
  }

  return {
    draft,
    set: (next: Partial<Omit<PipelineDraft, "steps">>) => setDraft((current) => ({ ...current, ...next })),
    addStep: (kind: StepKind) => setSteps((steps) => [...steps, withKey(createStep(kind))]),
    removeStep: (key: string) => setSteps((steps) => steps.filter((step) => step.key !== key)),
    moveStep: (from: number, to: number) =>
      setSteps((steps) => {
        const next = [...steps];
        next.splice(to, 0, ...next.splice(from, 1));
        return next;
      }),
    configure: (key: string, config: StepConfig) =>
      setSteps((steps) => steps.map((step) => (step.key === key ? { ...step, config: { ...step.config, ...config } } : step))),
    setOptional: (key: string, optional: boolean) =>
      setSteps((steps) => steps.map((step) => (step.key === key ? { ...step, optional } : step))),
  };
}

export type PipelineDraftActions = ReturnType<typeof usePipelineDraft>;
