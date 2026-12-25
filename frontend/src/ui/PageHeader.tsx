import type { ReactNode } from "react";

interface PageHeaderProps {
  title: string;
  children?: ReactNode;
}

export function PageHeader({ title, children }: PageHeaderProps) {
  return (
    <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
      <h1 className="text-4xl font-bold tracking-tight">{title}</h1>
      {children}
    </header>
  );
}

export function Sheet({ children }: { children: ReactNode }) {
  return <div className="rounded-md bg-sheet px-5 py-3 shadow-sheet sm:px-9 sm:py-6">{children}</div>;
}
