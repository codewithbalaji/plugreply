import type { Metadata } from "next";
import { SignInCard } from "../../../components/SignInCard";
import { EmailSent } from "./EmailSent";

export const metadata: Metadata = { title: "Check your email · PlugReply" };

export default function CheckEmail() {
  return (
    <SignInCard title="Check your email">
      <EmailSent />
    </SignInCard>
  );
}
