import type { Metadata } from "next";
import { Nunito, Nunito_Sans } from "next/font/google";
import type { ReactNode } from "react";
import appIcon from "../../../design/logo/bellreply-icon-small.svg";
import { site } from "../lib/site-pages";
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
  metadataBase: new URL(site),
  title: "BellReply",
  description: "A chatbot for your website.",
  // Google can't show an SVG next to a result, so it gets the PNG. Browsers may take the sharper one.
  icons: {
    icon: [
      { url: "/icon.png", type: "image/png", sizes: "192x192" },
      { url: appIcon.src, type: "image/svg+xml", sizes: "any" },
    ],
    apple: "/apple-touch-icon.png", // 180 x 180, without round corners: the iPhone cuts them itself
  },
  // The commit that was built. The deploy checks it to know the new version is live.
  other: { version: process.env.VERSION ?? "local" },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // theme.js sets data-theme before React starts, so React must not complain about it.
    <html
      lang="en-IN"
      className={`${nunito.variable} ${nunitoSans.variable}`}
      data-scroll-behavior="smooth" // Next.js then opens a new page at its top at once, without gliding there
      suppressHydrationWarning
    >
      <head>
        <script src="/theme.js" />
      </head>
      <body>{children}</body>
    </html>
  );
}
