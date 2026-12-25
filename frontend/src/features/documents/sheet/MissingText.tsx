import { isActive } from "@/api/queries";
import type { DocumentVersion, Job } from "@/api/types";
import { useWorkspace } from "@/app/workspace";
import { canProcess } from "@/lib/access";
import { describeFailure } from "@/lib/failures";
import { Button } from "@/ui/Button";
import { Notice } from "@/ui/Notice";
import { Skeleton } from "@/ui/Skeleton";
import { useJobActions } from "../mutations";
import { ProcessButton } from "../ProcessButton";

interface MissingTextProps {
  version: DocumentVersion;
  job: Job | undefined;
}

export function MissingText({ version, job }: MissingTextProps) {
  const { role } = useWorkspace();
  const { retry } = useJobActions();

  if (job && isActive(job.state)) {
    return (
      <>
        <p className="mb-4 text-lg text-muted">Reading version {version.number}. The text will appear here.</p>
        <Skeleton rows={7} />
      </>
    );
  }
  if (job && job.state !== "completed") {
    return (
      <Notice
        title={`Version ${version.number} could not be read`}
        action={
          canProcess(role) && (
            <Button busy={retry.isPending} onClick={() => retry.mutate(job.id)}>
              Try again
            </Button>
          )
        }
      >
        {describeFailure(job.failure_code, job.failure_message) ?? "Processing was stopped."}
      </Notice>
    );
  }
  return (
    <Notice
      title={`Version ${version.number} is not processed yet`}
      action={canProcess(role) && <ProcessButton versionId={version.id} />}
    >
      Process it to read the text and make it searchable.
    </Notice>
  );
}
