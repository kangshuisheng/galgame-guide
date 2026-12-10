import type { Metadata } from "next";
import Link from "next/link";

import { absoluteUrl } from "@/lib/config";
import { OG_IMAGE } from "@/lib/seo";
import { DIRECTORY_SITES, DOWNLOAD_FAQS, type DirectorySite } from "@/lib/sites-directory";

const PAGE_TITLE = "Galgame 下载入口｜正版平台、资源站与下载前检查清单";
const PAGE_DESC =
  "Galgame 下载入口说明：整理正版平台与常用资源站，说明不同渠道适合的场景，附下载前的版本、语言与平台检查清单。";

export const metadata: Metadata = {
  title: PAGE_TITLE,
  description: PAGE_DESC,
  alternates: { canonical: "/download" },
  openGraph: {
    title: PAGE_TITLE,
    description: PAGE_DESC,
    url: "/download",
    type: "website",
    images: [OG_IMAGE],
  },
};

function ChannelCard({ site }: { site: DirectorySite }) {
  return (
    <article className="miao-paper miao-hub-site-card">
      <div className="miao-hub-site-top">
        <h3>
          <a
            href={site.url}
            target="_blank"
            rel={site.own ? "noopener noreferrer" : "nofollow noopener noreferrer"}
          >
            {site.name} ↗
          </a>
        </h3>
        <span className="miao-hub-domain">{site.domain}</span>
      </div>
      <p>{site.desc}</p>
      <div className="miao-hub-tags">
        {site.tags.map((tag) => (
          <span key={tag}>{tag}</span>
        ))}
      </div>
    </article>
  );
}

export default function DownloadPage() {
  const canonical = absoluteUrl("/download");
  const officialSites = DIRECTORY_SITES.filter((s) => s.slug === "steam" || s.slug === "itch");
  const resourceSites = DIRECTORY_SITES.filter(
    (s) => s.slug === "nekogal" || s.slug === "steamgalgame",
  );

  const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        "@id": `${canonical}#page`,
        url: canonical,
        name: PAGE_TITLE,
        description: PAGE_DESC,
        inLanguage: "zh-CN",
      },
      {
        "@type": "FAQPage",
        "@id": `${canonical}#faq`,
        mainEntity: DOWNLOAD_FAQS.map(([q, a]) => ({
          "@type": "Question",
          name: q,
          acceptedAnswer: { "@type": "Answer", text: a },
        })),
      },
      {
        "@type": "BreadcrumbList",
        "@id": `${canonical}#breadcrumb`,
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "首页", item: absoluteUrl("/") },
          { "@type": "ListItem", position: 2, name: "下载入口指南" },
        ],
      },
    ],
  };

  return (
    <main className="miao-page">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(structuredData).replace(/</g, "\\u003c"),
        }}
      />
      <div className="miao-container miao-narrow">
        <header className="miao-page-head">
          <span className="miao-kicker">
            <span className="miao-kicker-dot" aria-hidden="true" />
            GALGAME DOWNLOAD · 渠道与检查清单
          </span>
          <h1>Galgame 下载入口与渠道指南</h1>
          <p>
            先分清正版平台与资源站，再核对作品版本、语言和运行平台，能少走很多弯路。
            本站只整理资料与入口，不托管任何游戏文件。
          </p>
        </header>

        <section className="miao-hub-section" aria-labelledby="official-channels">
          <div className="miao-hub-head">
            <h2 id="official-channels">正版平台</h2>
            <p>想支持作者、需要稳定更新与云存档，优先看这里。</p>
          </div>
          <div className="miao-hub-site-grid">
            {officialSites.map((site) => (
              <ChannelCard key={site.slug} site={site} />
            ))}
          </div>
        </section>

        <section className="miao-hub-section" aria-labelledby="resource-channels">
          <div className="miao-hub-head">
            <h2 id="resource-channels">资料与资源索引</h2>
            <p>已经确定作品名后再按版本和平台查找；也可以先在站内搜索作品档案。</p>
          </div>
          <div className="miao-hub-site-grid">
            {resourceSites.map((site) => (
              <ChannelCard key={site.slug} site={site} />
            ))}
          </div>
        </section>

        <section className="miao-hub-section">
          <article className="miao-paper miao-legal">
            <h2>下载前检查清单</h2>
            <ul>
              <li>
                <strong>作品名：</strong>中文译名、日文原名和英文名常有出入，先在{" "}
                <Link href="/archive" className="miao-section-link">作品资料库</Link> 确认是同一部作品。
              </li>
              <li>
                <strong>版本：</strong>原版、汉化版、移植版与补丁版本号必须对应，否则补丁和存档可能无法加载。
              </li>
              <li>
                <strong>语言：</strong>区分官方中文、民间汉化补丁与日语原版，避免只看标题被误导。
              </li>
              <li>
                <strong>平台：</strong>Windows、Android、KRKR 或模拟器版本不通用，先确认当前设备支持。
              </li>
              <li>
                <strong>安全：</strong>不要在不清楚来源的页面输入账号、支付信息或运行来历不明的可执行程序。
              </li>
            </ul>
            <p>
              还不确定玩哪一部？先翻{" "}
              <Link href="/collections" className="miao-section-link">Galgame 合集榜 →</Link>{" "}
              或看看 <Link href="/review" className="miao-section-link">快车评测 →</Link>
            </p>
          </article>
        </section>

        <section className="miao-hub-section" aria-labelledby="download-faq">
          <div className="miao-paper miao-hub-faq">
            <h2 id="download-faq">常见问题</h2>
            {DOWNLOAD_FAQS.map(([q, a]) => (
              <details key={q}>
                <summary>{q}</summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
