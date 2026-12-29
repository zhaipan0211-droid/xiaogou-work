import test from "node:test";
import assert from "node:assert/strict";
import {
  buildCalendar,
  localCalendar as c,
} from "../plugins/xiaogou-write-guard/workday.js";
import { calculate, officeTool } from "../plugins/xiaogou-write-guard/office.js";
const period = (a, b = a, n = 3) => c.period(a, b, "2026-12-15", n);
test("2026 与 2027 每个自然日可核验，逐年检查补班日及休假天数", () => {
  for (const [y, expected, days] of [
    [2026, ["01-04", "02-14", "02-28", "05-09", "09-20", "10-10"], 33],
    [2027, ["01-31", "02-14", "05-08", "09-26", "10-09"], 29],
  ]) {
    let extra = [],
      off = 0;
    for (let i = 0; i < 365; i++) {
      const d = new Date(Date.UTC(y, 0, i + 1)),
        v = c.lookup(d.toISOString().slice(0, 10));
      assert.notEqual(v.work, null);
      if (v.kind === "调休补班") {
        assert.ok([0, 6].includes(d.getUTCDay()) && v.work);
        extra.push(v.date.slice(5));
      }
      if (v.kind.endsWith("休息") && v.kind !== "周末休息") off++;
    }
    assert.deepEqual(extra, expected);
    assert.equal(off, days);
  }
});
test("春节与周日补班", () => {
  assert.equal(period("2026-02-15", "2026-02-23").工作日数, 0);
  assert.equal(period("2027-02-05", "2027-02-14").工作日数, 1);
  assert.deepEqual(period("2027-02-15").提前量.倒推工作日, [
    "2027-02-14",
    "2027-02-04",
    "2027-02-03",
  ]);
});
test("跨年倒推及周末", () => {
  assert.equal(period("2027-01-04").提前量.参考最晚申请日, "2026-12-29");
  assert.equal(period("2026-12-21", "2026-12-23").工作日数, 3);
  assert.equal(period("2026-12-19", "2026-12-20").工作日数, 0);
  assert.equal(period("2026-12-16").提前量.按今天是否来得及, false);
});
test("未覆盖年份及倒推越界不能输出确定结论", () => {
  assert.equal(period("2027-12-31", "2028-01-02").工作日数, null);
  assert.equal(period("2026-01-04").提前量.参考最晚申请日, null);
  assert.equal(period("2028-01-03").提前量.按今天是否来得及, null);
});
test("公司有依据的调班优先，拒绝歧义数据", () => {
  const d = { date: "2026-12-21", status: "休息", source: "模拟校验" };
  assert.equal(buildCalendar([d]).period(d.date, d.date, d.date).工作日数, 0);
  assert.equal(c.lookup(d.date).work, true);
  assert.throws(() => buildCalendar([d, d]));
  assert.throws(() => buildCalendar([{ ...d, source: "" }]));
  assert.throws(() => period("2026-02-30"));
  assert.throws(() => period("2026-01-20", "2026-01-19"));
});
test("报销仍为自然日，上海时区，单日不推断扣假", async () => {
  const r = calculate(
    { start_date: "2026-12-08", end_date: "2026-12-10", deadline_days: 30 },
    new Date("2026-12-15T16:30:00Z"),
  );
  assert.equal(r.今天, "2026-12-16");
  assert.equal(r.期间.截止日期, "2027-01-09");
  const v = JSON.parse(
    await officeTool.execute({
      start_date: "2026-12-23",
      end_date: "2026-12-23",
      advance_workdays: 3,
    }),
  );
  assert.equal(v.工作日历.提前量.参考最晚申请日, "2026-12-18");
  assert.equal(v.工作日历.扣假天数, undefined);
});
