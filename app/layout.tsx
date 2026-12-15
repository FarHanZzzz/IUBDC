import type { Metadata } from "next";
import "./globals.css";
import "./review.css";
import "./iubdc.css";
import "./immersive.css";
import "./community.css";

export const metadata: Metadata = {
  title: "IUBDC · Debate Club",
  description:
    "Live parliamentary debate practice with real motions, voice rounds and adjudication.",
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
