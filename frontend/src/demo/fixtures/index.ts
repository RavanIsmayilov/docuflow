import type { PipelineInput } from "@/api/types";
import { createStep, standardPipeline } from "@/lib/steps";
import { addDocument, addVersion, db, record } from "../db";
import { addPipeline } from "../routes/pipelines";
import { createJob, runJobInstantly } from "../worker";
import { FIXTURES, type FixtureFile } from "./files";

const WORKSPACE_ID = "0d0c0000-0000-4000-8000-000000000010";
const DAY_MS = 86_400_000;
const VERSION_GAP_DAYS = 9;
const SETUP_DAYS_AGO = 60;

const daysAgo = (days: number) => new Date(Date.now() - days * DAY_MS);

const documentId = (index: number) => `0d0c0000-0000-4000-8000-0000000001${String(index).padStart(2, "0")}`;

const keywordPipeline = (): PipelineInput => ({
  ...standardPipeline(),
  name: "Shipments",
  description: "Collects shipment numbers and the words used most.",
  steps: [
    createStep("file_validation"),
    createStep("text_extraction"),
    { kind: "regex_extraction", optional: false, config: { pattern: "NW-[0-9]{4}" } },
    createStep("keyword_extraction"),
    createStep("search_indexing"),
  ],
});

function originalContent({ extension }: FixtureFile, text: string) {
  if (extension === "csv") return new Blob([text.replaceAll("\t", ",")]);
  if (extension === "json") return new Blob([`[${text.split("\n").join(",\n")}]`]);
  return null;
}

function seedDocument(file: FixtureFile, index: number, pipeline: ReturnType<typeof addPipeline>) {
  const oldest = file.daysAgo + (file.versions.length - 1) * VERSION_GAP_DAYS;
  const document = addDocument(WORKSPACE_ID, file.tags, daysAgo(oldest), documentId(index));
  file.versions.forEach((text, position) => {
    const at = daysAgo(oldest - position * VERSION_GAP_DAYS);
    const version = addVersion(document, {
      ...file,
      text,
      content: originalContent(file, text),
      sha256: `${index}${position}`.padStart(64, "0"),
      at,
    });
    record(WORKSPACE_ID, position === 0 ? "document.uploaded" : "version.created", document.id, at);
    runJobInstantly(createJob(version, pipeline, at), at);
  });
}

export function seed() {
  const setup = daysAgo(SETUP_DAYS_AGO);
  db.workspaces.push({ id: WORKSPACE_ID, name: "Northwind Legal", role: "owner" });
  record(WORKSPACE_ID, "workspace.created", WORKSPACE_ID, setup);
  addPipeline(WORKSPACE_ID, keywordPipeline(), setup);
  const standard = addPipeline(WORKSPACE_ID, standardPipeline(), setup);
  FIXTURES.forEach((file, index) => seedDocument(file, index, standard));
  db.audit.sort((left, right) => right.timestamp.localeCompare(left.timestamp));
  db.jobs.sort((left, right) => right.created_at.localeCompare(left.created_at));
}
