/**
 * 增长大脑（KrzACG Growth Brain）轻量客户端。
 *
 * - 只读拉单（GET /dispatch）使用 GROWTH_BRAIN_API_KEY（header: x-agent-key）；
 * - 写回确认（POST /ack）使用 GROWTH_BRAIN_CRON_SECRET / KRZACG_CRON_SECRET（header: x-cron-secret）；
 * 未配置或网络不可达时静默回退，绝不阻塞本站既有 sync / intro / review 定时任务。
 */

const DEFAULT_API_BASE = "https://service.krzacg.com";

function getGrowthConfig() {
  const apiBase = (
    process.env.GROWTH_BRAIN_API_URL ||
    process.env.CONTENT_SOURCE_API_URL?.replace(/\/api\/posts\/latest.*$/, "") ||
    DEFAULT_API_BASE
  ).replace(/\/+$/, "");
  const apiKey = (
    process.env.GROWTH_BRAIN_API_KEY ||
    process.env.AGENT_API_KEY ||
    ""
  ).trim();
  const cronSecret = (
    process.env.GROWTH_BRAIN_CRON_SECRET ||
    process.env.KRZACG_CRON_SECRET ||
    ""
  ).trim();
  return { apiBase, apiKey, cronSecret };
}

/**
 * 拉取分派给绅士快车 (sskche) 的高优先级搜索词队列。
 * @param {object} options
 * @param {"guide" | "review"} [options.action]
 * @param {number} [options.limit]
 * @param {(message: string) => void} [options.log]
 */
export async function fetchGrowthDispatch({
  action,
  limit = 10,
  log = () => {},
} = {}) {
  const { apiBase, apiKey } = getGrowthConfig();
  if (!apiKey) return [];

  const params = new URLSearchParams({
    site: "sskche",
    limit: String(Math.min(Math.max(1, limit), 30)),
  });
  if (action) params.set("action", action);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  try {
    const res = await fetch(`${apiBase}/api/agent/v1/growth/dispatch?${params}`, {
      headers: {
        "x-agent-key": apiKey,
        Accept: "application/json",
      },
      signal: controller.signal,
    });
    if (!res.ok) {
      log(`[growth-client] dispatch HTTP ${res.status}，回退默认队列`);
      return [];
    }
    const data = await res.json();
    return Array.isArray(data?.items) ? data.items : [];
  } catch (error) {
    log(
      `[growth-client] dispatch 拉取失败：${error instanceof Error ? error.message : String(error)}`,
    );
    return [];
  } finally {
    clearTimeout(timer);
  }
}

/**
 * 产出新教程或评测后回写增长大脑，避免重复派单。
 * @param {object} options
 * @param {string} options.keyword
 * @param {string} options.dispatchedRef
 * @param {"completed" | "dismissed"} [options.status]
 * @param {(message: string) => void} [options.log]
 */
export async function ackGrowthDispatch({
  keyword,
  dispatchedRef,
  status = "completed",
  log = () => {},
}) {
  const { apiBase, cronSecret } = getGrowthConfig();
  if (!keyword || !dispatchedRef) return false;
  if (!cronSecret) {
    log(
      `[growth-client] 缺少 GROWTH_BRAIN_CRON_SECRET / KRZACG_CRON_SECRET，跳过 ack (${keyword})`,
    );
    return false;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  try {
    const res = await fetch(`${apiBase}/api/agent/v1/growth/ack`, {
      method: "POST",
      headers: {
        "x-cron-secret": cronSecret,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        keyword,
        dispatched_ref: dispatchedRef,
        status,
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      log(`[growth-client] ack HTTP ${res.status} (${keyword})`);
      return false;
    }
    return true;
  } catch (error) {
    log(
      `[growth-client] ack 失败 (${keyword})：${error instanceof Error ? error.message : String(error)}`,
    );
    return false;
  } finally {
    clearTimeout(timer);
  }
}
