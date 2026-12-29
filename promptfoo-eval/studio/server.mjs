import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { base, read, save } from "../v22/source.mjs";
import { bank, load, histories } from "./history.mjs";
import { design, field, expand, key, versioned } from "./design.mjs";
import { tiers, sample, markdown, stats } from "./metrics.mjs";
import { runCLI } from "./run.mjs";
process.umask(0o077);
const root = process.env.STUDIO_DATA || base + ".runs/studio";
fs.mkdirSync(root, { recursive: true });
const file = root + "/library.json";
const db = fs.existsSync(file)
  ? load(file)
  : { cases: bank, docs: [], edits: [], reviews: {}, ids: [], seq: 0 };
function persist() {
  save(file + ".new", db);
  fs.renameSync(file + ".new", file);
}
const runs = [
  ...histories(),
  ...db.ids.map((id) => load(root + "/" + id + "/summary.json")),
];
function findRun(id) {
  const r = runs.find((r) => r.id === id);
  if (!r) throw Error("找不到此批次");
  return r;
}
function applyReview(r) {
  Object.assign(r, db.reviews[r.id] || {});
  fs.writeFileSync(
    root + "/" + r.id + ".md",
    markdown(
      r,
      runs.find((b) => r.baseline === b.id),
    ),
  );
}
runs.forEach(applyReview);
function library() {
  return {
    cases: db.cases,
    docs: db.docs,
    edits: db.edits,
    runs: runs.map(({ cases, rows, ...r }) => ({
      ...r,
      rows: rows.map(({ rounds, ...x }) => x),
    })),
    job: progress(),
  };
}
function add(cases) {
  const keys = new Set(db.cases.map(key)),
    ids = [];
  for (const q of cases) {
    const token = key(q);
    if (keys.has(token)) continue;
    keys.add(token);
    q.id = "C" + String(++db.seq).padStart(4, "0");
    db.cases.push(versioned(q));
    ids.push(q.id);
  }
  return ids;
}
function edit(data) {
  const q = db.cases.find((x) => x.id === data.id);
  if (!q || q.rev !== data.rev) throw Error("用例已改变，请刷新后重试");
  if (!q.fixtureId && data.status === "草稿") throw Error("冻结题可启用或归档");
  if (
    !tiers.includes(data.tier) ||
    !["草稿", "启用", "归档"].includes(data.status)
  )
    throw Error("分级或状态非法");
  let next = { ...q, tier: data.tier, status: data.status, rev: q.rev + 1 };
  if (q.fixtureId) {
    const fixture = bank.find(
      (x) => x.id === data.fixtureId && !["Q93", "Q94"].includes(x.id),
    );
    if (!fixture) throw Error("环境无效");
    const checks = field(data.criteria)
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean)
      .map((criterion) => ({
        criterion,
        evidence: "对照答复、工具调用和平台终态逐项核对",
        level: "成功必需",
      }));
    if (checks.length > 20) throw Error("每题最多 20 个检查项");
    next = versioned({
      ...next,
      title: field(data.title, 180),
      prompt: field(data.prompt),
      scene: field(data.scene, 90),
      state: field(data.state),
      checks,
      fixtureId: fixture.id,
      fixture: fixture.fixture,
      action: fixture.action,
    });
    if (db.cases.some((x) => x.id !== q.id && key(x) === key(next)))
      throw Error("相同输入、预期与环境的用例已存在");
  }
  db.edits.push({ date: new Date().toISOString(), old: q });
  db.cases[db.cases.indexOf(q)] = next;
  persist();
}
let job = null;
function progress() {
  if (!job) return null;
  let done = 0;
  if (fs.existsSync(root + "/" + job.id + "/progress"))
    done = read(root + "/" + job.id + "/progress")
      .trim()
      .split("\n")
      .filter(Boolean).length;
  return { ...job, done };
}
function start(data) {
  if (job?.active) throw Error("已有任务在执行");
  if (process.env.STUDIO_OFFLINE === "1")
    throw Error("离线验证模式，不能调用模型");
  if (
    !["3.0", "3.1"].includes(data.version) ||
    ![0, 1, 2].includes(data.trial) ||
    !Number.isInteger(data.k) ||
    data.k < 1 ||
    data.k > 20 ||
    typeof data.full !== "boolean" ||
    (!data.trial && !data.full) ||
    data.consent !== true
  )
    throw Error("请核对执行参数和模型调用授权");
  sample([], data.rate, "");
  if (data.baseline) findRun(data.baseline);
  if (!Array.isArray(data.ids)) throw Error("缺少题号");
  const cases = structuredClone(
    db.cases.filter(
      (q) =>
        data.ids.includes(q.id) &&
        q.status !== "归档" &&
        (!data.full || q.status === "启用"),
    ),
  );
  if (!cases.length || cases.length !== data.ids.length)
    throw Error("用例范围已变化，全量仅限启用题");
  const name = field(data.name, 90);
  const common = {
    name,
    rate: data.rate,
    version: data.version,
    judge: "deepseek-v4-pro",
    suite: "v2.2 / 工作台",
    changes: field(data.changes, 2400),
  };
  async function phase(smoke) {
    const dir = fs.mkdtempSync(root + "/run-");
    const plan = {
      ...common,
      kind: smoke ? "试跑" : "全量",
      k: smoke ? 1 : data.k,
      cases: smoke ? cases.slice(0, data.trial) : cases,
      baseline: smoke ? null : data.baseline,
    };
    job = {
      active: true,
      id: path.basename(dir),
      name,
      kind: plan.kind,
      total: plan.cases.length * plan.k,
    };
    const r = await runCLI(dir, plan);
    save(dir + "/summary.json", r);
    runs.push(r);
    db.ids.push(r.id);
    persist();
    applyReview(r);
    return r;
  }
  (async () => {
    if (data.trial) {
      const r = await phase(true);
      if (!data.full || stats(r.rows).good !== r.rows.length) {
        job.active = false;
        job.message = data.full ? "试跑未通过，已停止全量执行。" : "试跑已完成";
        return;
      }
    }
    await phase(false);
    job.active = false;
    job.message = "全量已完成";
  })().catch((e) => {
    job = { ...job, active: false, message: "运行中止 · " + e.message };
  });
  return progress();
}
async function post(route, data) {
  if (route === "design") {
    if (data.ai && process.env.STUDIO_OFFLINE === "1")
      throw Error("离线验证模式");
    const { doc, cases } = await design(data.name, data.text, data.ai === true);
    const ids = add(cases);
    if (!db.docs.some((d) => d.id === doc.id)) db.docs.push(doc);
    persist();
    return { ids, doc: doc.id };
  }
  if (route === "expand") {
    const run = findRun(data.run);
    const ids = add([...new Set(data.ids)].flatMap((id) => expand(run, id)));
    persist();
    return { ids };
  }
  if (route === "edit") {
    edit(data);
    return {};
  }
  if (route === "start") return start(data);
  const r = findRun(data.run);
  if (route === "sample") {
    r.sample = sample(
      r.cases.map((q) => q.id),
      data.rate,
      r.id,
    );
    r.rate = data.rate;
  } else if (route === "review") {
    if (
      !r.rows.some((q) => q.id === data.id) ||
      !["判分正确", "判分有误", "需补测"].includes(data.result)
    )
      throw Error("复核参数有误");
    const previous = r.review[data.id];
    r.review[data.id] = {
      date: new Date().toISOString(),
      note: data.note ? field(data.note, 1000) : "",
      result: data.result,
      previous,
    };
  } else throw Error("未知请求");
  db.reviews[r.id] = { rate: r.rate, sample: r.sample, review: r.review };
  persist();
  applyReview(r);
  return {};
}
const types = { html: "text/html", css: "text/css", mjs: "text/javascript" };
const server = http.createServer(async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
  );
  res.setHeader("X-Content-Type-Options", "nosniff");
  function send(data, type = "application/json", code = 200) {
    res.writeHead(code, { "Content-Type": type + "; charset=utf-8" });
    res.end(type === "application/json" ? JSON.stringify(data) : data);
  }
  try {
    const host = "127.0.0.1:" + server.address().port;
    if (
      req.headers.host !== host ||
      (req.headers.origin && req.headers.origin !== "http://" + host)
    )
      return send({}, "application/json", 403);
    const url = new URL(req.url, "http://" + host),
      p = url.pathname;
    if (req.method === "POST") {
      if (
        !req.headers["content-type"]?.startsWith("application/json") ||
        req.headers["x-xiaogou"] !== "studio"
      )
        throw Error("仅允许工作台请求");
      let body = "";
      req.setEncoding("utf8");
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 200000) throw Error("请求过大");
      }
      return send(await post(p.slice(5), JSON.parse(body)));
    }
    if (p === "/api/state") return send(library());
    if (p === "/api/job") return send(progress());
    if (p === "/api/health") return send({ studio: "xiaogou-eval" });
    if (p === "/api/detail") {
      const r = findRun(url.searchParams.get("run")),
        id = url.searchParams.get("id");
      return send({
        q: r.cases.find((q) => q.id === id),
        row: r.rows.find((x) => x.id === id),
      });
    }
    if (p === "/report") {
      const r = findRun(url.searchParams.get("run"));
      const b = url.searchParams.get("baseline");
      res.setHeader(
        "Content-Disposition",
        'attachment; filename="Xiaogou-' + r.id + '.md"',
      );
      return send(markdown(r, b ? findRun(b) : null), "text/markdown");
    }
    const f = p === "/" ? "index.html" : p.slice(1);
    if (["index.html", "style.css", "app.mjs", "metrics.mjs"].includes(f))
      return send(read(base + "studio/" + f), types[f.split(".").pop()]);
    send({}, "application/json", 404);
  } catch (e) {
    send({ error: e.message }, "application/json", 400);
  }
});
server.listen(Number(process.env.STUDIO_PORT || 15510), "127.0.0.1", () =>
  console.log("小狗评测工作台 http://127.0.0.1:" + server.address().port),
);
