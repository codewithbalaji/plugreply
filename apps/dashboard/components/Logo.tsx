import Image from "next/image";
import logoDark from "../../../design/logo/bellreply-logo-dark-outlined.svg";
import logoLight from "../../../design/logo/bellreply-logo-light-outlined.svg";

/** `className` can give it another height at another width of the screen: then also `w-auto`, which keeps its shape. */
export function Logo({ height = 32, className = "" }: { height?: number; className?: string }) {
  const logo = { alt: "BellReply", height, width: Math.round(height * 4.52), unoptimized: true };
  return (
    <>
      <Image {...logo} priority src={logoLight} className={`${className} dark:hidden`} />
      <Image {...logo} priority src={logoDark} className={`${className} hidden dark:block`} />
    </>
  );
}
