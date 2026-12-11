import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  compress: true,
  poweredByHeader: false,
  async redirects() {
    return [
      {
        source: "/sites",
        destination: "https://krznav.com/",
        permanent: true,
      },
      {
        source: "/collections",
        destination: "/archive",
        permanent: true,
      },
      {
        source: "/download",
        destination: "/guide",
        permanent: true,
      },
    ];
  },
  async rewrites() {
    // Umami 脚本会从自身 src 推导上报地址：src 是 /stats/script.js，
    // 它就往 /stats/api/send 上报。两个路径都代理过去，HTML 里就只剩同源地址。
    return [
      {
        source: "/stats/script.js",
        destination: "https://umami.krzacg.com/script.js",
      },
      {
        source: "/stats/api/send",
        destination: "https://umami.krzacg.com/api/send",
      },
    ];
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          {
            key: "X-DNS-Prefetch-Control",
            value: "on",
          },
        ],
      },
      {
        source: "/api/cron/:path*",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      },
      {
        source: "/:asset(og\\.png|review-og\\.png|review-cat\\.svg)",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=86400, stale-while-revalidate=604800",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
