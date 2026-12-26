import type { Metadata } from "next";
import { SignInCard } from "../../../components/SignInCard";
import { FinishGoogle } from "./FinishGoogle";

export const metadata: Metadata = { title: "Signing in · BellReply" };

export default function Callback() {
  return (
    <SignInCard title="Signing you in">
      <FinishGoogle />
    </SignInCard>
  );
}
