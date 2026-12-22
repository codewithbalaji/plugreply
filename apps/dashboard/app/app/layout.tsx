import type { ReactNode } from "react";
import { OwnerGate } from "../../components/Owner";

export default function AppLayout({ children }: { children: ReactNode }) {
  return <OwnerGate>{children}</OwnerGate>;
}
