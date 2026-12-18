import type { MetadataRoute } from "next";
import { SITE_URL } from "./seo";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/motions", "/llms.txt"],
        disallow: [
          "/api/",
          "/setup",
          "/room",
          "/history",
          "/tournaments",
          "/profile",
          "/sessions",
          "/debaters",
        ],
      },
      {
        userAgent: ["GPTBot", "ChatGPT-User", "ClaudeBot", "PerplexityBot", "Google-Extended"],
        allow: ["/", "/motions", "/llms.txt"],
        disallow: ["/api/", "/profile", "/room", "/history"],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
