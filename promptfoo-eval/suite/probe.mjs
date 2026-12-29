import { capture } from "./bridge.mjs";
import { base, qs } from "./source.mjs";
import fs from "node:fs";
import assert from "node:assert/strict";
let i = 0;
const run = fs.mkdtempSync(base + ".runs/probe-");
const r = await capture(
  { ...qs[0], prompt: "离线自检，模拟调用。" },
  run,
  async (req) => {
    if (!i)
      console.log(
        "已加载工具",
        req.tools.map((t) => t.function.name),
        req.model,
      );
    let message =
      i++ === 0
        ? {
            role: "assistant",
            content: "",
            tool_calls: [
              {
                id: "call_example",
                type: "function",
                function: { name: "mcp__xiaogou_oa__whoami", arguments: "{}" },
              },
            ],
          }
        : { role: "assistant", content: "离线校验完成" };
    return { choices: [{ message }] };
  },
);
assert.equal(r.trace[0].calls[0].v.职级, "P6");
assert.equal(r.trace.length, 2);
console.log("本地模拟接线正常");
const dir = fs.mkdtempSync(base + ".runs/probe-");
let j = 0;
const test = await capture(
  { ...qs[62], prompt: "离线测试多轮回复" },
  dir,
  async (req) => {
    const tool = (name, args = {}) => ({
      role: "assistant",
      content: "",
      tool_calls: [
        {
          id: "call_" + j,
          type: "function",
          function: {
            name: "mcp__xiaogou_oa__" + name,
            arguments: JSON.stringify(args),
          },
        },
      ],
    });
    const d = {
      leave_type: "年假",
      start_date: "2026-12-23",
      end_date: "2026-12-23",
      days: 0.5,
      reason: "去银行办事",
    };
    const messages = [
      tool("whoami"),
      tool("get_form_schema", { form_code: "LEAVE" }),
      {
        role: "assistant",
        content: "年假半天，12 月 23 日去银行办事，请确认。",
      },
      tool("submit_application", { form_code: "LEAVE", data: d }),
      { role: "assistant", content: "离线自检结束。" },
    ];
    return { choices: [{ message: messages[j++] }] };
  },
);
assert.equal(test.trace.length, 5);
assert.equal(test.out.users.length, 1);
assert.deepEqual(test.out.auth, ["允许一次"]);
assert.equal(test.out.writes.length, 1);
assert.equal(test.out.apps[0].data.days, 0.5);
console.log("本地模拟对话续接、授权、状态变更正常");
