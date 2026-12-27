import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./review.css";
import "./iubdc.css";
import "./immersive.css";
import "./community.css";
import "./plum-theme.css";
import "./cinematic-home.css";
import "./seo.css";
import "./onboarding.css";
import { SITE_URL, SITE_NAME, SITE_TITLE, SITE_DESCRIPTION, SITE_KEYWORDS, OG_IMAGE, jsonLd } from "./seo";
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
  metadataBase: new URL(SITE_URL),
  title: {
    default: SITE_TITLE,
    template: "%s | IUB Debate Club (IUBDC)",
  },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  keywords: SITE_KEYWORDS,
  authors: [{ name: "Independent University, Bangladesh Debate Club", url: SITE_URL }],
  creator: "IUB Debate Club",
  publisher: "Independent University, Bangladesh Debate Club",
  category: "education",
  alternates: { canonical: "/" },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1, "max-video-preview": -1 },
  },
  openGraph: {
    type: "website",
    locale: "en_BD",
    url: SITE_URL,
    siteName: SITE_NAME,
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: [OG_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: [OG_IMAGE.url],
  },
  verification: { google: "1W_33kkF6yVlz_WPIvi1Z5yGDJgQPaGOo9LBToW9TB0" },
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
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        <PwaRegister />
        <AmbientMusic />
        <UiSoundLayer />
        {children}
      </body>
    </html>
  );
}
