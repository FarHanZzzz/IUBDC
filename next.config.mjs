/** @type {import('next').NextConfig} */
const nextConfig = {
  compress: true,
  async headers() {
    return [
      {
        source: "/sw.js",
        headers: [
          {
            key: "Cache-Control",
            value: "no-cache, no-store, must-revalidate",
          },
          {
            key: "Service-Worker-Allowed",
            value: "/",
          },
        ],
      },
      {
        source: "/:asset(hall\\.webp|chamber\\.webp|topics\\.webp|speakers\\.webp|mic\\.webp|dm-sans\\.woff2|eb-garamond\\.woff2|mode-ai\\.jpg|mode-live\\.jpg|mode-tournaments\\.jpg)",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
