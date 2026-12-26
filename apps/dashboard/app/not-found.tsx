import type { Metadata } from "next";
import { SignInCard } from "../components/SignInCard";
import { WayHome, WayToHelp, WayToSignIn } from "../components/WaysOut";

export const metadata: Metadata = { title: "Page not found · BellReply" };

export default function NotFound() {
  return (
    <SignInCard title="This page doesn't exist">
      <p>Maybe the address has a typing mistake, or the page has moved.</p>
      <WayHome look={{ size: "lg" }} />
      <WayToSignIn />
      <WayToHelp />
    </SignInCard>
  );
}
