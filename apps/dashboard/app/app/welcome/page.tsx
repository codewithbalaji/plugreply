"use client";

import { useOwner } from "../../../components/Owner";
import { Screen } from "../../../components/Screen";
import { WelcomeForm } from "../../../components/WelcomeForm";

/** Once for every owner, before everything else. OwnerGate leads here, and on from here. */
export default function Welcome() {
  const { bot } = useOwner();
  return (
    <Screen title={`Welcome! ${bot ? "Two" : "Three"} quick questions`}>
      <WelcomeForm />
    </Screen>
  );
}
