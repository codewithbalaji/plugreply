import type { Metadata } from "next";
import { SignInCard } from "../../../components/SignInCard";
import { ChoosePassword } from "./ChoosePassword";

export const metadata: Metadata = { title: "Choose a password · BellReply" };

export default function Password() {
  return (
    <SignInCard title="Choose a password">
      <ChoosePassword />
    </SignInCard>
  );
}
