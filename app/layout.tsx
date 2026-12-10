import type { Metadata } from "next";
import Script from "next/script";

import "@/app/globals.css";
import { Navbar } from "@/components/navbar";
import { SiteFooter } from "@/components/site-footer";
import { analytics, reviewBrand, siteConfig } from "@/lib/config";
import { OG_IMAGE } from "@/lib/seo";

export const metadata: Metadata = {
  metadataBase: new URL(siteConfig.siteUrl),
  applicationName: siteConfig.name,
  title: {
    default: siteConfig.name,
    template: `%s | ${siteConfig.name}`,
  },
  description: siteConfig.description,
  keywords: [
    "绅士快车",
    "SSKChe",
    "Galgame Guide",
    "Galgame 索引",
    reviewBrand.name,
    "快车评测",
    "Galgame 评测",
    "Galgame 评分",
    "视觉小说目录",
    "作品标签",
    "游戏版本情报",
    "视觉小说",
  ],
  icons: {
    icon: [{ url: "/review-cat.svg", type: "image/svg+xml" }],
  },
  // canonical 不在这里写：layout 的值会被所有没覆盖的子页继承，
  // 2026-11-05 审计实测 /about /contact /privacy /terms 四页因此全部指向首页，
  // 等于让搜索引擎把它们当成首页副本。canonical 一律由各页自己声明。
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
  openGraph: {
    title: siteConfig.name,
    description: siteConfig.description,
    siteName: siteConfig.name,
    type: "website",
    locale: "zh_CN",
    url: "/",
    images: [OG_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
    title: siteConfig.name,
    description: siteConfig.description,
    images: [OG_IMAGE],
  },
  verification: {
    yandex: "2fede307c14f4829",
    other: {
      "msvalidate.01": "78516164C70B811236A3C3A8822B0A61",
    },
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body className="site-body flex min-h-screen flex-col">
        <Navbar />
        {children}
        <SiteFooter />
        {/* 蜜罐陷阱：必须用原生 <a> 且不走 Next <Link> 预取 */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a
          href="/hp/archive-index"
          rel="nofollow"
          tabIndex={-1}
          aria-hidden="true"
          className="sr-only"
        >
          archive index
        </a>
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a
          href="/hp/catalog-feed"
          rel="nofollow"
          tabIndex={-1}
          aria-hidden="true"
          className="sr-only"
        >
          catalog feed
        </a>
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a
          href="/hp/review-dump"
          rel="nofollow"
          tabIndex={-1}
          aria-hidden="true"
          className="sr-only"
        >
          review dump
        </a>
        {/* 用 afterInteractive 而不是 lazyOnload：这个站的价值就是回答
            「Bing 来的流量到底有没有点下载」，脚本在 lazyOnload 下会等到
            所有资源加载完才跑，用户看完就走的话根本不上报 —— 2026-10-31
            实测 Bing 后台约 540 点击/天，Umami 只记到 44 访客，差了一个数量级。
            页面已经走 CDN + ISR，多一个 defer 脚本对 LCP 没有影响。 */}
        <Script
          strategy="afterInteractive"
          src={analytics.scriptSrc}
          data-website-id={analytics.websiteId}
        />
      </body>
    </html>
  );
}
