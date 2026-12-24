import type { Metadata } from "next";
import Link from "next/link";

import { BookmarkHint } from "@/components/bookmark-hint";
import { GameCard } from "@/components/game-card";
import { CatMascot } from "@/components/review/cat-mascot";
import { siteConfig } from "@/lib/config";
import { getAllGames, getFeaturedGames } from "@/lib/games";
import { getAllGuideArticles } from "@/lib/guide/articles";
import { getAllReviews } from "@/lib/review/reviews";
import {
  buildCanonicalPath,
  buildHomeDescription,
  buildHomeKeywords,
  buildHomeTitle,
  OG_IMAGE,
} from "@/lib/seo";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: buildHomeTitle(),
  description: buildHomeDescription(),
  keywords: buildHomeKeywords(),
  alternates: {
    canonical: buildCanonicalPath(""),
  },
  openGraph: {
    title: buildHomeTitle(),
    description: buildHomeDescription(),
    type: "website",
    url: "/",
    images: [OG_IMAGE],
  },
};

export default async function HomePage() {
  const [featuredGames, allGames, reviews, guideArticles] = await Promise.all([
    getFeaturedGames(6),
    getAllGames(),
    getAllReviews(),
    getAllGuideArticles(),
  ]);
  const reviewCount = reviews.length;
  const featuredReviews = [...reviews]
    .sort((left, right) => right.overall - left.overall)
    .slice(0, 6);
  const topReview = featuredReviews[0];
  const featuredGuides = guideArticles.slice(0, 4);
  const reviewByGuide = new Map(
    reviews
      .filter((review) => review.guideSlug)
      .map((review) => [review.guideSlug as string, review]),
  );
  const reviewByTitle = new Map(reviews.map((review) => [review.title, review]));

  // Sort by updatedAt for recent list
  const recentGames = [...allGames]
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
    .slice(0, 8);

  const homeFaqs: Array<[string, string]> = [
    [
      "绅士快车提供什么内容？",
      "本站收录经过全年龄安全整理的 Galgame 与视觉小说作品档案、题材标签、五维口碑评测及新手排障指南，不托管任何游戏本体文件。",
    ],
    [
      "如何按汉化版本或运行平台查找作品？",
      "可以在首页搜索框或作品资料库使用关键词与标签筛选（如官方中文、汉化、PC、安卓），快速定位对应平台与语言版本。",
    ],
    [
      "快车评测的评分是如何得出的？",
      "每篇评测均从剧情、角色、音乐、美术、系统五个维度独立评估，并结合 VNDB 公开参考数据给出优缺点与适合人群建议。",
    ],
  ];

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": `${siteConfig.siteUrl}/#website`,
        name: siteConfig.name,
        alternateName: ["绅士快车", "SSKChe", "Galgame Guide"],
        url: siteConfig.siteUrl,
        description: buildHomeDescription(),
        inLanguage: "zh-CN",
        potentialAction: {
          "@type": "SearchAction",
          target: {
            "@type": "EntryPoint",
            urlTemplate: `${siteConfig.siteUrl}/archive?q={search_term_string}`,
          },
          "query-input": "required name=search_term_string",
        },
      },
      {
        "@type": "CollectionPage",
        "@id": `${siteConfig.siteUrl}/#collection`,
        name: buildHomeTitle(),
        description: buildHomeDescription(),
        url: siteConfig.siteUrl,
        isPartOf: { "@id": `${siteConfig.siteUrl}/#website` },
        about: [
          "绅士快车",
          "SSKChe",
          "Galgame Guide",
          "Galgame 游戏库",
          "视觉小说目录",
          "作品标签",
          "视觉小说",
        ],
        mainEntity: {
          "@type": "ItemList",
          itemListElement: featuredReviews.map((review, index) => ({
            "@type": "ListItem",
            position: index + 1,
            url: `${siteConfig.siteUrl}/review/${review.slug}`,
            name: `${review.title} — ${review.reviewTitle}`,
          })),
        },
      },
      {
        "@type": "FAQPage",
        "@id": `${siteConfig.siteUrl}/#faq`,
        mainEntity: homeFaqs.map(([question, answer]) => ({
          "@type": "Question",
          name: question,
          acceptedAnswer: { "@type": "Answer", text: answer },
        })),
      },
    ],
  };

  return (
    <main className="miao-page">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <div className="miao-container">
        <header className="miao-home-hero">
          <div className="miao-home-copy">
            <span className="miao-kicker">
              <span className="miao-kicker-dot" aria-hidden="true" />
              SSKCHE · GALGAME 资料库
            </span>
            <h1 className="miao-home-masthead">绅士快车</h1>
            <p className="miao-home-tagline">
              先替你查清楚，
              <span>再告诉你值不值得玩。</span>
            </p>
            <p className="miao-home-lede">
              收录 {allGames.length} 部 Galgame 与视觉小说。资料库里查简介、类型、平台和版本，
              快车评测里看五维评分、亮点、不足和适合谁——一个站，一条线走完。
            </p>

            <form action="/archive" method="get" className="miao-search">
              <label className="sr-only" htmlFor="home-grid-search">搜索作品</label>
              <input
                id="home-grid-search"
                name="q"
                placeholder="搜作品名、题材或平台"
                className="miao-search-input"
              />
              <button className="miao-search-button">搜作品</button>
            </form>

            <div className="miao-tag-row" aria-label="精选栏目">
              <Link href="/review" className="miao-tag">
                精选评测 · {reviewCount} 篇
              </Link>
              {featuredGuides.map((guide) => (
                <Link
                  key={guide.slug}
                  href={`/guide/${guide.slug}`}
                  className="miao-tag"
                >
                  {guide.title.length > 14 ? `${guide.title.slice(0, 14)}…` : guide.title}
                </Link>
              ))}
            </div>
          </div>

          <div className="miao-home-art">
            <span className="miao-sticker miao-sticker--sun">猫猫认证</span>
            <span className="miao-sticker miao-sticker--mint">认真查资料</span>
            <CatMascot className="miao-home-mascot" />
            <span className="miao-tape-note">今天也在整理档案</span>
          </div>
        </header>

        <section className="miao-stat-row" aria-label="站点数据">
          <div className="miao-stat">
            <strong>{allGames.length}</strong>
            <span>部作品资料</span>
          </div>
          <div className="miao-stat">
            <strong>{reviewCount}</strong>
            <span>篇精选评测</span>
          </div>
          <div className="miao-stat">
            <strong>每天</strong>
            <span>持续收录更新</span>
          </div>
        </section>

        <section className="miao-module-grid" aria-label="站点模块">
          <Link href="/archive" className="miao-module-card miao-module-card--mint">
            <span className="miao-module-kicker">GALGAME GUIDE · 资料库</span>
            <h2 className="miao-module-title">先把作品查明白</h2>
            <p className="miao-module-copy">
              简介、类型、平台、语言、版本和更新时间，一部作品一页档案。
              先核对资料，再决定是否前往外部来源。
            </p>
            <div className="miao-module-foot">
              <span className="miao-module-count">{allGames.length} 部作品</span>
              <span className="miao-module-link">进入资料库 →</span>
            </div>
          </Link>

          <Link href="/review" className="miao-module-card miao-module-card--coral">
            <span className="miao-module-kicker">SSKCHE REVIEW · 快车评测</span>
            <h2 className="miao-module-title">再看口碑怎么评</h2>
            <p className="miao-module-copy">
              剧情、角色、音乐、美术、系统五维打分。先看结论，再看它适不适合你。
              {topReview ? ` 本期最高分是《${topReview.title}》${topReview.overall.toFixed(1)} 分。` : ""}
            </p>
            <div className="miao-module-foot">
              <span className="miao-module-count">{reviewCount} 篇评测</span>
              <span className="miao-module-link">翻看评测 →</span>
            </div>
          </Link>
        </section>

        {featuredReviews.length > 0 && (
          <section className="miao-section" aria-labelledby="featured-reviews">
            <div className="miao-section-head">
              <div>
                <span className="miao-kicker">编辑严选 · 快车评测</span>
                <h2 id="featured-reviews" className="miao-section-title">高分经典深度评测</h2>
              </div>
              <Link href="/review" className="miao-section-link">
                看全部 {reviewCount} 篇评测 →
              </Link>
            </div>
            <div className="miao-game-grid">
              {featuredReviews.map((review) => (
                <Link
                  key={review.slug}
                  href={`/review/${review.slug}`}
                  className="miao-paper miao-review-teaser"
                >
                  <span className="miao-review-teaser-kicker">
                    {review.developer}{review.vndbId ? ` · VNDB ${review.vndbId}` : ""}
                  </span>
                  <h3 className="miao-review-teaser-title">{review.title}</h3>
                  <p className="miao-review-teaser-verdict">{review.verdict}</p>
                  <div className="miao-review-teaser-row">
                    <span className="miao-review-stamp">
                      <strong>{review.overall.toFixed(1)}</strong>
                      <small>评分</small>
                    </span>
                    <span className="miao-review-teaser-link">阅读评测 →</span>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}

        {featuredGuides.length > 0 && (
          <section className="miao-section" aria-labelledby="featured-guides">
            <div className="miao-section-head">
              <div>
                <span className="miao-kicker">实用专栏 · 新手指南</span>
                <h2 id="featured-guides" className="miao-section-title">运行与排障指南</h2>
              </div>
              <Link href="/guide" className="miao-section-link">
                全部指南 →
              </Link>
            </div>
            <div className="miao-game-grid">
              {featuredGuides.map((guide) => (
                <Link
                  key={guide.slug}
                  href={`/guide/${guide.slug}`}
                  className="miao-paper miao-review-teaser"
                >
                  <span className="miao-review-teaser-kicker">GUIDE · 专题教程</span>
                  <h3 className="miao-review-teaser-title">{guide.title}</h3>
                  <p className="miao-review-teaser-verdict">{guide.summary}</p>
                </Link>
              ))}
            </div>
          </section>
        )}

        <section id="hot-list" className="miao-section">
          <div className="miao-section-head">
            <div>
              <span className="miao-kicker">热门 · 资料库</span>
              <h2 className="miao-section-title">大家都在看</h2>
            </div>
            <Link href="/archive" className="miao-section-link">
              看全部作品 →
            </Link>
          </div>

          <div className="miao-game-grid">
            {featuredGames.map((game) => (
              <GameCard key={game.slug} game={game} review={reviewByGuide.get(game.slug) ?? reviewByTitle.get(game.title)} />
            ))}
          </div>
        </section>

        <section className="miao-section">
          <div className="miao-section-head">
            <div>
              <span className="miao-kicker">新收录 · 资料库</span>
              <h2 className="miao-section-title">最近收录</h2>
            </div>
            <p className="miao-section-desc">
              每天同步新作品，刚进来的会排在这里。
            </p>
          </div>

          <div className="miao-game-grid miao-game-grid--4">
            {recentGames.map((game) => (
              <GameCard key={game.slug} game={game} review={reviewByGuide.get(game.slug) ?? reviewByTitle.get(game.title)} />
            ))}
          </div>
        </section>

        <section className="miao-howto miao-paper">
          <div className="miao-howto-copy">
            <span className="miao-kicker">怎么用</span>
            <h2 className="miao-section-title">三步找到想玩的</h2>
            <p className="miao-section-desc">
              这里只放公开作品资料与评测，不托管游戏文件。查资料、看评测、看排障指南，一条线走完。
            </p>
          </div>
          <div className="miao-howto-grid">
            {[
              {
                title: "搜作品名",
                body: "中文名、日文名、英文名都能搜。名字记不全也没关系，打几个字就能翻到。",
              },
              {
                title: "看简介和标签",
                body: "什么类型、哪个平台、什么版本、多久更新过，都写在页面上。有评测的还能直接看评分。",
              },
              {
                title: "前往外部来源",
                body: "核对好平台和版本后，点击页面中的外部来源按钮经中转页前往合作收录页。本站不存游戏文件。",
              },
            ].map((item, index) => (
              <article key={item.title} className="miao-howto-step">
                <span className="miao-howto-num">0{index + 1}</span>
                <h3>{item.title}</h3>
                <p>{item.body}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="miao-hub-section" aria-labelledby="home-faq">
          <div className="miao-paper miao-hub-faq">
            <h2 id="home-faq">常见问题</h2>
            {homeFaqs.map(([q, a]) => (
              <details key={q}>
                <summary>{q}</summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </section>

        <BookmarkHint />
      </div>
    </main>
  );
}
