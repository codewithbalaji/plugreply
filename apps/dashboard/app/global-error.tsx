"use client";

import { useLayoutEffect } from "react";
import { NotLoaded } from "../components/NotLoaded";
import "./globals.css";

/** When even the layout around all pages breaks. It takes the layout's place, so it brings its own page. */
export default function GlobalError() {
  // React takes away what theme.js has set, and doesn't run a script that it adds itself.
  useLayoutEffect(() => {
    const { matches } = matchMedia("(prefers-color-scheme: dark)");
    document.documentElement.dataset.theme = matches ? "dark" : "light";
  }, []);
  return (
    <html lang="en-IN" suppressHydrationWarning>
      <head>
        <title>BellReply</title>
        <script src="/theme.js" />
      </head>
      <body>
        <NotLoaded />
      </body>
    </html>
  );
}
