import { Button } from "@plugreply/ui/button";
import Image from "next/image";
import type { ComponentProps } from "react";

/** "Continue with Google", and the "or" under it. */
export function GoogleButton({
  isOpening,
  ...button
}: { isOpening: boolean } & ComponentProps<"button">) {
  return (
    <>
      <Button variant="secondary" size="lg" {...button}>
        <Image src="/google.svg" alt="" width={20} height={20} unoptimized />
        {isOpening ? "Opening Google…" : "Continue with Google"}
      </Button>
      <p className="text-center text-small text-ink-muted">or</p>
    </>
  );
}
