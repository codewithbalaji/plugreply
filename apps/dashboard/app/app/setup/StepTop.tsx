import { Logo } from "../../../components/Logo";

/** The top of each setup screen. Reading the website still belongs to step 1. */
export function StepTop({ step }: { step: 1 | 2 | 3 }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <Logo />
      <p className="text-small font-semibold text-ink-muted">Step {step} of 3</p>
    </div>
  );
}
