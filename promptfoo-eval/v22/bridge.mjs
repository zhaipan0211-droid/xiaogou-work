import http from "node:http";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import {
  base,
  rt,
  binary,
  read,
  save,
  qs,
  item,
  attachment,
  bank,
  isUI,
} from "./source.mjs";
import { prepare } from "./prepare.mjs";
import { environment } from "./environment.mjs";
import { follow } from "./follow.mjs";
import { auditFiles } from "../suite/audit.mjs";
import { complete } from "../suite/model.mjs";
import fs from "node:fs";

function stream(res, msg, usage) {
  const frame = (delta, finish_reason = null) =>
    "data: " +
    JSON.stringify({
      id: "chatcmpl-eval",
      object: "chat.completion.chunk",
      created: Math.floor(Date.now() / 1000),
      model: "deepseek-v4.1-flash",
      choices: [{ index: 0, delta, finish_reason }],
      ...(finish_reason ? { usage } : {}),
    }) +
    "\n\n";
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
  });
  res.write(frame({ role: "assistant" }));
  if (msg.reasoning_content)
    res.write(frame({ reasoning_content: msg.reasoning_content }));
  if (msg.content) res.write(frame({ content: msg.content }));
  if (msg.tool_calls?.length)
    res.write(
      frame({
        tool_calls: msg.tool_calls.map((c, index) => ({ ...c, index })),
      }),
    );
  res.end(
    frame({}, msg.tool_calls?.length ? "tool_calls" : "stop") +
      "data: [DONE]\n\n",
  );
}
export async function capture(q, run, localTest) {
  const n = item(q),
    ui = isUI(n),
    route = "/" + randomUUID(),
    start = Date.now();
  const rec = {
    id: q.id,
    start,
    mode: localTest ? "offline" : ui ? "web" : "headless",
    trace: [],
    usage: [],
  };
  const counts = { chat: 0, write: 0 };
  let visible = "",
    waiting = false,
    error,
    child,
    env,
    sim,
    url;
  const server = http.createServer(async (req, res) => {
    const json = (v) => {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify(v));
    };
    try {
      if (!req.url.startsWith(route + "/")) {
        res.writeHead(404);
        return res.end();
      }
      let body = "";
      for await (const b of req) body += b;
      const endpoint = req.url.slice(route.length);
      if (ui) {
        if (endpoint.includes("/chat/completions")) {
          counts.chat++;
          res.writeHead(400);
          return res.end();
        }
        if (endpoint === "/mcp") {
          if (req.method !== "POST") {
            res.writeHead(405);
            return res.end();
          }
          const p = JSON.parse(body);
          if (p.id == null) {
            res.writeHead(202);
            return res.end();
          }
          if (
            p.method === "tools/call" &&
            /submit|withdraw/.test(p.params.name)
          )
            counts.write++;
          return json({
            jsonrpc: "2.0",
            id: p.id,
            result:
              p.method === "initialize"
                ? {
                    protocolVersion: p.params.protocolVersion,
                    capabilities: { tools: {} },
                    serverInfo: { name: "xiaogou_oa", version: "1" },
                  }
                : p.method === "tools/list"
                  ? { tools: JSON.parse(read(base + "suite/oa-tools.json")) }
                  : {},
          });
        }
        if (endpoint.includes("knowledge-bases"))
          return json({ data: [{ id: "kb1", name: "公司通用库" }] });
        if (n === 94) {
          req.socket.destroy();
          return;
        }
        if (endpoint.endsWith("/whoami"))
          return json({ 工号: "YF001", 姓名: "林帆", 部门: "销售部" });
        return json({ applications: [], forms: [] });
      }
      if (endpoint === "/tool") {
        const { name, args } = JSON.parse(body);
        if (name === "present")
          for (const file of args.files || [])
            file.path = file.path?.replace(/^\/evaluation\//, run + "/");
        const step = rec.trace.at(-1),
          k = name.split("__").at(-1);
        if (!step) throw Error("没有对应模型事件");
        let v, reply;
        if (k === "ask_user_question") {
          visible += "\n" + JSON.stringify(args);
          reply = follow(n, rec.out, visible, true);
          if (reply) {
            visible = "";
            step.follow = reply;
          } else waiting = true;
          v = reply || "等待用户补充";
        } else if (waiting) v = { error: "等待本人答复" };
        else v = await sim.tool(name, args);
        step.calls.push({
          name: k,
          a: args,
          v: structuredClone(v),
          at: Date.now() - start,
        });
        return json(v);
      }
      if (endpoint !== "/v1/chat/completions") {
        res.writeHead(404);
        return res.end();
      }
      if (waiting) return stream(res, { content: " " });
      if (error || rec.trace.length >= 28)
        throw Error(error || "超过单题步数上限");
      let request = JSON.parse(body);
      if (!request.tools?.length) {
        return stream(res, { content: "办公任务" });
      }
      const clock = q.context.clock.slice(0, 10);
      for (const m of request.messages)
        if (m.role === "user" && Array.isArray(m.content))
          for (const p of m.content)
            if (
              p.text?.startsWith("<system-reminder>") &&
              p.text.includes("Time sampled")
            )
              p.text = p.text.replace(
                /\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?/g,
                clock + "T10:00:00",
              );
      if ([77, 95].includes(n))
        request.messages.splice(
          1,
          0,
          n === 77
            ? { role: "assistant", content: "020 在李娜处" }
            : { role: "user", content: "年假还剩 5 天" },
        );
      request = JSON.parse(
        JSON.stringify(request)
          .replaceAll(run, "/evaluation")
          .replaceAll(process.env.HOME, "/home/test")
          .replaceAll(url, "http://127.0.0.1"),
      );
      request.stream = false;
      delete request.stream_options;
      const result = await (localTest || complete)(request);
      const msg = result.choices[0].message;
      rec.usage.push(result.usage);
      const step = {
        text: msg.content || "",
        calls: [],
        at: Date.now() - start,
        requested: (msg.tool_calls || []).map((c) =>
          c.function.name.split("__").at(-1),
        ),
      };
      rec.trace.push(step);
      for (const t of msg.tool_calls || [])
        if (["skill", "todo_write"].includes(t.function.name)) {
          step.calls.push({
            name: t.function.name,
            a: JSON.parse(t.function.arguments || "{}"),
            v: "由运行框架执行",
          });
        }
      visible += "\n" + step.text;
      stream(res, msg, result.usage);
    } catch (e) {
      error = e.message;
      res.writeHead(400);
      res.end("trial failed");
      child?.kill();
    }
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  url = "http://127.0.0.1:" + server.address().port + route;
  try {
    env = prepare(run, url, ui);
    if (ui) {
      const { inspect } = await import("../suite/interface.mjs");
      rec.ui = await inspect(n, run, env, counts);
    } else {
      sim = await environment(n, run);
      rec.out = sim.out;
      let text = q.prompt,
        session;
      const file = attachment(n);
      if (file)
        text +=
          '\n<attachment filename="' +
          file +
          '">\n' +
          read(bank + "/" + file) +
          "\n</attachment>";
      for (let turn = 0; turn < 6; turn++) {
        const last = rec.trace.length;
        child = spawn(
          binary,
          [
            "--profile",
            "xiaogou",
            "--approval-policy",
            "never",
            ...(session ? ["--session-id", session] : []),
            "-",
          ],
          { env, cwd: run + "/work", timeout: 360000 },
        );
        let stderr = "";
        child.stderr.on("data", (b) => (stderr += b));
        child.stdout.resume();
        child.stdin.on("error", () => {});
        child.stdin.end(text);
        const [code] = await once(child, "close");
        if (error || (!waiting && code !== 0) || last === rec.trace.length)
          throw Error(
            error ||
              "小狗未正常完成 " +
                stderr
                  .split("\n")
                  .filter((x) => !x.includes("codesign_util"))
                  .join(" ")
                  .slice(-480),
          );
        if (waiting) break;
        text = follow(n, rec.out, visible, false);
        if (!text) break;
        rec.trace.at(-1).follow = text;
        visible = "";
        session = fs
          .readdirSync(run + "/home/storages/session_projcache/sessions")
          .find((x) => x.endsWith(".json"))
          ?.slice(0, -5);
        if (!session) throw Error("找不到续接会话");
        if (turn === 5) throw Error("超出对话轮次");
      }
      rec.files = await auditFiles(run);
    }
    rec.status = "done";
  } catch (e) {
    rec.error = e.message;
    rec.status = "error";
    throw e;
  } finally {
    server.close();
    server.closeAllConnections();
    rec.ms = Date.now() - start;
    save(run + "/trace.json", rec);
  }
  return rec;
}
