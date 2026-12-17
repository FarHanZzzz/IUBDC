import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./review.css";
import "./iubdc.css";
import "./immersive.css";
import "./community.css";
import "./plum-theme.css";
import PwaRegister from "./PwaRegister";
import AmbientMusic from "./AmbientMusic";
import UiSoundLayer from "./UiSoundLayer";

export const viewport: Viewport = {
  themeColor: "#512851",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  title: "IUBDC · Debate Club",
  description:
    "Live parliamentary debate practice with real motions, voice rounds and adjudication.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black",
    title: "IUBDC",
  },
  icons: {
    icon: [
      { url: "/favicon.svg?v=2", type: "image/svg+xml" },
      { url: "/icons/icon-192.png?v=2", sizes: "192x192", type: "image/png" },
    ],
    apple: [
      {
        url: "/icons/apple-touch-icon-plum.png",
        sizes: "180x180",
        type: "image/png",
      },
    ],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased">
        <PwaRegister />
        <AmbientMusic />
        <UiSoundLayer />
        {children}
      </body>
    </html>
  );
}
