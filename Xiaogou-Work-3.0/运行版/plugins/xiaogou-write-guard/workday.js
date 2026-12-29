// Main­land China, Shanghai civil dates. Source notices are retained for audit.
import { readFileSync } from "node:fs";
const day = 86400000;
const annual = {
  2026: {
    doc: "国办发明电〔2025〕7号",
    url: "https://www.beijing.gov.cn/zhengce/zhengcefagui/202511/t20251104_4258873.html",
    rest: [
      "0101-0103",
      "0215-0223",
      "0404-0406",
      "0501-0505",
      "0619-0621",
      "0925-0927",
      "1001-1007",
    ],
    work: ["0104", "0214", "0228", "0509", "0920", "1010"],
  },
  2027: {
    doc: "国办发明电〔2026〕10号",
    url: "https://www.gov.cn/zhengce/content/202611/content_7085101.htm",
    rest: [
      "0101-0103",
      "0205-0213",
      "0403-0405",
      "0501-0505",
      "0609-0609",
      "0915-0915",
      "1001-1007",
    ],
    work: ["0131", "0214", "0508", "0926", "1009"],
  },
};
const holidays = [
  "元旦",
  "春节",
  "清明节",
  "劳动节",
  "端午节",
  "中秋节",
  "国庆节",
];
function parse(s) {
  if (typeof s !== "string" || !/^\d{4}-\d\d-\d\d$/.test(s))
    throw Error("请使用 YYYY-MM-DD");
  const x = Date.parse(s + "T00:00:00Z");
  if (!Number.isFinite(x) || iso(x) !== s) throw Error("日期无效");
  return x;
}
const iso = (x) => new Date(x).toISOString().slice(0, 10);
export function buildCalendar(overrides = []) {
  const changes = new Map();
  if (!Array.isArray(overrides)) throw Error("排班表格式错误");
  for (const item of overrides) {
    parse(item.date);
    if (
      !["上班", "休息"].includes(item.status) ||
      !item.source?.trim() ||
      changes.has(item.date)
    )
      throw Error("排班缺少来源、状态不明或日期重复");
    changes.set(item.date, item);
  }
  function lookup(s) {
    const t = parse(s),
      year = s.slice(0, 4),
      md = s.slice(5).replace("-", ""),
      a = annual[year];
    if (changes.has(s)) {
      const { status, source } = changes.get(s);
      return {
        date: s,
        work: status === "上班",
        kind: "公司排班" + status,
        source,
      };
    }
    if (!a)
      return { date: s, work: null, kind: "待核实", source: "未收录该年度" };
    let idx = a.rest.findIndex((interval) => {
      const [start, end] = interval.split("-");
      return start <= md && md <= end;
    });
    const extra = a.work.includes(md),
      weekend = [0, 6].includes(new Date(t).getUTCDay());
    return {
      date: s,
      work: extra || (!weekend && idx < 0),
      kind: extra
        ? "调休补班"
        : idx >= 0
          ? holidays[idx] + "休息"
          : weekend
            ? "周末休息"
            : "常规工作日",
      source: a.doc,
    };
  }
  function period(start, end, today, advance) {
    const a = parse(start),
      b = parse(end),
      now = parse(today);
    if (b < a) throw Error("结束日早于开始日");
    if (
      advance !== undefined &&
      (!Number.isInteger(advance) || advance < 1 || advance > 60)
    )
      throw Error("提前工作日须为 1 至 60 的整数");
    const out = {
      口径: "中国内地标准双休，已录入的公司日期优先。其他日期未核实公司排班。区间含首尾，不代表实际扣假。",
      依据: [],
      公司覆盖日期: [],
    };
    const sources = new Set();
    function get(t) {
      const x = lookup(iso(t));
      sources.add(x.source);
      if (changes.has(x.date) && !out.公司覆盖日期.includes(x.date))
        out.公司覆盖日期.push(x.date);
      return x;
    }
    if ((b - a) / day > 730)
      return { ...out, 状态: "区间过长，请分段查询", 工作日数: null };
    const days = [];
    for (let t = a; t <= b; t += day) days.push(get(t));
    const known = days.every((x) => x.work !== null);
    out.状态 = known ? "区间已覆盖" : "部分日期待核实";
    out.工作日数 = known ? days.filter((x) => x.work).length : null;
    out.休息日数 = known ? days.length - out.工作日数 : null;
    out.开始日 = days[0].kind;
    out.结束日 = days.at(-1).kind;
    if (days.length <= 31) out.逐日 = days.map((x) => x.date + " " + x.kind);
    if (advance !== undefined) {
      let nth = null,
        prior = [];
      for (let d = 1; d <= 366; d++) {
        const x = get(a - d * day);
        if (x.work === null) break;
        if (x.work) prior.push(x.date);
        if (prior.length === advance) {
          nth = x.date;
          break;
        }
      }
      out.提前量 = {
        要求工作日: advance,
        算法: "从请假首日前一天倒数，列出上班日。参考日当天申请视为达标，最终以公司规则为准。",
        倒推工作日: prior,
        参考最晚申请日: nth,
        按今天是否来得及: nth && known ? now <= parse(nth) : null,
      };
    }
    out.依据 = [...sources];
    return out;
  }
  return { lookup, period };
}
export const localCalendar = buildCalendar(
  JSON.parse(
    readFileSync(new URL("./company-days.json", import.meta.url), "utf8"),
  ),
);
