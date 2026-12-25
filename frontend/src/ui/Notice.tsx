import type { ReactNode } from "react";
import { Button } from "./Button";

interface NoticeProps {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}

export function Notice({ title, children, action }: NoticeProps) {
  return (
    <div className="max-w-md py-10">
      <h2 className="text-xl font-bold tracking-tight">{title}</h2>
      {children && <p className="mt-1.5 text-muted">{children}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function LoadError({ error, onRetry }: { error: Error; onRetry: () => void }) {
  return (
    <Notice title="This did not load" action={<Button onClick={onRetry}>Try again</Button>}>
      {error.message}
    </Notice>
  );
}

export function InlineError({ error }: { error: Error | null }) {
  if (!error) return null;
  return (
    <p role="alert" className="rounded-lg bg-alarm-wash px-3.5 py-2.5 text-alarm">
      {error.message}
    </p>
  );
}
