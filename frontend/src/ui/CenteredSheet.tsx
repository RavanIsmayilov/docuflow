import type { ReactNode } from "react";

interface CenteredSheetProps {
  title: string;
  description?: string;
  children: ReactNode;
}

export function CenteredSheet({ title, description, children }: CenteredSheetProps) {
  return (
    <main className="grid min-h-dvh place-items-center overflow-x-clip px-6 py-12">
      <div className="paper-stack w-full max-w-md">
        <div className="rounded-md bg-sheet p-8 shadow-sheet sm:p-11">
          <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
          {description && <p className="mt-2 text-muted">{description}</p>}
          <div className="mt-8">{children}</div>
        </div>
      </div>
    </main>
  );
}
