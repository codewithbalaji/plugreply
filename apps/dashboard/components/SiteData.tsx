import { site } from "../lib/site-pages";

const data = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${site}/#organization`,
      name: "BellReply",
      url: `${site}/`,
      logo: `${site}/icon.png`,
    },
    {
      "@type": "WebSite",
      "@id": `${site}/#website`,
      name: "BellReply",
      url: `${site}/`,
      publisher: { "@id": `${site}/#organization` },
    },
  ],
};

/** Tells Google our name and logo. Only fixed text of ours: never put an owner's or a visitor's words in here. */
export const SiteData = () => <script type="application/ld+json">{JSON.stringify(data)}</script>;
