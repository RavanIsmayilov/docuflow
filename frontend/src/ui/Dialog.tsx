import { X } from "lucide-react";
import { Dialog as Primitive } from "radix-ui";
import type { ReactNode } from "react";

interface DialogProps {
  title: string;
  description?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
}

export function Dialog({ title, description, open, onOpenChange, children }: DialogProps) {
  return (
    <Primitive.Root open={open} onOpenChange={onOpenChange}>
      <Primitive.Portal>
        <Primitive.Overlay className="fixed inset-0 z-40 grid animate-fade place-items-center overflow-y-auto bg-ink/40 p-4">
          <Primitive.Content
            {...(description ? {} : { "aria-describedby": undefined })}
            className="relative w-full max-w-xl animate-rise rounded-xl bg-sheet p-6 shadow-float outline-none sm:p-8"
          >
            <Primitive.Title className="pr-10 text-2xl font-bold tracking-tight">{title}</Primitive.Title>
            {description && <Primitive.Description className="mt-1 text-muted">{description}</Primitive.Description>}
            <div className="mt-6">{children}</div>
            <Primitive.Close
              aria-label="Close"
              className="absolute top-6 right-6 grid size-9 place-items-center rounded-full text-muted hover:bg-paper hover:text-ink"
            >
              <X aria-hidden className="size-5" />
            </Primitive.Close>
          </Primitive.Content>
        </Primitive.Overlay>
      </Primitive.Portal>
    </Primitive.Root>
  );
}
