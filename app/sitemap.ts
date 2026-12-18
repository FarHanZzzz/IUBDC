import type { MetadataRoute } from "next";
import { SITE_URL } from "./seo";

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  return [
    {
      url: SITE_URL,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 1,
      images: [`${SITE_URL}/hall.webp`, `${SITE_URL}/iubdc-logo-plum.png`],
    },
    {
      url: `${SITE_URL}/motions`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.9,
      images: [`${SITE_URL}/topics.webp`],
    },
  ];
}
