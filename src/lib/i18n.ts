/** The session owns the language. Each game tree receives its own locale. */
import { createContext, useContext, useMemo } from "react";
import { EN } from "./i18n.en";

export type Lang = "zh-CN" | "zh-TW" | "en";

export const LANGS: { id: Lang; label: string }[] = [
  { id: "zh-CN", label: "简体中文" },
  { id: "zh-TW", label: "繁體中文" },
  { id: "en", label: "English" },
];

export function isLang(v: unknown): v is Lang {
  return v === "zh-CN" || v === "zh-TW" || v === "en";
}

export const LanguageContext = createContext<Lang>("zh-CN");

/** Phrase-level overrides applied before character conversion (longest first). */
const TW_PHRASES: [string, string][] = [
  ["本地存储", "本機儲存"],
  ["设置", "設定"],
  ["屏幕", "螢幕"],
  ["默认", "預設"],
  ["刷新", "重新整理"],
  ["存储", "儲存"],
  ["本地", "本機"],
  ["触屏", "觸控"],
  ["悬停", "游標停留"],
  ["撤销", "復原"],
  ["标签", "標籤"],
];

/** Simplified→Traditional character map covering every differing character in the corpus. */
const S2T: Record<string, string> = {
  间: "間", 锚: "錨", 刹: "剎", 侧: "側", 处: "處",
  联: "聯", 对: "對", 轨: "軌", 转: "轉", 夺: "奪", 仅: "僅", 摆: "擺",
  黄: "黃",
  齐: "齊", 蓝: "藍", 里: "裡", 获: "獲", 奖: "獎", 绩: "績",
  暂: "暫", 圆: "圓", 绿: "綠",
  与: "與", 个: "個", 乐: "樂", 争: "爭", 于: "於", 会: "會", 余: "餘", 储: "儲",
  关: "關", 内: "內", 册: "冊", 写: "寫", 冲: "衝", 决: "決", 准: "準", 减: "減",
  凑: "湊", 击: "擊", 则: "則", 务: "務", 动: "動", 协: "協", 双: "雙", 启: "啟",
  墙: "牆", 备: "備", 复: "復", 够: "夠", 实: "實", 宽: "寬", 将: "將", 尽: "盡",
  师: "師", 带: "帶", 应: "應", 开: "開", 归: "歸", 当: "當", 录: "錄", 径: "徑",
  态: "態", 总: "總", 悬: "懸", 战: "戰", 择: "擇", 挡: "擋", 挤: "擠", 换: "換",
  数: "數", 断: "斷", 无: "無", 时: "時", 机: "機", 条: "條", 来: "來", 极: "極",
  标: "標", 档: "檔", 桥: "橋", 楼: "樓", 没: "沒", 洁: "潔", 浅: "淺", 浏: "瀏",
  满: "滿", 滩: "灘", 点: "點", 状: "狀", 独: "獨", 环: "環", 电: "電", 盘: "盤",
  着: "著", 确: "確", 碍: "礙", 离: "離", 种: "種", 竖: "豎", 签: "簽", 简: "簡",
  紧: "緊", 纪: "紀", 纵: "縱", 线: "線", 织: "織", 终: "終", 经: "經", 结: "結",
  绕: "繞", 给: "給", 绝: "絕", 统: "統", 继: "繼", 续: "續", 缘: "緣", 网: "網",
  脚: "腳", 虚: "虛", 规: "規", 览: "覽", 触: "觸", 计: "計", 认: "認", 让: "讓",
  记: "記", 论: "論", 设: "設", 试: "試", 该: "該", 说: "說", 败: "敗", 赢: "贏",
  车: "車", 轮: "輪", 载: "載", 边: "邊", 达: "達", 过: "過", 运: "運", 还: "還",
  这: "這", 进: "進", 远: "遠", 连: "連", 适: "適", 选: "選", 邻: "鄰", 钥: "鑰",
  铜: "銅", 银: "銀", 链: "鏈", 销: "銷", 锁: "鎖", 锋: "鋒", 错: "錯", 键: "鍵",
  长: "長", 门: "門", 闭: "閉", 闸: "閘", 阔: "闊", 阶: "階", 随: "隨", 难: "難",
  静: "靜", 页: "頁", 顺: "順", 须: "須", 顾: "顧", 预: "預", 题: "題", 驳: "駁",
  从: "從", 后: "後", 横: "橫", 两: "兩",
  语: "語", 轻: "輕", 辑: "輯", 历: "歷",
};

export function toTraditional(text: string): string {
  let out = text;
  for (const [a, b] of TW_PHRASES) out = out.split(a).join(b);
  return [...out].map((ch) => S2T[ch] ?? ch).join("");
}

function fill(template: string, vars?: Record<string, string | number>): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? `{${k}}`));
}

export function translate(lang: Lang, source: string, vars?: Record<string, string | number>): string {
  if (lang === "en") return fill(EN[source] ?? source, vars);
  const zh = fill(source, vars);
  return lang === "zh-TW" ? toTraditional(zh) : zh;
}

export function useI18n() {
  const lang = useContext(LanguageContext);
  return useMemo(() => ({
    lang,
    t: (source: string) => translate(lang, source),
    tf: (source: string, vars: Record<string, string | number>) => translate(lang, source, vars),
  }), [lang]);
}

/** Chapter ordinal: Chinese numerals for zh, arabic for en. */
export function chapterOrd(lang: Lang, chapter: number): string {
  return lang === "en" ? String(chapter) : ["一", "二", "三", "四", "五"][chapter - 1] ?? String(chapter);
}