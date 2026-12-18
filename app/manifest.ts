import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "IUB Debate Club (IUBDC)",
    short_name: "IUBDC",
    description:
      "Official Independent University, Bangladesh Debate Club platform for live parliamentary debate, 46,000+ motions, research briefs and club tournaments.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    display_override: ["standalone", "minimal-ui"],
    orientation: "portrait",
    background_color: "#512851",
    theme_color: "#512851",
    categories: ["education", "social"],
    shortcuts: [
      {
        name: "Motion library",
        short_name: "Motions",
        description: "Browse 46,000+ debate motions and research briefs",
        url: "/motions",
        icons: [{ src: "/icons/icon-192.png?v=2", sizes: "192x192", type: "image/png" }],
      },
      {
        name: "Live sessions",
        short_name: "Sessions",
        description: "Join or spectate live parliamentary debate rooms",
        url: "/sessions",
        icons: [{ src: "/icons/icon-192.png?v=2", sizes: "192x192", type: "image/png" }],
      },
    ],
    icons: [
      {
        src: "/icons/icon-192.png?v=2",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png?v=2",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-maskable-512.png?v=2",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
