import clsx from "clsx";
import type { VersionStatus } from "@/api/types";
import { STATUS_COPY, TONE_TEXT } from "@/lib/status";

export function StatusText({ status, className }: { status: VersionStatus; className?: string }) {
  const { label, tone } = STATUS_COPY[status];
  return <span className={clsx("font-medium", TONE_TEXT[tone], className)}>{label}</span>;
}
