import type { ClassificationRule, FailurePolicy, PipelineInput, PipelineStep, StepKind } from "@/api/types";

interface StepCopy {
  name: string;
  done: string;
  hint: string;
}

export const STEP_COPY: Record<StepKind, StepCopy> = {
  file_validation: { name: "Check the file", done: "File checked", hint: "Confirms the content matches its type and checksum." },
  metadata_extraction: { name: "Read properties", done: "Properties read", hint: "Author, title, sheet names or column names." },
  text_extraction: { name: "Extract text", done: "Text extracted", hint: "Every step below it works on this text." },
  text_normalization: { name: "Normalize characters", done: "Characters normalized", hint: "Unifies equivalent characters and line breaks." },
  whitespace_cleanup: { name: "Clean up spacing", done: "Spacing cleaned", hint: "Removes extra spaces and blank lines." },
  language_detection: { name: "Detect language", done: "Language detected", hint: "English, Spanish, French, German or Azerbaijani." },
  keyword_extraction: { name: "Count keywords", done: "Keywords counted", hint: "Lists the words that appear most often." },
  email_detection: { name: "Find emails", done: "Emails found", hint: "Collects every email address." },
  phone_detection: { name: "Find phone numbers", done: "Phone numbers found", hint: "Collects every phone number." },
  date_detection: { name: "Find dates", done: "Dates found", hint: "Collects dates such as 2026-02-01." },
  monetary_detection: { name: "Find amounts", done: "Amounts found", hint: "Collects sums in dollars, euros, pounds and manat." },
  regex_extraction: { name: "Match a pattern", done: "Pattern matched", hint: "Collects everything your regular expression matches." },
  classification: { name: "Classify", done: "Classified", hint: "Picks a type from the keywords you list." },
  sensitive_summary: { name: "Count sensitive data", done: "Sensitive data counted", hint: "Counts emails, phones, dates and amounts." },
  search_indexing: { name: "Make searchable", done: "Ready to search", hint: "Without it the document will not appear in search." },
  json_result: { name: "Save a summary", done: "Summary saved", hint: "Stores all findings as one JSON result." },
};

export const STEP_KINDS = Object.keys(STEP_COPY) as StepKind[];

export const POLICY_COPY: Record<FailurePolicy, string> = {
  retry: "Try again later",
  stop: "Stop there",
  skip_optional: "Skip optional steps",
};

const TEXT_INDEPENDENT = new Set<StepKind>(["file_validation", "metadata_extraction", "text_extraction", "json_result"]);

const DEFAULT_RULES: ClassificationRule[] = [
  { label: "contract", required_keywords: ["agreement"], optional_keywords: ["termination", "governing law", "party"], minimum_score: 0.5 },
  { label: "invoice", required_keywords: ["invoice"], optional_keywords: ["amount due", "payment", "total"], minimum_score: 0.7 },
  { label: "report", required_keywords: ["report"], optional_keywords: ["quarter", "summary", "results"], minimum_score: 0.5 },
];

export function createStep(kind: StepKind): PipelineStep {
  if (kind === "classification") return { kind, optional: false, config: { rules: DEFAULT_RULES } };
  if (kind === "keyword_extraction") return { kind, optional: false, config: { keyword_count: 8 } };
  if (kind === "regex_extraction") return { kind, optional: false, config: { pattern: "" } };
  return { kind, optional: false, config: {} };
}

const STANDARD_STEPS: StepKind[] = [
  "file_validation",
  "metadata_extraction",
  "text_extraction",
  "language_detection",
  "date_detection",
  "monetary_detection",
  "email_detection",
  "classification",
  "search_indexing",
];

export function standardPipeline(): PipelineInput {
  return {
    name: "Standard",
    description: "Reads the text, finds dates, amounts and emails, and makes the document searchable.",
    steps: STANDARD_STEPS.map(createStep),
    enabled: true,
    failure_policy: "retry",
    max_retries: 2,
    timeout_seconds: 300,
  };
}

export function findStepProblem(steps: PipelineStep[]): string | null {
  const textAt = steps.findIndex(({ kind }) => kind === "text_extraction");
  const early = steps.find(({ kind }, index) => !TEXT_INDEPENDENT.has(kind) && (textAt === -1 || index < textAt));
  if (early) return `Put “Extract text” before “${STEP_COPY[early.kind].name}”.`;
  if (steps.some(({ kind, config }) => kind === "regex_extraction" && !config.pattern)) {
    return "Enter the pattern to match.";
  }
  if (steps.some(({ kind, config }) => kind === "classification" && !config.rules?.length)) {
    return "Add at least one type to classify by.";
  }
  return null;
}
