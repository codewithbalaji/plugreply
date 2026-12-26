"use client";

import { Button } from "@plugreply/ui/button";
import { loadAgain } from "../lib/leave";
import { SignInCard } from "./SignInCard";
import { WayHome, WayToHelp } from "./WaysOut";

/**
 * In place of a screen that broke. "Try again" loads the whole page: after a deploy a page that was open for long asks
 * for files that are gone, and only that brings the new ones.
 */
export function NotLoaded() {
  return (
    <SignInCard title="This page didn't load">
      <p role="alert">It's our mistake, not yours.</p>
      <Button size="lg" onClick={loadAgain}>
        Try again
      </Button>
      <WayHome look={{ variant: "secondary" }} />
      <WayToHelp />
    </SignInCard>
  );
}
