"use client";

import { buttonClass } from "@plugreply/ui/button";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { LearningCard, SeePages, useLearning } from "../../../../components/Learning";
import { LookScreen } from "../../(menu)/bot/look/LookScreen";
import { StepTop } from "../StepTop";

const next = "/app/setup/install";

/**
 * When the box changes its height above what the owner sees, the page moves along, so nothing jumps under their
 * finger. Most browsers do that by themselves. Safari doesn't.
 */
function useSteady() {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!box.current || CSS.supports("overflow-anchor", "auto")) return;
    let height = box.current.offsetHeight;
    const watch = new ResizeObserver(([entry]) => {
      const { top, height: now } = (entry as ResizeObserverEntry).target.getBoundingClientRect();
      if (top + height < 0) scrollBy(0, now - height);
      height = now;
    });
    watch.observe(box.current);
    return () => watch.disconnect();
  }, []);
  return box;
}

/** The shorter form of Your bot, Look. The website can still be read while it is open. */
export default function SetupLook() {
  const learning = useLearning();
  const top = useSteady();
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col gap-5 px-4 py-6 lg:max-w-5xl">
      <StepTop step={2} />
      <h1 className="font-heading text-h1">Make it yours</h1>
      <div ref={top}>
        {/* Without internet the form says so, and this comes back by itself. */}
        {!learning.failed && <LearningCard learning={learning} action={<SeePages />} quiet />}
      </div>
      <p className="text-ink-muted">Is the name right? And tell visitors how to reach you.</p>
      <LookScreen next={next} learning={learning} />
      <Link href={next} className={buttonClass({ variant: "ghost", size: "lg" })}>
        Later
      </Link>
      <p className="text-center text-small text-ink-muted">
        You can change this later in Your bot. There you can also choose a design, a logo and the
        first words.
      </p>
    </main>
  );
}
