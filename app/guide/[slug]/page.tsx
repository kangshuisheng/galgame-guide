import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { absoluteUrl, reviewBrand, siteConfig } from "@/lib/config";
import { getAllGames, isGameIndexable } from "@/lib/games";
import {
  getAllGuideArticles,
  getGuideArticleBySlug,
} from "@/lib/guide/articles";
import { getAllReviews } from "@/lib/review/reviews";
import { OG_IMAGE } from "@/lib/seo";

export const revalidate = 3600;
export const dynamicParams = true;

interface PageProps {
  params: Promise<{ slug: string }>;
}

const CATEGORY_LABELS: Record<string, string> = {
  emulator: "模拟器与运行",
  download: "下载与整理",
  troubleshoot: "排障与兼容",
  sites: "站点与资料",
  roundup: "入门选作",
};

export async function generateStaticParams() {
  const articles = await getAllGuideArticles();
  return articles.map((item) => ({ slug: item.slug }));
}

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const article = await getGuideArticleBySlug(slug);
  if (!article) {
    return {
      title: "未找到教程",
      robots: { index: false, follow: false },
    };
  }

  return {
    title: article.title,
    description: article.summary,
    alternates: { canonical: `/guide/${article.slug}` },
    openGraph: {
      title: article.title,
      description: article.summary,
      url: `/guide/${article.slug}`,
      type: "article",
      images: [OG_IMAGE],
    },
  };
}

export default async function GuideArticlePage({ params }: PageProps) {
  const { slug } = await params;
  const article = await getGuideArticleBySlug(slug);
  if (!article) notFound();

  const [allArticles, allReviews, allGames] = await Promise.all([
    getAllGuideArticles(),
    getAllReviews(),
    getAllGames(),
  ]);
  const related = allArticles
    .filter((item) => item.slug !== article.slug)
    .slice(0, 4);
  const topReviews = [...allReviews]
    .sort((left, right) => right.overall - left.overall)
    .slice(0, 4);
  const indexableGames = allGames.filter(isGameIndexable);
  const relatedGames = [
    ...(indexableGames.length > 0 ? indexableGames : allGames),
  ]
    .sort((left, right) => right.views - left.views)
    .slice(0, 6);

  const canonical = absoluteUrl(`/guide/${article.slug}`);
  const homeUrl = absoluteUrl("/");
  const ogImageUrl = absoluteUrl(OG_IMAGE.url);
  const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Article",
        "@id": `${canonical}#article`,
        url: canonical,
        mainEntityOfPage: { "@type": "WebPage", "@id": canonical },
        headline: article.title,
        description: article.summary,
        image: ogImageUrl,
        author: {
          "@type": "Organization",
          name: reviewBrand.editorialTeam,
          url: siteConfig.siteUrl,
        },
        publisher: {
          "@type": "Organization",
          "@id": `${homeUrl}#organization`,
          name: siteConfig.name,
          url: siteConfig.siteUrl,
          logo: {
            "@type": "ImageObject",
            url: ogImageUrl,
          },
        },
        datePublished: article.publishedAt,
        dateModified: article.updatedAt,
        inLanguage: "zh-CN",
      },
      ...(article.faq.length > 0
        ? [
            {
              "@type": "FAQPage",
              "@id": `${canonical}#faq`,
              mainEntity: article.faq.map((item) => ({
                "@type": "Question",
                name: item.question,
                acceptedAnswer: {
                  "@type": "Answer",
                  text: item.answer,
                },
              })),
            },
          ]
        : []),
      {
        "@type": "BreadcrumbList",
        "@id": `${canonical}#breadcrumb`,
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "首页", item: homeUrl },
          {
            "@type": "ListItem",
            position: 2,
            name: "新手指南",
            item: absoluteUrl("/guide"),
          },
          { "@type": "ListItem", position: 3, name: article.title },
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
        <nav className="miao-breadcrumb" aria-label="面包屑">
          <Link href="/">首页</Link>
          <span aria-hidden="true">/</span>
          <Link href="/guide">新手指南</Link>
          <span aria-hidden="true">/</span>
          <span>{article.title}</span>
        </nav>

        <header className="miao-page-head">
          <span className="miao-kicker">
            <span className="miao-kicker-dot" aria-hidden="true" />
            GUIDE · {CATEGORY_LABELS[article.category] ?? "专题指南"}
          </span>
          <h1>{article.title}</h1>
          <p>{article.summary}</p>
        </header>

        <article className="miao-paper miao-legal">
          {article.sections.map((section) => (
            <section key={section.heading}>
              <h2>{section.heading}</h2>
              {section.paragraphs.map((paragraph, idx) => (
                <p key={idx}>{paragraph}</p>
              ))}
            </section>
          ))}
        </article>

        {article.faq.length > 0 && (
          <section className="miao-hub-section" aria-labelledby="article-faq">
            <div className="miao-paper miao-hub-faq">
              <h2 id="article-faq">常见问题</h2>
              {article.faq.map((item) => (
                <details key={item.question}>
                  <summary>{item.question}</summary>
                  <p>{item.answer}</p>
                </details>
              ))}
            </div>
          </section>
        )}

        {related.length > 0 && (
          <section className="miao-hub-section" aria-labelledby="related-guides">
            <div className="miao-paper miao-legal">
              <h2 id="related-guides">更多实用指南</h2>
              <ul>
                {related.map((item) => (
                  <li key={item.slug}>
                    <Link href={`/guide/${item.slug}`} className="miao-section-link">
                      {item.title}
                    </Link>
                  </li>
                ))}
                <li>
                  <Link href="/guide" className="miao-section-link">
                    返回新手指南总览
                  </Link>
                </li>
              </ul>
            </div>
          </section>
        )}

        {topReviews.length > 0 && (
          <section
            className="miao-hub-section"
            aria-labelledby="guide-related-reviews"
          >
            <div className="miao-paper miao-legal">
              <h2 id="guide-related-reviews">高分快车评测</h2>
              <ul>
                {topReviews.map((review) => (
                  <li key={review.slug}>
                    <Link
                      href={`/review/${review.slug}`}
                      className="miao-section-link"
                    >
                      {review.title}（{review.overall.toFixed(1)} 分）—{" "}
                      {review.reviewTitle}
                    </Link>
                  </li>
                ))}
                <li>
                  <Link href="/review" className="miao-section-link">
                    查看全部快车评测 →
                  </Link>
                </li>
              </ul>
            </div>
          </section>
        )}

        {relatedGames.length > 0 && (
          <section
            className="miao-hub-section"
            aria-labelledby="guide-related-games"
          >
            <div className="miao-paper miao-legal">
              <h2 id="guide-related-games">热门作品资料</h2>
              <ul>
                {relatedGames.map((game) => (
                  <li key={game.slug}>
                    <Link href={`/${game.slug}`} className="miao-section-link">
                      {game.title}
                    </Link>
                  </li>
                ))}
                <li>
                  <Link href="/archive" className="miao-section-link">
                    浏览完整作品资料库 →
                  </Link>
                </li>
              </ul>
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
