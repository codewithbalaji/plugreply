import Image from "next/image";
import logoDark from "../../../design/logo/plugreply-logo-dark-outlined.svg";
import logoLight from "../../../design/logo/plugreply-logo-light-outlined.svg";

export function Logo({ height = 32 }: { height?: number }) {
  const logo = { alt: "PlugReply", height, width: Math.round(height * 4.8), unoptimized: true };
  return (
    <>
      <Image {...logo} priority src={logoLight} className="dark:hidden" />
      <Image {...logo} priority src={logoDark} className="hidden dark:block" />
    </>
  );
}
