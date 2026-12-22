import { buttonClass } from "@plugreply/ui/button";
import Link from "next/link";
import { SignInCard } from "../components/SignInCard";

export default function NotFound() {
  return (
    <SignInCard title="Page not found">
      <Link href="/" className={buttonClass({ size: "lg" })}>
        Go to home
      </Link>
    </SignInCard>
  );
}
