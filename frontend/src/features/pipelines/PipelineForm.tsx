import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import type { FormEvent } from "react";
import type { PipelineInput } from "@/api/types";
import { useWorkspace, useWorkspaceApi } from "@/app/workspace";
import { useRefreshWorkspace } from "@/features/documents/mutations";
import { canManage } from "@/lib/access";
import { findStepProblem } from "@/lib/steps";
import { Button } from "@/ui/Button";
import { Field } from "@/ui/Field";
import { InlineError } from "@/ui/Notice";
import { showToast } from "@/ui/toast";
import { AddStepMenu } from "./AddStepMenu";
import { FailureSettings } from "./FailureSettings";
import { StepEditor } from "./StepEditor";
import { toInput, usePipelineDraft } from "./usePipelineDraft";

interface PipelineFormProps {
  id?: string;
  initial: PipelineInput;
}

export function PipelineForm({ id, initial }: PipelineFormProps) {
  const { id: workspaceId, role } = useWorkspace();
  const { pipelines } = useWorkspaceApi();
  const refresh = useRefreshWorkspace();
  const navigate = useNavigate();
  const actions = usePipelineDraft(initial);
  const { draft, set } = actions;
  const editable = canManage(role);
  const problem = draft.steps.length === 0 ? "Add at least one step." : findStepProblem(draft.steps);

  const save = useMutation({
    mutationFn: (input: PipelineInput) => (id ? pipelines.replace(id, input) : pipelines.create(input)),
    onSuccess: async ({ name }) => {
      await refresh();
      showToast(`Saved ${name}`);
      navigate({ to: "/$workspaceId/pipelines", params: { workspaceId } });
    },
    onError: () => undefined,
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!problem) save.mutate(toInput(draft));
  }

  return (
    <form onSubmit={submit} className="rounded-md bg-sheet px-5 py-8 shadow-sheet sm:px-11 sm:py-10">
      <fieldset disabled={!editable} className="space-y-8">
        <h1 className="text-3xl font-bold tracking-tight">{id ? initial.name : "New pipeline"}</h1>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Name" value={draft.name} required maxLength={120} onChange={(event) => set({ name: event.target.value })} />
          <Field label="Description" value={draft.description} maxLength={2000} onChange={(event) => set({ description: event.target.value })} />
        </div>
        <section>
          <h2 className="mb-3 text-xl font-bold tracking-tight">Steps, in order</h2>
          <ol className="mb-4 border-t border-line">
            {draft.steps.map((step, index) => (
              <StepEditor key={step.key} step={step} index={index} count={draft.steps.length} actions={actions} />
            ))}
          </ol>
          {editable && <AddStepMenu onAdd={actions.addStep} />}
        </section>
        <FailureSettings draft={draft} set={set} />
        {id && (
          <label className="flex items-center gap-3">
            <input
              type="checkbox"
              checked={draft.enabled}
              className="size-4.5 accent-action"
              onChange={(event) => set({ enabled: event.target.checked })}
            />
            Offer this pipeline when documents are added
          </label>
        )}
        <InlineError error={save.error} />
        {editable && (
          <div className="flex flex-wrap items-center gap-5">
            <Button type="submit" variant="primary" busy={save.isPending} disabled={problem !== null || !draft.name.trim()}>
              Save pipeline
            </Button>
            {problem && <p className="text-alarm">{problem}</p>}
          </div>
        )}
      </fieldset>
    </form>
  );
}
