export type StepMarkState = "done" | "failed" | "running" | "waiting";

const FILLS: Record<StepMarkState, string> = {
  done: "fill-done",
  failed: "fill-alarm",
  running: "animate-pulse fill-action",
  waiting: "fill-none stroke-muted",
};

const GLYPHS: Partial<Record<StepMarkState, string>> = {
  done: "M5 9.3l2.7 2.7L13 6.6",
  failed: "M6.2 6.2l5.6 5.6M11.8 6.2l-5.6 5.6",
};

const LABELS: Record<StepMarkState, string> = {
  done: "Done",
  failed: "Failed",
  running: "Running",
  waiting: "Not started",
};

export function StepMark({ state }: { state: StepMarkState }) {
  const glyph = GLYPHS[state];
  return (
    <svg role="img" aria-label={LABELS[state]} viewBox="0 0 18 18" className="size-4.5">
      <circle cx="9" cy="9" r="8.25" className={FILLS[state]} />
      {glyph && <path d={glyph} fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" />}
    </svg>
  );
}
