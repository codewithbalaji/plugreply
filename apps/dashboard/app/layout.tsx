import type { Metadata } from "next";
import { Nunito, Nunito_Sans } from "next/font/google";
import type { ReactNode } from "react";
import appIcon from "../../../design/logo/plugreply-app-icon.svg";
import "../env"; // stops the build when a setting is missing
import "./globals.css";

const nunito = Nunito({
  subsets: ["latin"],
  weight: ["600", "700", "800"],
  variable: "--font-nunito",
});
const nunitoSans = Nunito_Sans({
  subsets: ["latin"],
  weight: ["400", "600", "700"],
  variable: "--font-nunito-sans",
});

export const metadata: Metadata = {
  title: "PlugReply",
  description: "A chat helper for your business website.",
  icons: { icon: appIcon.src },
  // The commit that was built. The deploy checks it to know the new version is live.
  other: { version: process.env.VERSION ?? "local" },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // theme.js sets data-theme before React starts, so React must not complain about it.
    <html
      lang="en-IN"
      className={`${nunito.variable} ${nunitoSans.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script src="/theme.js" />
      </head>
      <body>{children}</body>
    </html>
  );
}
