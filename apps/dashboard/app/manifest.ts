import type { MetadataRoute } from "next";

/** The name and picture when somebody puts BellReply on their phone's home screen. It still opens in the browser. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "BellReply",
    short_name: "BellReply",
    display: "browser",
    // --bg and --action in design/system/tokens.css: a manifest can't read CSS. site-pages.test.tsx compares them.
    background_color: "#F5FAF9",
    theme_color: "#0F766E",
    icons: [
      { src: "/icon.png", sizes: "192x192", type: "image/png" },
      { src: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  };
}
