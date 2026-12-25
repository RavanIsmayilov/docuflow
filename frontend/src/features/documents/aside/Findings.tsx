import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { jobResultsQuery } from "@/api/queries";
import type { DocumentVersion, Job } from "@/api/types";
import { useWorkspace } from "@/app/workspace";
import { Button } from "@/ui/Button";
import { useVersionJobs } from "../useVersionJob";
import { Panel } from "./Panel";
import { readFindings, type Finding } from "./readFindings";

const PREVIEW = 4;

export function Findings({ version }: { version: DocumentVersion }) {
  const { latest, completed } = useVersionJobs(version.id);
  const job = completed ?? latest;
  return job ? <FindingsList job={job} /> : null;
}

function FindingsList({ job }: { job: Job }) {
  const { id: workspaceId } = useWorkspace();
  const { data } = useQuery(jobResultsQuery(workspaceId, job));
  const findings = data ? readFindings(data.results) : [];
  if (findings.length === 0) return null;
  return (
    <Panel title="Found in the text">
      <dl className="space-y-2.5">
        {findings.map((finding) => (
          <FindingRow key={finding.label} {...finding} />
        ))}
      </dl>
    </Panel>
  );
}

function FindingRow({ label, values }: Finding) {
  const [expanded, setExpanded] = useState(false);
  const visible = expanded ? values : values.slice(0, PREVIEW);
  const hidden = values.length - visible.length;
  return (
    <div>
      <dt className="text-sm text-muted">{label}</dt>
      {visible.map((value, index) => (
        <dd key={index} className="font-semibold wrap-anywhere">
          {value}
        </dd>
      ))}
      {hidden > 0 && (
        <dd>
          <Button variant="link" onClick={() => setExpanded(true)}>
            {hidden} more
          </Button>
        </dd>
      )}
    </div>
  );
}
