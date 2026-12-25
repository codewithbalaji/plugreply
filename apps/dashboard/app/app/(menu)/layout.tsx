import type { ReactNode } from "react";
import { Logo } from "../../../components/Logo";
import { Menu } from "../../../components/Menu";
import { PlanNotice, PlanProvider } from "../../../components/PlanNotice";
import { UploadProvider } from "../../../components/Upload";

/** The dashboard frame: menu and page. Setup has its own, without a menu. */
export default function MenuLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col lg:flex-row-reverse">
      <main className="flex w-full max-w-5xl flex-1 flex-col gap-5 px-4 py-5 lg:mr-auto lg:px-8 lg:py-7">
        <PlanProvider>
          <PlanNotice />
          <UploadProvider>{children}</UploadProvider>
        </PlanProvider>
      </main>
      <div className="contents lg:flex lg:w-62 lg:flex-col lg:gap-4 lg:border-r lg:border-border lg:bg-surface lg:px-3.5 lg:py-5">
        <div className="hidden px-3 lg:block">
          <Logo height={30} />
        </div>
        <Menu />
      </div>
    </div>
  );
}
