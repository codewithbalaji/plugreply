import type { Metadata } from "next";
import { SignInCard } from "../../../components/SignInCard";
import { ConfirmSignIn } from "./ConfirmSignIn";

export const metadata: Metadata = { title: "Sign in · BellReply" };

export default function Confirm() {
  return (
    <SignInCard title="Welcome to BellReply">
      <ConfirmSignIn />
    </SignInCard>
  );
}
