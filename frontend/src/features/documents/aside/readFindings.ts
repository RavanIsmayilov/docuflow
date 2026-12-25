import type { StepResult } from "@/api/types";
import { capitalize, formatDate, languageName, UNCLASSIFIED } from "@/lib/format";

export interface Finding {
  label: string;
  values: string[];
}

interface Matches {
  matches: string[];
}

interface Keywords {
  keywords: { word: string; count: number }[];
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

const MATCH_LABELS = {
  monetary_detection: ["Amount", "Amounts"],
  date_detection: ["Date", "Dates"],
  email_detection: ["Email", "Emails"],
  phone_detection: ["Phone", "Phones"],
  regex_extraction: ["Pattern match", "Pattern matches"],
} as const;

function readDate(value: string) {
  return ISO_DATE.test(value) && !Number.isNaN(Date.parse(value)) ? formatDate(value) : value;
}

function readStep({ type, data }: StepResult): Finding | null {
  switch (type) {
    case "classification":
      return { label: "Type", values: data.selected_class === UNCLASSIFIED ? [] : [capitalize(String(data.selected_class))] };
    case "language_detection":
      return data.language ? { label: "Language", values: [languageName(String(data.language))] } : null;
    case "keyword_extraction":
      return { label: "Keywords", values: (data as unknown as Keywords).keywords.map(({ word }) => word) };
    case "monetary_detection":
    case "date_detection":
    case "email_detection":
    case "phone_detection":
    case "regex_extraction": {
      const values = [...new Set((data as unknown as Matches).matches)];
      const [one, many] = MATCH_LABELS[type];
      return { label: values.length === 1 ? one : many, values: type === "date_detection" ? values.map(readDate) : values };
    }
    default:
      return null;
  }
}

const ORDER = ["classification", "monetary_detection", "date_detection", "email_detection"];

function rank({ type }: StepResult) {
  const index = ORDER.indexOf(type);
  return index === -1 ? ORDER.length : index;
}

export function latestResults(results: StepResult[]) {
  const latest = new Map<number, StepResult>();
  for (const result of results) latest.set(result.step, result);
  return [...latest.values()];
}

export function readFindings(results: StepResult[]) {
  return latestResults(results)
    .filter(({ success }) => success)
    .sort((left, right) => rank(left) - rank(right))
    .map(readStep)
    .filter((finding) => finding !== null)
    .filter(({ values }) => values.length > 0);
}
