import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Menu } from "../../../components/Menu";
import { PlanNotice, PlanProvider } from "../../../components/PlanNotice";
import { UploadProvider } from "../../../components/Upload";

/** Home's. Every other screen has its own, in the layout.tsx next to it: a page in the browser can't have one. */
export const metadata: Metadata = { title: "Home · BellReply" };

/** The dashboard frame: menu and page. Setup has its own, without a menu. The page gets wider while the menu is closed. */
export default function MenuLayout({ children }: { children: ReactNode }) {
  return (
    <div className="group/frame relative flex min-h-dvh flex-col lg:flex-row-reverse">
      <main className="flex w-full max-w-5xl min-w-0 flex-1 flex-col gap-5 px-4 pt-2 pb-5 lg:mr-auto lg:px-8 lg:py-7 lg:group-has-[[data-menu=closed]]/frame:max-w-6xl">
        <PlanProvider>
          <PlanNotice />
          <UploadProvider>{children}</UploadProvider>
        </PlanProvider>
      </main>
      <Menu />
    </div>
  );
}
