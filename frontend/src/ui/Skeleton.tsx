interface SkeletonProps {
  rows?: number;
}

export function Skeleton({ rows = 5 }: SkeletonProps) {
  return (
    <div role="status" aria-label="Loading" className="animate-pulse space-y-4 py-2">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="h-5 rounded bg-line" style={{ width: `${88 - ((index * 17) % 45)}%` }} />
      ))}
    </div>
  );
}
