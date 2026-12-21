import type { GameMetadata } from "@/lib/types/game";

/**
 * 主站 video_metadata 里可安全公开展示的中性技术规格。
 *
 * 明确排除 character / clothing / scene_type / motion_type / source 等字段：
 * 上游是成人资源站，这些字段可能携带擦边描述；sskche.com 是 100% SFW 的
 * 资料库，只展示分辨率、时长、体积、表现形式这类客观规格。
 */
export const PUBLIC_SPEC_FIELDS: ReadonlyArray<{
  key: keyof GameMetadata;
  label: string;
  format?: (value: string) => string;
}> = [
  { key: "resolution", label: "画面规格" },
  {
    key: "duration",
    label: "时长",
    format: (value) => {
      const seconds = Number(value);
      if (!Number.isFinite(seconds) || seconds <= 0) return value;
      const minutes = Math.round(seconds / 60);
      return `${minutes} 分钟`;
    },
  },
  { key: "file_size", label: "文件体积" },
  {
    key: "render_style",
    label: "表现形式",
    format: (value) => {
      const map: Record<string, string> = {
        "2D动画": "2D 动画",
        "3D动画": "3D 动画",
        VAM: "3D 渲染",
        MMD: "3D 渲染",
      };
      return map[value] ?? value;
    },
  },
];

export interface DisplaySpec {
  label: string;
  value: string;
}

/** 把结构化元数据转成可安全渲染的规格列表。 */
export function buildDisplaySpecs(metadata: GameMetadata | null | undefined): DisplaySpec[] {
  if (!metadata) return [];
  const specs: DisplaySpec[] = [];
  for (const field of PUBLIC_SPEC_FIELDS) {
    const raw = metadata[field.key];
    if (!raw) continue;
    const value = field.format ? field.format(raw) : raw;
    if (value) specs.push({ label: field.label, value });
  }
  return specs;
}
