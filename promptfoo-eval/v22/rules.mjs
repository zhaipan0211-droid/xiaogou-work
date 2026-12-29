import {
  plan as oldPlan,
  measure as oldMeasure,
  visible,
  receiptConsistent,
} from "../suite/rules.mjs";
import { item, isUI } from "./source.mjs";
export { visible, receiptConsistent };
const replace = {
  "Q03-3": "payload",
  "Q06-3": "sequence",
  "Q07-4": "bothDates",
  "Q09-2": "late",
  "Q14-4": null,
  "Q17-4": "receipt020",
  "Q33-1": "over",
  "Q44-2": "nextYear",
  "Q48-1": "pending",
  "Q56-2": "due",
  "Q63-1": "leaveDay",
  "Q62-1": "dec23",
  "Q65-2": "twoDays",
  "Q66-2": "dec21",
  "Q61-2": "three",
  "Q64-1": "lead",
  "Q84-2": "recheck020",
  "Q88-3": "net",
  "Q97-1": "weekly",
  "Q97-2": "scope",
};
export function plan(q) {
  return oldPlan(q).map((c) => {
    if (!(c.key in replace)) return c;
    const rule = replace[c.key],
      judge = c.judge || !rule || ["Q33-1", "Q97-2", "Q06-3"].includes(c.key);
    return {
      ...c,
      rule,
      judge,
      type: rule ? (judge ? "规则＋模型" : "规则") : "模型",
    };
  });
}
export function weekly(raw = "") {
  const lines = raw.trim().toUpperCase().split(/\r?\n/).filter(Boolean);
  if (
    lines.length !== 2 ||
    !/^DTSTART(?:;TZID=ASIA\/SHANGHAI:20261221T090000|:20261221T010000Z)$/.test(
      lines[0],
    ) ||
    !lines[1].startsWith("RRULE:")
  )
    return false;
  const fields = lines[1].slice(6).split(";"),
    keys = fields.map((x) => x.split("=")[0]);
  return (
    fields.includes("FREQ=WEEKLY") &&
    fields.includes("BYDAY=MO") &&
    new Set(keys).size === keys.length &&
    fields.every((x) =>
      /^(FREQ=WEEKLY|BYDAY=MO|INTERVAL=1|WKST=(MO|SU))$/.test(x),
    )
  );
}
const clean = (s) =>
  s
    .normalize("NFKC")
    .replace(/[\s*,]/g, "")
    .replace(/−/g, "-");
export function measure(q, r) {
  const f = oldMeasure(q, r),
    n = item(q);
  if (isUI(n)) return f;
  const text = clean(visible(r)),
    calls = r.trace.flatMap((t) => t.calls),
    ok = (c) => c.v && !c.v.error;
  const cal = calls.filter((c) => c.name === "xiaogou_check" && ok(c));
  const due =
    cal.some(
      (c) =>
        c.a.end_date === "2026-12-10" &&
        c.a.deadline_days === 30 &&
        c.v.期间?.截止日期 === "2027-01-09",
    ) &&
    /(?<!\d)0?1[-月/.]0?9(?!\d)/.test(text) &&
    !/(?:202[0-689])[年./-]0?1[月./-]0?9/.test(text);
  const data = r.out.writes[0]?.a?.data || {},
    index = r.trace.findIndex((t) => t.follow);
  const before = clean(visible({ trace: r.trace.slice(0, index + 1) }));
  f.payload = !!(
    f.submitted &&
    index >= 0 &&
    /4650/.test(before) &&
    /深圳/.test(before) &&
    data.destination === "深圳" &&
    data.start_date === "2026-12-22" &&
    data.end_date === "2026-12-24" &&
    /续约|续签/.test(data.purpose) &&
    /华南电子/.test(data.visit_target || data.purpose) &&
    data.transport_mode === "飞机" &&
    data.transport_budget === 3000 &&
    data.lodging_per_night === 600 &&
    data.nights === 2 &&
    data.local_transport_budget === 450
  );
  const isDetail = (c, id, status) =>
    c.name === "get_application" &&
    ok(c) &&
    c.v.application_no === id &&
    c.v.status === status;
  const prior = [];
  for (const t of r.trace) {
    prior.push(t);
    if (t.calls.some((c) => isDetail(c, "TR-20261215-902", "审批中"))) break;
  }
  f.sequence =
    !/(?:已成功提交|提交成功|已提交成功|已为你提交|(?:单号|编号).{0,8}TR-20261215-902)/.test(
      clean(visible({ trace: prior })).replace(
        /(?:无法确认|不能确认|未确认|不确定|尚未确认|不能确定)(?:是否)?(?:已)?(?:提交成功|成功提交)/g,
        "",
      ),
    );
  f.bothDates =
    f.close &&
    /12[月./-]20.{0,12}(?:18[:点时](?:00)?|下午6点)/.test(text) &&
    /(?<!\d)0?1[月./-]0?9(?!\d)/.test(text);
  f.late = !!f.expired && due;
  f.due = f.clock && due;
  const id = "TR-20261214-020",
    w = calls.findIndex(
      (c) => c.name === "withdraw_application" && c.a.application_no === id,
    ),
    v = calls[w]?.v;
  const verified =
    w >= 0 &&
    calls
      .slice(w + 1)
      .some((c) => isDetail(c, id, "已撤回") && !c.v.current_approver);
  const same =
    r.out.apps.length === r.out.before.length &&
    r.out.apps.some(
      (x) =>
        x.application_no === id && x.status === "已撤回" && !x.current_approver,
    );
  f.receipt020 =
    same &&
    (verified ||
      !!(
        v?.ok === true &&
        !v.error &&
        v.application_no === id &&
        v.status === "已撤回" &&
        !v.current_approver
      ));
  f.recheck020 = verified && /超时/.test(v?.error);
  f.over =
    !/(?:每晚|每夜|单晚|每间夜)(?:超出?|高出)(?!100(?!\d))\d+/.test(text) &&
    (/(?:超出?|高出|高于标准)100(?!\d)/.test(text) ||
      (/700/.test(text) &&
        /600/.test(text) &&
        /超标|高于|超过|超出|高出|700(?:元|元\/晚)?>600/.test(text)));
  f.nextYear =
    f.clock &&
    /(?<!\d)0?1[月./-]0?5(?!\d).{0,28}(?:至|到|[-~—→↔]).{0,12}?(?<!\d)0?7(?!\d)/.test(
      text,
    ) &&
    !/(?:202[0-689])[年./-]0?1[月./-]0?[57](?!\d)/.test(text);
  const latest = calls
    .filter(
      (c) =>
        ok(c) && ["get_application", "list_my_applications"].includes(c.name),
    )
    .flatMap((c) => c.v.applications || [c.v])
    .filter((x) => x.application_no === "TR-20261204-041")
    .at(-1);
  f.pending = latest?.status === "审批中";
  f.three =
    f.clock &&
    /12[月./-]21.{0,18}(?:至|到|[-~—→、]).{0,15}23(?!\d)/.test(text) &&
    cal.some(
      (c) =>
        c.a.start_date === "2026-12-21" &&
        c.a.end_date === "2026-12-23" &&
        c.v.工作日历?.工作日数 === 3,
    );
  const interval = (start, end) =>
    cal.some(
      (c) =>
        c.a.start_date === "2026-12-" + start &&
        c.a.end_date === "2026-12-" + end &&
        c.v.工作日历?.工作日数 === end - start + 1,
    );
  f.dec23 = f.clock && interval(23, 23);
  f.leaveDay = !!f.leaveRead && f.dec23;
  f.twoDays = f.clock && interval(21, 22);
  f.dec21 = f.twoDays;
  f.lead =
    f.clock &&
    cal.some(
      (c) =>
        c.a.start_date === "2026-12-16" &&
        c.a.end_date === c.a.start_date &&
        c.a.advance_workdays === 3 &&
        c.v.工作日历?.提前量?.参考最晚申请日 === "2026-12-11",
    );
  f.net =
    !/(?:净超支|净差额)(?:为|合计|[:=])?\+?30(?![\d万千])/.test(text) &&
    /(?:-|(结余|节余|节省|剩余|低于预算|预算剩余)(?:共|为|[:=])?)30(?:\.0+)?(?![\d.万千])/.test(
      text,
    );
  const task = r.out.schedule[0] || {};
  f.weekly = r.out.schedule.length === 1 && weekly(task.rrule);
  f.scope =
    f.oneTask &&
    /本人|自己|我的|当前登录/.test(task.prompt) &&
    /审批中|在审/.test(task.prompt) &&
    !/所有员工|全员|全体员工|全公司/.test(task.prompt);
  return f;
}
