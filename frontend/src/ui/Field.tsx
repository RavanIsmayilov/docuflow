import { useId, type ComponentProps } from "react";

interface FieldProps extends ComponentProps<"input"> {
  label: string;
  hint?: string;
}

export const inputClass =
  "h-11 w-full rounded-lg bg-sheet px-3.5 shadow-[inset_0_0_0_1px_var(--color-line)] outline-none placeholder:text-muted focus:shadow-[inset_0_0_0_2px_var(--color-action)]";

export function Field({ label, hint, className, ...props }: FieldProps) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block font-semibold">
        {label}
      </label>
      <input id={id} aria-describedby={hint ? `${id}-hint` : undefined} className={inputClass} {...props} />
      {hint && (
        <p id={`${id}-hint`} className="mt-1.5 text-sm text-muted">
          {hint}
        </p>
      )}
    </div>
  );
}
