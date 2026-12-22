import { buttonClass } from "@plugreply/ui/button";
import Link from "next/link";
import { Logo } from "../components/Logo";

export default function Home() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 p-4 text-center">
      <Logo height={48} />
      <h1 className="font-heading text-h1">Hello PlugReply</h1>
      <p className="text-body-lg text-ink-muted">A chat helper for your website is on its way.</p>
      <Link href="/signin" className={buttonClass({ size: "lg" })}>
        Start free
      </Link>
    </main>
  );
}
