import Image from "next/image";
import logoDark from "../../../design/logo/plugreply-logo-dark-outlined.svg";
import logoLight from "../../../design/logo/plugreply-logo-light-outlined.svg";

const logo = { alt: "PlugReply", width: 230, height: 48, unoptimized: true, priority: true };

export default function Home() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 p-4 text-center">
      <Image {...logo} src={logoLight} className="dark:hidden" />
      <Image {...logo} src={logoDark} className="hidden dark:block" />
      <h1 className="font-heading text-h1">Hello PlugReply</h1>
      <p className="text-body-lg text-ink-muted">Your store's chat helper is on its way.</p>
    </main>
  );
}
