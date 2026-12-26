import { buttonClass } from "@plugreply/ui/button";
import Link from "next/link";
import { AskForInvitation, byInvitation } from "../components/ByInvitation";
import { LegalLinks } from "../components/LegalLinks";
import { Logo } from "../components/Logo";

export default function Home() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 p-4 text-center">
      <Logo height={48} />
      <h1 className="font-heading text-h1">A chatbot for your website</h1>
      <p className="max-w-prose text-body-lg text-ink-muted">
        It will answer your visitors' questions, day and night.{" "}
        {byInvitation
          ? "By invitation for now."
          : "We're still building it. Create your free account now."}
      </p>
      <Link href={byInvitation ? "/signin" : "/signup"} className={buttonClass({ size: "lg" })}>
        {byInvitation ? "Sign in" : "Start free"}
      </Link>
      {byInvitation && <AskForInvitation />}
      <LegalLinks />
    </main>
  );
}
