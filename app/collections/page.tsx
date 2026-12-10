import type { Metadata } from "next";
import Link from "next/link";

import { COLLECTION_FAQS, getCollections } from "@/lib/collections";
import { absoluteUrl } from "@/lib/config";
import { OG_IMAGE } from "@/lib/seo";

export const revalidate = 3600;

const PAGE_TITLE = "Galgame 合集推荐｜年度游戏、高分佳作与汉化精选";
const PAGE_DESC =
  "Galgame 合集推荐：按题材、汉化与运行平台整理的 14 张精选榜单，先选方向再查看完整作品清单。";

export const metadata: Metadata = {
  title: PAGE_TITLE,
  description: PAGE_DESC,
  alternates: { canonical: "/collections" },
  openGraph: {
    title: PAGE_TITLE,
    description: PAGE_DESC,
    url: "/collections",
    type: "website",
    images: [OG_IMAGE],
  },
};

export default async function CollectionsPage() {
  const { items, totalWorks } = await getCollections();
  const canonical = absoluteUrl("/collections");

  const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "CollectionPage",
        "@id": `${canonical}#collection`,
        name: PAGE_TITLE,
        url: canonical,
        description: PAGE_DESC,
        inLanguage: "zh-CN",
      },
      {
        "@type": "FAQPage",
        "@id": `${canonical}#faq`,
        mainEntity: COLLECTION_FAQS.map(([q, a]) => ({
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
          { "@type": "ListItem", position: 2, name: "精选合集" },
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
            GALGAME COLLECTION · 精选合集
          </span>
          <h1>Galgame 合集推荐</h1>
          <p>
            不把几百部作品堆成一张长表，而是按题材、平台与汉化拆成 {items.length} 张可翻阅的榜单，
            共覆盖 {totalWorks} 部作品。先选一个方向，再点开看完整清单。
          </p>
          <div className="miao-hub-stats">
            <span><strong>{items.length}</strong> 张榜单</span>
            <span><strong>{totalWorks}</strong> 部作品</span>
            <span><strong>定期</strong> 复核更新</span>
          </div>
        </header>

        <section className="miao-hub-section" aria-labelledby="collections-shelf">
          <div className="miao-hub-head">
            <h2 id="collections-shelf">按需求翻一张榜单</h2>
            <p>
              每张卡片对应一份独立清单；想先查单部作品详情，也可以直接逛{" "}
              <Link href="/archive" className="miao-section-link">作品资料库 →</Link>
            </p>
          </div>

          <ul className="miao-hub-col-grid">
            {items.map((card) => (
              <li key={card.slug} className={`miao-paper miao-hub-col-card tone-${card.tone}`}>
                <a
                  href={`/go?collection=${encodeURIComponent(card.slug)}`}
                  target="_blank"
                  rel="nofollow noopener"
                >
                  <div className="miao-hub-col-top">
                    <span className="miao-hub-col-index">{card.index}</span>
                    <span className="miao-hub-col-kind">{card.tags[0] ?? "精选"}</span>
                    <span className="miao-hub-col-open" aria-hidden="true">↗</span>
                  </div>
                  <h3>{card.title}</h3>
                  <p className="miao-hub-col-line">{card.line}</p>
                  <p className="miao-hub-col-fit">{card.fit}</p>
                  <div className="miao-hub-tags">
                    {card.tags.map((tag) => (
                      <span key={tag}>{tag}</span>
                    ))}
                  </div>
                  <div className="miao-hub-col-meta">
                    <span>{card.count} 部</span>
                    <span>更新 {card.updatedAt}</span>
                    <span className="miao-hub-arrow">打开榜单 →</span>
                  </div>
                </a>
              </li>
            ))}
          </ul>
        </section>

        <section className="miao-hub-section">
          <article className="miao-paper miao-legal">
            <h2>三步挑到今晚想玩的那一部</h2>
            <ol>
              <li>
                <strong>先选题材：</strong>恋爱养成、剧情向、RPG、SLG——先定一个你今晚想进入的世界。
              </li>
              <li>
                <strong>再看平台：</strong>PC、Windows、安卓，卡片上已标清楚，先确认手头设备能直接运行。
              </li>
              <li>
                <strong>最后看语言：</strong>想轻松读就优先看汉化榜单；第一次接触可以先读{" "}
                <Link href="/guide" className="miao-section-link">新手指南 →</Link>
              </li>
            </ol>
          </article>
        </section>

        <section className="miao-hub-section" aria-labelledby="collections-faq">
          <div className="miao-paper miao-hub-faq">
            <h2 id="collections-faq">常见问题</h2>
            {COLLECTION_FAQS.map(([q, a]) => (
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
