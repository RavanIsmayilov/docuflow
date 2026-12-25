import clsx from "clsx";
import type { ComponentProps } from "react";

type Variant = "primary" | "plain" | "link" | "danger";

interface ButtonProps extends ComponentProps<"button"> {
  variant?: Variant;
  busy?: boolean;
}

const VARIANTS: Record<Variant, string> = {
  primary: "h-10 rounded-full bg-action px-5 text-white hover:bg-action-deep",
  plain: "h-10 rounded-full bg-sheet px-5 shadow-card hover:bg-action-wash",
  link: "rounded-sm text-action underline-offset-4 hover:underline",
  danger: "rounded-sm text-alarm underline-offset-4 hover:underline",
};

export function buttonClass(variant: Variant = "plain", className?: string) {
  return clsx(
    "inline-flex shrink-0 items-center justify-center gap-2 font-semibold whitespace-nowrap transition-colors disabled:opacity-50",
    VARIANTS[variant],
    className,
  );
}

export function Button({ variant, busy = false, className, disabled, type = "button", ...props }: ButtonProps) {
  return (
    <button
      type={type}
      aria-busy={busy}
      disabled={disabled || busy}
      className={buttonClass(variant, className)}
      {...props}
    />
  );
}
