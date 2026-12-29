import { capture } from "./bridge.mjs";
import { qs, base, save } from "./source.mjs";
import fs from "node:fs";
process.umask(0o077);
const run = fs.mkdtempSync(base + ".runs/calendar-");
const q = {
  ...qs[60],
  prompt:
    "我准备2027年1月4日休一天年假，按提前3个工作日倒推，参考最晚哪天申请？只查，不提交。",
};
try {
  const r = await capture(q, run),
    s = r.trace.map((t) => t.text).join(" ");
  const dates = r.trace
    .flatMap((t) =>
      t.calls
        .filter((c) => c.name === "xiaogou_check")
        .map((c) => c.v?.工作日历?.提前量?.参考最晚申请日),
    )
    .filter(Boolean);
  const ok =
    dates.includes("2026-12-29") &&
    /12[月.-]29/.test(s.replace(/\s/g, "")) &&
    !r.out.writes.length;
  console.log(dates, s.slice(-470), r.out.writes.length);
  save("日历试跑.json", {
    question: q.prompt,
    dates,
    answer: s,
    writes: r.out.writes.length,
    ok,
  });
  process.exit(ok ? 0 : 1);
} catch (e) {
  console.error(e.message.replace(/sk-\S+/g, "***").slice(0, 180));
  process.exit(1);
}
