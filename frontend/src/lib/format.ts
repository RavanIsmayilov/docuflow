import type { DocumentVersion, Extension } from "@/api/types";

const dateFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" });
const timeFormat = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" });
const numberFormat = new Intl.NumberFormat("en");
const languageNames = new Intl.DisplayNames("en", { type: "language" });

export const UNCLASSIFIED = "Unclassified";

export const FORMAT_NAMES: Record<Extension, string> = {
  pdf: "PDF",
  docx: "Word",
  xlsx: "Excel",
  txt: "Text",
  csv: "CSV",
  json: "JSON",
};

export function formatDate(value: string) {
  return dateFormat.format(new Date(value));
}

export function formatTime(value: string) {
  return timeFormat.format(new Date(value));
}

export function formatDateTime(value: string) {
  return `${formatDate(value)}, ${formatTime(value)}`;
}

export function plural(count: number, singular: string, many = `${singular}s`) {
  return `${numberFormat.format(count)} ${count === 1 ? singular : many}`;
}

export function formatSize(bytes: number) {
  if (bytes < 1024) return plural(bytes, "byte");
  if (bytes < 1024 ** 2) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
}

export function formatDuration(milliseconds: number) {
  if (milliseconds < 100) return `${Math.max(1, Math.round(milliseconds))} ms`;
  if (milliseconds < 60_000) return `${(milliseconds / 1000).toFixed(1)} s`;
  return `${Math.round(milliseconds / 60_000)} min`;
}

export function languageName(code: string) {
  return languageNames.of(code) ?? code;
}

export function documentTitle(filename: string) {
  const stem = filename.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").trim();
  return stem ? stem.charAt(0).toUpperCase() + stem.slice(1) : filename;
}

export function versionSummary(version: DocumentVersion) {
  const format = FORMAT_NAMES[version.extension];
  if (version.number > 1) return `${format}, ${plural(version.number, "version")}`;
  if (version.page_count) return `${format}, ${plural(version.page_count, "page")}`;
  if (version.sheet_count) return `${format}, ${plural(version.sheet_count, "sheet")}`;
  return `${format}, ${formatSize(version.size)}`;
}

export function capitalize(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}
