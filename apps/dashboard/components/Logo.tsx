import Image from "next/image";
import logoDark from "../../../design/logo/bellreply-logo-dark-outlined.svg";
import logoLight from "../../../design/logo/bellreply-logo-light-outlined.svg";

export function Logo({ height = 32 }: { height?: number }) {
  const logo = { alt: "BellReply", height, width: Math.round(height * 4.52), unoptimized: true };
  return (
    <>
      <Image {...logo} priority src={logoLight} className="dark:hidden" />
      <Image {...logo} priority src={logoDark} className="hidden dark:block" />
    </>
  );
}
