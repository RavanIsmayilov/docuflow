export function DemoNote() {
  if (!import.meta.env.VITE_DEMO) return null;
  return (
    <p className="mt-8 border-t border-line pt-4 text-sm text-muted">
      Sample documents, processed in your browser. Your changes disappear when you reload.
    </p>
  );
}
