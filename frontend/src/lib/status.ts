import type { VersionStatus } from "@/api/types";

type Tone = "quiet" | "active" | "done" | "alarm";

export const STATUS_COPY: Record<VersionStatus, { label: string; tone: Tone }> = {
  uploaded: { label: "Not processed", tone: "quiet" },
  pending: { label: "Waiting", tone: "active" },
  leased: { label: "Starting", tone: "active" },
  processing: { label: "Processing", tone: "active" },
  completed: { label: "Done", tone: "done" },
  failed: { label: "Failed", tone: "alarm" },
  cancelled: { label: "Cancelled", tone: "quiet" },
  "dead-lettered": { label: "Failed for good", tone: "alarm" },
};

export const TONE_TEXT: Record<Tone, string> = {
  quiet: "text-muted",
  active: "text-action",
  done: "text-done",
  alarm: "text-alarm",
};
