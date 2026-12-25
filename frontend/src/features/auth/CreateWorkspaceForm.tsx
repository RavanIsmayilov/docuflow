import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { workspaceApi, workspacesApi } from "@/api/endpoints";
import { workspacesQuery } from "@/api/queries";
import { standardPipeline } from "@/lib/steps";
import { Button } from "@/ui/Button";
import { Field } from "@/ui/Field";
import { InlineError } from "@/ui/Notice";

async function createWithPipeline(name: string) {
  const workspace = await workspacesApi.create(name);
  await workspaceApi(workspace.id).pipelines.create(standardPipeline());
  return workspace;
}

export function CreateWorkspaceForm({ onCreated }: { onCreated?: () => void }) {
  const [name, setName] = useState("");
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const create = useMutation({
    mutationFn: createWithPipeline,
    onSuccess: async ({ id }) => {
      await queryClient.invalidateQueries({ queryKey: workspacesQuery.queryKey });
      onCreated?.();
      navigate({ to: "/$workspaceId/documents", params: { workspaceId: id } });
    },
    onError: () => undefined,
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    create.mutate(name.trim());
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <Field
        label="Workspace name"
        value={name}
        required
        maxLength={120}
        autoFocus
        onChange={(event) => setName(event.target.value)}
      />
      <InlineError error={create.error} />
      <Button type="submit" variant="primary" busy={create.isPending} disabled={!name.trim()}>
        Create workspace
      </Button>
    </form>
  );
}
