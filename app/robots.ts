import type { MetadataRoute } from "next";

import { absoluteUrl } from "@/lib/config";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        // 不再 Disallow /archive?，让爬虫能看到筛选/分页页上的 noindex, follow 指令，
        // 避免大量旧 URL 长期卡在 "Indexed, though blocked by robots.txt"。
        disallow: ["/api/", "/go", "/hp/"],
      },
      {
        userAgent: [
          "GPTBot",
          "ClaudeBot",
          "CCBot",
          "Google-Extended",
          "Applebot-Extended",
          "Amazonbot",
          "Bytespider",
          "meta-externalagent",
          "meta-webindexer",
          "SemrushBot",
          "AhrefsBot",
          "MJ12bot",
          "DotBot",
          "PetalBot",
        ],
        disallow: "/",
      },
    ],
    sitemap: absoluteUrl("/sitemap.xml"),
    host: absoluteUrl("/"),
  };
}
