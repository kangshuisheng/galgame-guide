import Link from "next/link";

import { BookmarkHint } from "@/components/bookmark-hint";
import { siteConfig, siteHost } from "@/lib/config";
import { getFriendLinks } from "@/lib/friend-links";

export async function SiteFooter() {
  const { heading, links } = await getFriendLinks();
  return (
    <footer className="miao-footer">
      <div className="miao-footer-inner">
        <div className="miao-footer-grid">
          <div>
            <h2 className="miao-footer-title">
              {siteConfig.name}
              <small>SSKCHE · GALGAME GUIDE</small>
            </h2>
            <p className="miao-footer-desc">
              Galgame 与视觉小说索引站点：资料库里查作品，评测里看结论。只整理资料，不存游戏文件。
            </p>
            <BookmarkHint variant="footer" />
          </div>

          <div>
            <h3 className="miao-footer-heading">快速导航</h3>
            <ul className="miao-footer-list">
              <li><Link href="/">网站首页</Link></li>
              <li><Link href="/archive">资料库 · 全部作品</Link></li>
              <li><Link href="/review">快车评测 · 口碑精选</Link></li>
              <li><Link href="/collections">合集 · 精选榜单</Link></li>
              <li><Link href="/sites">导航 · 网站大全</Link></li>
              <li><Link href="/download">下载入口与清单</Link></li>
              <li><Link href="/guide">新手指南</Link></li>
            </ul>
          </div>

          <div>
            <h3 className="miao-footer-heading">关于与合规</h3>
            <ul className="miao-footer-list">
              <li><Link href="/about">关于我们</Link></li>
              <li><Link href="/privacy">隐私政策</Link></li>
              <li><Link href="/terms">服务条款</Link></li>
              <li><Link href="/contact">免责声明</Link></li>
            </ul>
          </div>

          <div>
            <h3 className="miao-footer-heading">{heading}</h3>
            <p className="miao-footer-desc">
              本站只整理资料，不存游戏文件。下载请到资源站。
            </p>
            <form className="miao-footer-go" action="/go" method="get" target="_blank">
              <input type="hidden" name="to" value="site" />
              <button type="submit" className="miao-footer-link">KrzACG 社区 ↗</button>
            </form>
            {/* 卫星站长期没有外部入链，Bing 的 AnchorCount 是 0、从未被发现。
                页脚 follow 链接是它们的发现路径：不要加 nofollow，也不要删。 */}
            <ul className="miao-footer-list">
              {links.map((link) => (
                <li key={link.url}>
                  <a
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {link.name} ↗
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="miao-footer-bottom">
          <p>© {new Date().getFullYear()} {siteConfig.name} · {siteConfig.englishName}</p>
          <p>官方域名：{siteHost} · 其他域名上的同名内容与本站无关 · 资料仅供参考</p>
        </div>
      </div>
    </footer>
  );
}
