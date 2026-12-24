import type { ReactNode } from "react";
import { KeepList } from "./kept";

export default function ChatsLayout({ children }: { children: ReactNode }) {
  return <KeepList>{children}</KeepList>;
}
