import type { Metadata } from "next";
import Link from "next/link";

import { absoluteUrl } from "@/lib/config";
import { getAllGuideArticles } from "@/lib/guide/articles";
import { OG_IMAGE } from "@/lib/seo";

export const revalidate = 3600;

const GUIDE_FAQS: Array<[string, string]> = [
  [
    "Galgame 是什么？",
    "Galgame 是以美少女角色和恋爱故事为核心的日本游戏类型，常见形式是视觉小说：以阅读剧情、选择分支为主，操作要求较低。",
  ],
  [
    "第一次玩 Galgame 怎么选？",
    "先从篇幅短、评价稳定、题材感兴趣的作品开始。喜欢推理就找悬疑，喜欢日常就找校园或恋爱；把第一部门槛放低，比追排行榜更容易玩下去。",
  ],
  [
    "Galgame 一定要在电脑上玩吗？",
    "不一定。PC 是最常见的平台，部分作品也有手机版或主机版；了解或入手前先看页面标注的平台和系统要求。",
  ],
  [
    "去哪里查作品资料和口碑？",
    "可以先在本站资料库按名称和标签搜索，再到快车评测查看五维评分、亮点与适合人群分析。",
  ],
];

const PAGE_TITLE = "Galgame 新手指南｜从选作品到开始玩";
const PAGE_DESC =
  "Galgame 新手指南：讲清楚 Galgame 是什么、常见类型有哪些、第一部怎么选、去哪里查资料，以及运行前要确认的平台与版本问题。";

export const metadata: Metadata = {
  title: PAGE_TITLE,
  description: PAGE_DESC,
  alternates: { canonical: "/guide" },
  openGraph: {
    title: PAGE_TITLE,
    description: PAGE_DESC,
    url: "/guide",
    type: "article",
    images: [OG_IMAGE],
  },
};

export default async function GuidePage() {
  const canonical = absoluteUrl("/guide");
  const guideArticles = await getAllGuideArticles();

  const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Article",
        "@id": `${canonical}#article`,
        url: canonical,
        headline: PAGE_TITLE,
        description: PAGE_DESC,
        inLanguage: "zh-CN",
      },
      {
        "@type": "FAQPage",
        "@id": `${canonical}#faq`,
        mainEntity: GUIDE_FAQS.map(([q, a]) => ({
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
          { "@type": "ListItem", position: 2, name: "新手指南" },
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
            GALGAME GUIDE · 新手指南
          </span>
          <h1>Galgame 新手指南</h1>
          <p>
            第一次接触 Galgame，不需要先背一堆术语。先搞清楚它是什么、有哪些常见类型、
            第一部怎么选，再去挑作品和查资料。
          </p>
        </header>

        <article className="miao-paper miao-legal">
          <h2>Galgame 是什么？</h2>
          <p>
            Galgame 通常指以美少女角色和恋爱故事为核心的日本游戏类型，很多作品采用视觉小说的形式：
            以阅读剧情、选择分支为主，操作门槛较低。它的重点通常在故事、角色塑造、配音和音乐，而不是复杂的动作操作。
          </p>

          <h2>常见类型</h2>
          <ul>
            <li><strong>视觉小说（AVG / VN）：</strong>以阅读剧情为主，选择分支影响结局，适合喜欢故事的人。</li>
            <li><strong>恋爱养成：</strong>在剧情推进中培养角色好感与关系，适合喜欢日常与角色互动的人。</li>
            <li><strong>剧情冒险：</strong>带解谜、推理或悬疑元素，适合想边读边推线索的人。</li>
            <li><strong>模拟 / 经营（SLG）：</strong>在剧情之外结合经营或策略系统，适合喜欢慢节奏玩法的人。</li>
          </ul>

          <h2>第一部怎么选？</h2>
          <p>
            先从篇幅适中、评价稳定、题材合你胃口的作品开始。喜欢悬疑就找推理向，喜欢轻松日常就找校园或恋爱题材，
            不必一上来就挑几十小时、设定最庞大的作品。第一部的目标是「玩得下去」，而不是「一步到位刷完所有名作」。
          </p>

          <h2>去哪里挑作品和查资料？</h2>
          <p>
            不知道先玩什么时，可以先翻{" "}
            <Link href="/review" className="miao-section-link">快车评测</Link> 了解五维评分与优缺点；确定作品名后，
            在 <Link href="/archive" className="miao-section-link">作品资料库</Link> 核对简介、题材标签、
            语言和运行平台，按设备环境做好运行准备。
          </p>

          <h2>运行前的准备</h2>
          <p>
            PC 作品大多运行在 Windows 环境；部分作品也提供 Android、KRKR 或主机版本。
            开始前先确认压缩包是否完整、系统区域和平台要求是否匹配，遇到乱码或兼容问题先查对应作品的资料说明。
          </p>
        </article>

        {guideArticles.length > 0 && (
          <section className="miao-hub-section" aria-labelledby="guide-topics">
            <div className="miao-paper miao-legal">
              <h2 id="guide-topics">专题教程与排障指南</h2>
              <ul>
                {guideArticles.map((article) => (
                  <li key={article.slug}>
                    <Link
                      href={`/guide/${article.slug}`}
                      className="miao-section-link"
                    >
                      <strong>{article.title}</strong>
                    </Link>
                    <p>{article.summary}</p>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        )}

        <section className="miao-hub-section" aria-labelledby="guide-faq">
          <div className="miao-paper miao-hub-faq">
            <h2 id="guide-faq">常见问题</h2>
            {GUIDE_FAQS.map(([q, a]) => (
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
