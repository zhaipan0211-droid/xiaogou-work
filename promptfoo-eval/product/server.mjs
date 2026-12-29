import fs from "node:fs";
import http from "node:http";
import { base, read } from "../v22/source.mjs";
import { randomUUID } from "node:crypto";
import { pathToFileURL } from "node:url";
process.umask(0o077);
const root = process.env.YF_PRODUCT_DATA || base + ".runs/workbench";
fs.mkdirSync(root, { recursive: true, mode: 0o700 });
const workspace = root + "/workspace.json";
const readJSON = (file) => JSON.parse(read(file));
const context = {
  root,
  job: null,
  db: fs.existsSync(workspace)
    ? readJSON(workspace)
    : { version: 0, state: null },
};
function save(file, value) {
  const temp = file + "." + randomUUID();
  fs.writeFileSync(temp, JSON.stringify(value), { mode: 0o600 });
  fs.renameSync(temp, file);
}
function boot() {
  const results = fs
    .readdirSync(root)
    .filter(
      (n) =>
        /^run-[a-zA-Z0-9_-]+$/.test(n) &&
        fs.existsSync(root + "/" + n + "/batch.json"),
    )
    .map((n) => readJSON(root + "/" + n + "/batch.json"))
    .sort((a, b) => b.started - a.started);
  return { ...context.db, results };
}
const reports = new Set([
  "小狗Work版本演进与评测复盘.html",
  ...["查看执行过程", "小狗三轮评测", "3.0与3.1同题对比", "题目与判分标准"].map(
    (t) => "batch-v22-v31-6cHdK1/" + t + ".html",
  ),
]);
const server = http.createServer(async (req, res) => {
  const host = "127.0.0.1:" + server.address().port;
  function respond(data, type = "application/json", code = 200) {
    res.writeHead(code, {
      "Content-Type": type + "; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "Content-Security-Policy":
        "default-src 'none'; connect-src 'self' https: http://127.0.0.1:* http://localhost:*; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
    });
    res.end(type === "application/json" ? JSON.stringify(data) : data);
  }
  try {
    if (
      req.headers.host !== host ||
      (req.headers.origin && req.headers.origin !== "http://" + host)
    )
      return respond({}, undefined, 403);
    const path = decodeURIComponent(
      new URL(req.url, "http://" + host).pathname,
    );
    if (req.method === "GET") {
      if (path === "/api/health")
        return respond({ app: "xiaogou-workbench", version: 1 });
      if (path === "/") {
        const html = read(base + "小狗评测工作台-交互原型.html");
        const state = JSON.stringify(boot()).replaceAll("<", "\\u003c");
        return respond(
          html.replace(
            "/*BOOT*/",
            () =>
              "window.workbench=" + state + ";" + read(base + "product/ui.js"),
          ),
          "text/html",
        );
      }
      if (path.startsWith("/报告/") && reports.has(path.slice(4)))
        return respond(read(base + path.slice(1)), "text/html");
      if (path === "/api/job") return respond(context.job);
      return respond({}, undefined, 404);
    }
    if (
      req.method !== "POST" ||
      req.headers["x-xiaogou"] !== "workbench" ||
      !req.headers["content-type"]?.startsWith("application/json")
    )
      return respond({}, undefined, 403);
    req.setEncoding("utf8");
    let body = "";
    for await (const chunk of req) {
      body += chunk;
      if (body.length > 24000000)
        throw Error("本次数据量超过 24 MB，请分批执行。");
    }
    const data = JSON.parse(body);
    if (path === "/api/save") {
      if (data.version !== context.db.version)
        throw Error("另一页面已修改工作区。请先导出当前备份，再刷新核对。");
      if (
        !data.state ||
        !Array.isArray(data.state.versions) ||
        data.state.versions.length < (context.db.state?.versions.length || 0)
      )
        throw Error("工作区版本无效");
      const next = { version: data.version + 1, state: data.state };
      save(workspace, next);
      context.db = next;
      return respond({ version: next.version });
    }
    const handler = await import(
      pathToFileURL(base + "product/api.mjs").href +
        "?v=" +
        fs.statSync(base + "product/api.mjs").mtimeMs
    );
    return respond(await handler.post(path, data, context, save));
  } catch (e) {
    respond({ error: e.message.slice(0, 500) }, undefined, 400);
  }
});
server.listen(Number(process.env.YF_PRODUCT_PORT || 15511), "127.0.0.1", () =>
  console.log("Meridian http://127.0.0.1:" + server.address().port),
);
