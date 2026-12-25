import { useQuery } from "@tanstack/react-query";
import { ChevronDown } from "lucide-react";
import { pipelinesQuery } from "@/api/queries";
import { useWorkspace } from "@/app/workspace";
import { Button } from "@/ui/Button";
import { Menu, MenuItem } from "@/ui/Menu";
import { useJobActions } from "./mutations";

interface ProcessButtonProps {
  versionId: string;
  label?: string;
  variant?: "plain" | "link";
}

export function ProcessButton({ versionId, label = "Process", variant = "plain" }: ProcessButtonProps) {
  const { id: workspaceId } = useWorkspace();
  const { data } = useQuery(pipelinesQuery(workspaceId));
  const { create } = useJobActions();
  const pipelines = data?.items.filter(({ enabled }) => enabled) ?? [];

  if (pipelines.length <= 1) {
    const pipeline = pipelines[0];
    return (
      <Button
        variant={variant}
        busy={create.isPending}
        disabled={!pipeline}
        onClick={() => pipeline && create.mutate({ versionId, pipelineId: pipeline.id })}
      >
        {label}
      </Button>
    );
  }
  return (
    <Menu
      trigger={
        <Button variant={variant} busy={create.isPending}>
          {label} with <ChevronDown aria-hidden className="size-4" />
        </Button>
      }
    >
      {pipelines.map(({ id, name }) => (
        <MenuItem key={id} onSelect={() => create.mutate({ versionId, pipelineId: id })}>
          {name}
        </MenuItem>
      ))}
    </Menu>
  );
}
