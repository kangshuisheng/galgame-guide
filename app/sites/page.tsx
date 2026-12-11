import type { Metadata } from "next";
import Link from "next/link";

import { CopyAddressBox } from "@/components/copy-address-box";
import { absoluteUrl } from "@/lib/config";
import { OG_IMAGE } from "@/lib/seo";
import {
  DIRECTORY_SITES,
  SITE_GROUPS,
  SITES_FAQS,
  type DirectorySite,
} from "@/lib/sites-directory";

const PAGE_TITLE = "Galgame 入口导航｜游戏网站大全、资料站与工具索引";
const PAGE_DESC =
  "Galgame 游戏网站大全与入口导航：按本站生态、资料百科、资源下载和正版平台分类整理常用站点，附说明与可用入口。";

export const metadata: Metadata = {
  title: PAGE_TITLE,
  description: PAGE_DESC,
  alternates: { canonical: "/sites" },
  openGraph: {
    title: PAGE_TITLE,
    description: PAGE_DESC,
    url: "/sites",
    type: "website",
    images: [OG_IMAGE],
  },
};

function SiteCard({ site }: { site: DirectorySite }) {
  return (
    <article className="miao-paper miao-hub-site-card">
      <div className="miao-hub-site-top">
        <h3>
          {site.internal ? (
            <Link href={site.url}>{site.name}</Link>
          ) : (
            <a
              href={site.url}
              target="_blank"
              rel={site.own ? "noopener noreferrer" : "nofollow noopener noreferrer"}
            >
              {site.name} ↗
            </a>
          )}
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

export default function SitesPage() {
  const canonical = absoluteUrl("/sites");

  const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "CollectionPage",
        "@id": `${canonical}#page`,
        url: canonical,
        name: PAGE_TITLE,
        description: PAGE_DESC,
        inLanguage: "zh-CN",
      },
      {
        "@type": "FAQPage",
        "@id": `${canonical}#faq`,
        mainEntity: SITES_FAQS.map(([q, a]) => ({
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
          { "@type": "ListItem", position: 2, name: "入口导航" },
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
      <div className="miao-container">
        <header className="miao-page-head">
          <span className="miao-kicker">
            <span className="miao-kicker-dot" aria-hidden="true" />
            GALGAME DIRECTORY · 入口导航
          </span>
          <h1>Galgame 入口导航与网站大全</h1>
          <p>
            按本站生态、资料百科、资源下载与正版平台分类整理常用 Galgame 站点。
            每个入口只写一句真实用途，方便按需直达。
          </p>
          <div className="miao-hub-quick-actions">
            <Link href="/collections" className="miao-section-link">逛精选合集榜 →</Link>
            <Link href="/download" className="miao-section-link">看下载渠道说明 →</Link>
            <Link href="/guide" className="miao-section-link">第一次玩？看新手指南 →</Link>
          </div>
        </header>

        <section className="miao-paper miao-hub-entry-box" aria-labelledby="official-entry-box">
          <div>
            <span className="miao-hub-eyebrow">本站永久入口与书签保存</span>
            <h2 id="official-entry-box">收藏本站地址，随时检索资料与评测</h2>
            <p>
              下面地址可复制到浏览器直接打开并加入收藏夹；如果想继续查找更多二次元与 AI 实用工具，也可前往{" "}
              <a href="https://krznav.com/" target="_blank" rel="noopener noreferrer" className="miao-section-link">
                krznav.com ↗
              </a>{" "}
              浏览分类导航。
            </p>
          </div>
          <CopyAddressBox address="sskche.com" />
        </section>

        {SITE_GROUPS.map((group) => {
          const sites = DIRECTORY_SITES.filter((s) => s.group === group.id);
          return (
            <section
              key={group.id}
              id={group.id}
              className="miao-hub-section"
              aria-labelledby={`group-${group.id}`}
            >
              <div className="miao-hub-head">
                <h2 id={`group-${group.id}`}>{group.title}</h2>
                <p>{group.intro}</p>
              </div>
              <div className="miao-hub-site-grid">
                {sites.map((site) => (
                  <SiteCard key={site.slug} site={site} />
                ))}
              </div>
            </section>
          );
        })}

        <section className="miao-hub-section" aria-labelledby="sites-faq">
          <div className="miao-paper miao-hub-faq">
            <h2 id="sites-faq">常见问题</h2>
            {SITES_FAQS.map(([q, a]) => (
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
