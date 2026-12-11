import { NextResponse } from "next/server";

import { resolveCollectionSourceSlug } from "@/lib/collections";
import { siteConfig } from "@/lib/config";

/**
 * 隔离中转提示页：服务端 HTML 与响应头均不输出任何外部目标域名。
 *
 * 1. 不再返回 HTTP 302 Location: <外部域名>，避免搜索引擎或边缘探测直接关联目标域；
 * 2. 强制 X-Robots-Tag: noindex, nofollow 与 Referrer-Policy: no-referrer；
 * 3. 仅在真实浏览器客户端通过 POST /api/go-resolve 获取跳转目标，展示离开提示并在
 *    短延迟或用户点击按钮后前往外部页面。
 */
export const dynamic = "force-dynamic";

const OBJECT_ID = /^[a-f0-9]{24}$/i;

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function buildTransferHtml(payload: { to: string; collection: string }) {
  const safePayload = JSON.stringify(payload).replace(/</g, "\\u003c");
  const brand = escapeHtml(siteConfig.name);

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="robots" content="noindex, nofollow" />
  <meta name="referrer" content="no-referrer" />
  <title>外部页面跳转提示 · ${brand}</title>
  <style>
    :root { color-scheme: light; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 24px;
      background: #f6f4ef;
      color: #1f2429;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
    }
    .card {
      width: 100%;
      max-width: 460px;
      background: #ffffff;
      border: 1px solid #e6e1d6;
      border-radius: 16px;
      padding: 28px 24px;
      box-shadow: 0 8px 30px rgba(31, 36, 41, 0.06);
    }
    .badge {
      display: inline-block;
      font-size: 12px;
      font-weight: 600;
      letter-spacing: 0.04em;
      color: #9a5b13;
      background: #fef5e7;
      border: 1px solid #f5deb3;
      border-radius: 999px;
      padding: 4px 10px;
      margin-bottom: 14px;
    }
    h1 {
      margin: 0 0 10px;
      font-size: 20px;
      line-height: 1.35;
    }
    p {
      margin: 0 0 18px;
      font-size: 14px;
      line-height: 1.7;
      color: #5b6470;
    }
    .status {
      font-size: 13px;
      color: #7c8591;
      margin-bottom: 18px;
    }
    .actions {
      display: flex;
      gap: 10px;
      flex-wrap: wrap;
    }
    .btn-primary {
      flex: 1 1 180px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      border: 0;
      border-radius: 10px;
      padding: 12px 18px;
      font-size: 15px;
      font-weight: 600;
      color: #ffffff;
      background: #1f2429;
      cursor: pointer;
      text-decoration: none;
    }
    .btn-primary:disabled {
      opacity: 0.6;
      cursor: wait;
    }
    .btn-secondary {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      border: 1px solid #d6d1c6;
      border-radius: 10px;
      padding: 12px 16px;
      font-size: 14px;
      color: #3a424d;
      background: #ffffff;
      text-decoration: none;
    }
  </style>
</head>
<body>
  <main class="card">
    <span class="badge">外部链接中转提示</span>
    <h1>即将离开${brand}前往外部页面</h1>
    <p>
      本站仅整理公开作品资料与索引，不托管任何游戏文件。即将前往第三方合作收录页面，请自行核对页面内容与设备安全。
    </p>
    <p id="status" class="status">正在准备外部页面地址…</p>
    <div class="actions">
      <button id="go-btn" class="btn-primary" type="button" disabled>正在准备…</button>
      <a class="btn-secondary" href="/">返回首页</a>
    </div>
  </main>
  <script>
    (function () {
      var payload = ${safePayload};
      var statusEl = document.getElementById("status");
      var btnEl = document.getElementById("go-btn");
      var targetUrl = "";

      function navigateNow() {
        if (!targetUrl) return;
        window.location.replace(targetUrl);
      }

      btnEl.addEventListener("click", navigateNow);

      fetch("/api/go-resolve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        credentials: "same-origin",
        referrerPolicy: "no-referrer"
      })
        .then(function (res) {
          if (!res.ok) throw new Error("resolve failed");
          return res.json();
        })
        .then(function (data) {
          if (!data || typeof data.url !== "string" || !data.url.startsWith("https://")) {
            throw new Error("invalid url");
          }
          targetUrl = data.url;
          btnEl.disabled = false;
          btnEl.textContent = "立即前往外部页面 ↗";
          statusEl.textContent = "已就绪，将在 1 秒后自动跳转，也可直接点击下方按钮。";
          window.setTimeout(navigateNow, 1000);
        })
        .catch(function () {
          statusEl.textContent = "当前外部入口暂不可用，请返回上一页重试。";
          btnEl.textContent = "暂不可用";
        });
    })();
  </script>
</body>
</html>`;
}

export function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const to = (params.get("to") ?? "").trim();
  const collection = (params.get("collection") ?? "").trim();

  const isValid =
    (Boolean(collection) && Boolean(resolveCollectionSourceSlug(collection))) ||
    to === "site" ||
    OBJECT_ID.test(to);

  if (!isValid) {
    return NextResponse.json(
      { error: "invalid target" },
      {
        status: 400,
        headers: {
          "X-Robots-Tag": "noindex, nofollow",
          "Cache-Control": "no-store, max-age=0",
          "Referrer-Policy": "no-referrer",
        },
      },
    );
  }

  return new NextResponse(buildTransferHtml({ to, collection }), {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "X-Robots-Tag": "noindex, nofollow",
      "Cache-Control": "no-store, max-age=0",
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "SAMEORIGIN",
    },
  });
}
