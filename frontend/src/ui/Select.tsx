import clsx from "clsx";
import { Check, ChevronDown } from "lucide-react";
import { Select as Primitive } from "radix-ui";

export interface Option<T extends string> {
  value: T;
  label: string;
}

interface SelectProps<T extends string> {
  label: string;
  value: T;
  options: Option<T>[];
  onChange: (value: T) => void;
  className?: string;
}

const EMPTY = "__all__";

export function Select<T extends string>({ label, value, options, onChange, className }: SelectProps<T>) {
  return (
    <Primitive.Root value={value || EMPTY} onValueChange={(next) => onChange((next === EMPTY ? "" : next) as T)}>
      <Primitive.Trigger
        aria-label={label}
        className={clsx(
          "inline-flex h-10 items-center justify-between gap-2 rounded-full bg-sheet pr-3 pl-4 font-medium shadow-card transition-colors hover:bg-action-wash",
          className,
        )}
      >
        <span className="truncate">
          <Primitive.Value />
        </span>
        <ChevronDown aria-hidden className="size-4 shrink-0 text-muted" />
      </Primitive.Trigger>
      <Primitive.Portal>
        <Primitive.Content
          position="popper"
          sideOffset={6}
          className="z-50 max-h-80 min-w-(--radix-select-trigger-width) animate-rise overflow-hidden rounded-xl bg-sheet p-1.5 shadow-float"
        >
          <Primitive.Viewport>
            {options.map((option) => (
              <Primitive.Item
                key={option.value}
                value={option.value || EMPTY}
                className="flex items-center justify-between gap-6 rounded-lg px-3 py-2 outline-none select-none data-highlighted:bg-action-wash data-[state=checked]:font-semibold"
              >
                <Primitive.ItemText>{option.label}</Primitive.ItemText>
                <Primitive.ItemIndicator>
                  <Check aria-hidden className="size-4 text-action" />
                </Primitive.ItemIndicator>
              </Primitive.Item>
            ))}
          </Primitive.Viewport>
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  );
}
