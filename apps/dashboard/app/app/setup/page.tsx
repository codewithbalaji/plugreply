import { Logo } from "../../../components/Logo";
import { WebsiteForm } from "./WebsiteForm";

export default function Setup() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col gap-8 px-4 py-6">
      <Logo />
      <WebsiteForm />
    </main>
  );
}
