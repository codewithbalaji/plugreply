import type { Metadata } from "next";
import { SignInCard } from "../../../components/SignInCard";
import { ConfirmSignIn } from "./ConfirmSignIn";

export const metadata: Metadata = { title: "Sign in · PlugReply" };

export default function Confirm() {
  return (
    <SignInCard title="Welcome to PlugReply">
      <ConfirmSignIn />
    </SignInCard>
  );
}
