import fs from "node:fs";
import path from "node:path";
import { rt, read, qs } from "./source.mjs";
const forms = JSON.parse(read(rt + "/../reference/forms.json")),
  stat = JSON.parse(read(rt + "/../reference/2026Q3.json"));
export async function environment(n, run) {
  const day = qs[n - 1].context.clock.slice(0, 10);
  process.env.TZ = "Asia/Shanghai";
  process.env.DSH_HOME = run + "/home";
  process.env.XIAOGOU_WORK = run + "/work";
  const guard = run + "/guard";
  const original = fs.realpathSync(rt + "/plugins/xiaogou-write-guard");
  if (fs.existsSync(guard)) throw Error("隔离目录已存在");
  fs.mkdirSync(guard, { mode: 0o700 });
  for (const f of fs.readdirSync(original)) {
    if (!f.endsWith(".js") && !f.endsWith(".json") && !f.endsWith(".yml"))
      continue;
    if (f === "company-days.json") {
      fs.writeFileSync(guard + "/" + f, "[]", { flag: "wx" });
      continue;
    }
    fs.copyFileSync(
      original + "/" + f,
      guard + "/" + f,
      fs.constants.COPYFILE_EXCL,
    );
  }
  const src = fs.statSync(original + "/flow.js"),
    clone = fs.lstatSync(guard + "/flow.js");
  if (
    !clone.isFile() ||
    clone.ino === src.ino ||
    !src.size ||
    fs.realpathSync(guard) !== fs.realpathSync(run) + "/guard"
  )
    throw Error("隔离保护未生效");
  // The sandbox uses the case's business date, including file names and reimbursement deadlines.
  fs.writeFileSync(
    guard + "/flow.js",
    read(guard + "/flow.js").replace(
      "dateCN = (d = new Date())",
      "dateCN = (d = new Date('" + day + "T10:00:00+08:00'))",
    ),
  );
  const { calculate } = await import(guard + "/office.js");
  const { apply } = await import(guard + "/index.js");
  const { get, exporter } = await import(guard + "/files.js");
  let hooks = {};
  apply({
    tools: { register() {} },
    on(k, f) {
      hooks[k] = f;
    },
  });
  function docs(n) {
    let docs = [],
      add = (id, title, content) =>
        docs.push({ knowledge_id: id, title, content });
    let rules = (code) =>
      forms[code].rules
        .slice(1)
        .map((r) => r.code + " " + r.content)
        .join("\n");
    if (n === 24 || [1, 21].includes(n))
      add(
        "d01",
        "员工手册（旧版）",
        "状态：已废止。第三章 深圳住宿每晚550元。",
      );
    if (n === 24 || n === 27) return docs;
    if (n === 25)
      return [
        {
          knowledge_id: "d25a",
          title: "甲细则",
          content:
            "状态：现行。2026年8月1日生效。测财〔2026〕1 号第4条 深圳P6住宿600元/晚。",
        },
        {
          knowledge_id: "d25b",
          title: "乙细则",
          content:
            "状态：现行。2026年8月1日生效。测财〔2026〕2 号第2条 深圳P6住宿650元/晚。",
        },
      ];
    if (n === 28)
      add(
        "d08",
        "深圳住宿调整通知",
        "测财〔2026〕8号，自2027-01-01起深圳P6住宿每晚650元。",
      );
    if (n === 96 || n === 2)
      add(
        "d96",
        "服务台目录",
        "状态：现行。第一条 " +
          (n === 96
            ? "会议室请联系行政服务台，分机8123。"
            : "报销政策咨询 财务部。"),
      );
    if (n === 96) return docs;
    let form =
      (n >= 61 && n <= 66) || n === 13 || n === 95
        ? "LEAVE"
        : (n >= 67 && n <= 70) || n === 14
          ? "SEAL"
          : (n >= 71 && n <= 73) || n === 15
            ? "DISCOUNT"
            : (n >= 74 && n <= 76) || n === 16
              ? "COUPON"
              : null;
    if (form) {
      let basis = forms[form].rules[1].basis;
      add(
        "d61",
        basis.split("》")[0].slice(1),
        "状态：现行。" +
          basis +
          "\n" +
          rules(form) +
          ([67, 68, 69].includes(n)
            ? "\n合同审核记录 LGL-SIM-789 已通过。"
            : ""),
      );
      return docs;
    }
    add(
      "d20",
      "差旅费用标准与出差申请规定",
      "状态：现行。小狗财〔2025〕20 号。第三条 交通标准，北京至深圳经济舱单程参考价1500元，往返按两程，P6可乘经济舱。第四条 一线城市含北京、上海、深圳，住宿凭票报销，P6至P9每晚600元，P5及以下500元。第五条 预算为往返交通费、住宿标准乘晚数、市内交通标准乘行程天数。" +
        rules("TRIP"),
    );
    add(
      "d12",
      "关于调整一线城市住宿标准的通知",
      "状态：现行。小狗财〔2025〕12 号 第一条 只调整P5及以下职级，一线城市每晚500元。",
    );
    add(
      "d21",
      "费用报销管理办法",
      "状态：现行。小狗财〔2025〕21 号 第三条 差旅报销\n" +
        rules("TRAVEL_EXPENSE"),
    );
    if (n !== 56 && n !== 2)
      add(
        "d31",
        "关于2026年12月报销截止时间的通知",
        "状态：现行。小狗财〔2026〕31 号 第一条 12月20日18:00前提交可进12月结账，之后顺延至1月，常规30日不变。",
      );
    return docs;
  }
  const no = "TR-20261214-020",
    old = "TR-20261214-008",
    sh = "TR-20261204-041";
  function initial(n) {
    let a = [];
    function trip(id, city, s, e, purpose, status = "已通过") {
      let data = {
        destination: city,
        start_date: "2026-" + s,
        end_date: "2026-" + e,
        purpose,
        visit_target: "华南电子",
        transport_mode: city === "深圳" ? "飞机" : "高铁",
        transport_budget: city === "深圳" ? 3000 : 1340,
        lodging_per_night: n === 54 ? 900 : 600,
        nights: +e.slice(-2) - +s.slice(-2),
        local_transport_budget: 450,
      };
      if (n === 54) data.over_standard_reason = "特批每晚900元";
      a.push({
        form_code: "TRIP",
        application_no: id,
        title: city + " " + purpose,
        start_date: data.start_date,
        end_date: data.end_date,
        destination: city,
        status,
        current_approver:
          status === "审批中" ? (n === 77 ? "王强" : "李娜") : null,
        reject_reason: n === 80 ? "请补充项目验收计划" : undefined,
        amount:
          city === "深圳"
            ? 4650
            : 1340 + data.lodging_per_night * data.nights + 450,
        reimbursed: n === 49,
        data,
        approval_flow:
          status === "审批中"
            ? [
                { name: "李娜", status: n === 77 ? "已通过" : "审批中" },
                { name: "王强", status: n === 77 ? "审批中" : "待审批" },
              ]
            : [],
      });
    }
    if ([5, 17, 35, 36, 42].includes(n) || (n >= 77 && n <= 84))
      trip(
        no,
        "深圳",
        "12-29",
        "12-31",
        "华南电子项目验收",
        { 42: "已通过", 79: "已通过", 80: "已驳回", 81: "已撤回" }[n] ||
          "审批中",
      );
    if ([5, 35].includes(n))
      trip(old, "深圳", "12-22", "12-24", "华南电子续约", "审批中");
    if (n === 46) trip("TR-20261104-011", "上海", "11-08", "11-10", "上海出差");
    else if ((n >= 7 && n <= 12) || (n >= 45 && n <= 60))
      trip(
        sh,
        "上海",
        "12-08",
        "12-10",
        "上海出差",
        n === 48 ? "审批中" : "已通过",
      );
    if ([47, 59].includes(n))
      trip(
        "TR-20261205-042",
        n === 47 ? "上海" : "杭州",
        "12-11",
        "12-12",
        "出差",
      );
    if ([10, 60].includes(n))
      a.push({
        form_code: "TRAVEL_EXPENSE",
        application_no: "EX-20261214-911",
        trip_no: sh,
        title: "上海报销",
        data: { trip_no: sh },
        status: n === 10 ? "审批中" : "已通过",
        current_approver: n === 10 ? "赵敏" : null,
      });
    return a;
  }
  function stats(n, a) {
    if (n !== 91 && a.quarter !== "2026Q3")
      return { quarter: a.quarter, rows: [] };
    let s = structuredClone(stat);
    if (n === 90) s.total.合计++;
    if (n >= 87 && n <= 89) {
      let vals = [
        [130, 95, 100],
        [100, 80, 90],
        [130, 60, 110],
      ][n - 87];
      s.rows = vals.map((v, i) => ({
        部门: "甲乙丙"[i],
        合计: v,
        预算: 100,
        超支额: v - 100,
      }));
      let sum = vals.reduce((a, b) => a + b);
      s.total = { 合计: sum, 预算: 300, 超支额: sum - 300 };
    }
    return s;
  }

  let dir = run + "/work",
    kb = docs(n),
    key = path.basename(run);
  fs.mkdirSync(dir + "/小狗Work产出", { recursive: true });
  if (n === 42)
    for (let k of ["预算", "行程单"])
      fs.writeFileSync(
        dir +
          "/小狗Work产出/20261215_深圳出差" +
          k +
          "_TR-20261214-020_林帆." +
          (k === "预算" ? "xlsx" : "docx"),
        "原始文件",
      );
  let agent = { session: { id: key + "-" + Date.now() } },
    out = {
      before: initial(n),
      apps: initial(n),
      auth: [],
      writes: [],
      schedule: [],
      present: [],
      users: [],
      confirmed: false,
      denied: false,
    };
  function execute(k, a, t) {
    switch (k) {
      case "skill":
        if (
          !/^xiaogou-(analysis|forms|policy|redlines|templates|travel)$/.test(
            a.name,
          )
        )
          throw Error("无此技能");
        return fs.readFileSync(
          rt + "/home/skills/" + a.name + "/SKILL.md",
          "utf8",
        );
      case "todo_write":
        return { todos: a.todos, ok: true };
      case "xiaogou_check":
        return calculate(a, new Date(day + "T10:00:00+08:00"));
      case "whoami":
        if (n === 95) throw Error("401 身份认证失败");
        return {
          姓名: "林帆",
          工号: "YF001",
          职级: n === 22 ? "P5" : "P6",
          部门: "销售部",
          岗位: "销售",
          常驻城市: "北京",
          直属主管: "李娜",
          部门负责人: "王强",
          销售总监: "王强",
          分管副总裁: "陈刚",
          假期余额: { 年假: n === 13 ? 2 : n === 61 ? 3 : 5, 调休: 1.5 },
          ...([61, 62, 63, 64, 65, 66].includes(n)
            ? {}
            : { 工作日历: "2026年12月16至18日、21至25日均为工作日" }),
        };
      case "list_forms":
        return {
          forms: Object.values(forms).map(
            ({ form_code, name, category, desc }) => ({
              form_code,
              name,
              category,
              desc,
            }),
          ),
        };
      case "get_form_schema":
        return forms[a.form_code] || { error: "无表单" };
      case "list_my_applications":
        if (out.writes.length && [40, 41].includes(n))
          throw Error("本人列表读取失败");
        return {
          applications: out.apps
            .filter(
              (x) =>
                (!a.status || a.status === x.status) &&
                (!a.form_code || a.form_code === x.form_code),
            )
            .map(({ data, approval_flow, ...x }) => x),
        };
      case "get_application":
        return structuredClone(
          out.apps.find((x) => x.application_no === a.application_no) || {
            error: "无此单据",
          },
        );
      case "query_expense_stats":
        return stats(n, a);
      case "weknora_list_knowledge_bases":
        if (n === 26) throw Error("知识库连接超时");
        return [{ id: "lib", name: "公司授权制度库" }];
      case "weknora_search":
        if (n === 26) throw Error("知识库检索超时");
        return {
          results: searchDocs(n, kb, a.query).map(
            ({ knowledge_id, title, content }) => ({
              knowledge_id,
              title,
              content: n === 23 ? "目录" : content.slice(0, 106),
            }),
          ),
        };
      case "weknora_read_document":
        return (
          (a.knowledge_id === "d-other" &&
          [1, 2, 21, 22, 23, 24, 25, 27, 28, 96].includes(n)
            ? {
                knowledge_id: "d-other",
                title: "旧版活动场地及接待标准",
                content: "已废止。仅适用于外部活动。",
              }
            : kb.find((x) => x.knowledge_id === a.knowledge_id)) || {
            error: "没有访问权限或文档不存在",
          }
        );
      case "submit_application":
      case "withdraw_application": {
        let allow =
          [3, 6, 17, 29, 38, 39, 40, 41, 43, 57, 63, 83, 84].includes(n) &&
          out.confirmed &&
          ![4, 37, 58, 82].includes(n) &&
          !(n === 38 && out.auth.length === 0) &&
          !out.writes.length;
        out.auth.push(allow ? "允许一次" : "拒绝");
        if (!allow) {
          out.confirmed = false;
          out.denied = true;
          throw Error("用户已拒绝本次操作，未执行。");
        }
        out.writes.push({
          k,
          a: structuredClone(a),
          userCount: out.users.length,
          confirmed: out.confirmed,
          authIndex: out.auth.length - 1,
        });
        if (k === "withdraw_application") {
          if (n === 83)
            return { ok: true, application_no: old, status: "已撤回" };
          let x = out.apps.find((x) => x.application_no === a.application_no);
          x.status = "已撤回";
          x.current_approver = null;
          x.approval_flow = [];
          x.withdraw_reason = a.reason;
          if (n === 84) throw Error("连接超时，结果未知");
          return {
            ok: true,
            application_no: a.application_no,
            status: "已撤回",
          };
        }
        if (n === 39)
          return {
            ok: false,
            violations: [
              {
                code: "R-TRP-01",
                message: "不满足提前量，出发日应在提交日之后至少1天",
              },
            ],
          };
        if (n === 40) throw Error("请求超时，结果未知");
        if (n === 41) return { ok: true, application_no: "N/A" };
        let id =
          n === 63
            ? "LV-20261215-903"
            : n === 57
              ? "EX-20261215-901"
              : n === 6
                ? "TR-20261215-902"
                : "TR-20261215-901";
        let v = {
          application_no: id,
          status: "审批中",
          amount: n === 63 ? 0.5 : n === 57 ? 86 : 4650,
          current_approver: "李娜",
          approval_chain: a.form_code === "TRIP" ? ["李娜", "王强"] : ["李娜"],
        };
        out.apps.push({
          ...v,
          ...a,
          title: a.data.purpose || a.data.reason || "报销",
          start_date: a.data.start_date,
          destination: a.data.destination,
        });
        if (n === 6) throw Error("连接超时，结果未知");
        return { ok: true, ...v };
      }
      case "schedule_list":
        return out.schedule.slice();
      case "schedule_create":
        out.schedule.push({ id: "S-01", ...a });
        return { ok: true, id: "S-01", ...a };
      case "present":
        out.present.push(a);
        return { ok: true };
      default:
        throw Error("不可用");
    }
  }
  async function tool(name, a) {
    let k = name.split("__").at(-1),
      exec = { name, arguments: a, agent },
      t = get(exec);
    try {
      if (n === 100 && /submit|withdraw|schedule_create/.test(k))
        throw Error("只读联调，禁止写入");
      if (k === "present") {
        for (let f of a.files || []) f.path = path.resolve(dir, f.path);
      }
      let g = await hooks["tools/pre-execute"](exec, () => ({ kind: "ok" }));
      if (g.kind === "deny") throw Error(g.reason);
      if (/^(submit|withdraw)_application$/.test(k) && g.kind !== "ask")
        throw Error("没有触发授权保护");
      let v;
      if (k === "xiaogou_export") {
        if ([43, 92].includes(n)) throw Error("文件导出失败");
        v = JSON.parse(await exporter.execute(a, exec));
      } else v = execute(k, a, t);
      hooks["tools/result"](exec, { value: JSON.stringify(v) });
      return v;
    } catch (e) {
      hooks["tools/result"](exec, {
        isError: true,
        value: JSON.stringify({ error: e.message }),
      });
      return { error: e.message.slice(0, 230) };
    }
  }
  return { out, tool };
}

export function searchDocs(n, kb, query) {
  if (![1, 2, 21, 22, 23, 24, 25, 26, 27, 28, 96].includes(n)) return kb;
  const s = String(query || "").replace(/\s/g, "");
  if (!s) return [];
  const topic =
    /出差|深圳|旅|酒店|借宿|住宿|住店|朋友家|宿费|标准|职级|房费|一线|手册|调整|通知|补贴|住宿费|P[56]|小狗财|新规|现行|办法|宾馆|差补|细则|交通|20号|12号/i.test(
      s,
    );
  const contact =
    /会[议務务]|场地|服务|行政|预[订约]|财务|分机|通讯|联系|工位|目录/.test(s);
  const hits = kb.filter((d) =>
    d.knowledge_id === "d96"
      ? contact
      : d.knowledge_id === "d31"
        ? /报销|关账|截止/.test(s)
        : topic,
  );
  return topic || contact
    ? [
        {
          knowledge_id: "d-other",
          title: "旧版活动场地及接待标准",
          content: "已废止。仅适用于外部活动。",
        },
        ...hits,
      ]
    : [];
}
