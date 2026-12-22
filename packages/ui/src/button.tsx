import type { ComponentProps } from "react";

const variants = {
  primary: "border-transparent bg-action text-on-action not-disabled:hover:bg-action-hover",
  secondary: "border-border-strong bg-surface text-action-text not-disabled:hover:bg-brand-tint",
  ghost: "border-transparent text-action-text not-disabled:hover:bg-brand-tint",
};
const sizes = { md: "h-control-md px-5 text-body", lg: "h-control-lg px-6 text-body-lg" };

type Look = { variant?: keyof typeof variants; size?: keyof typeof sizes };

/** The look of a button, for links that should look like one. */
export function buttonClass({ variant = "primary", size = "md" }: Look = {}) {
  return `inline-flex items-center justify-center gap-2 rounded-md border-[1.5px] font-heading font-bold outline-none focus-visible:shadow-focus disabled:cursor-not-allowed disabled:opacity-45 ${variants[variant]} ${sizes[size]}`;
}

export function Button({
  variant,
  size,
  className = "",
  ...props
}: Look & ComponentProps<"button">) {
  return (
    <button type="button" className={`${buttonClass({ variant, size })} ${className}`} {...props} />
  );
}
