import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { base } from "../v22/source.mjs";
import { evaluateCase } from "./worker.mjs";
import { design } from "./design.mjs";
test("新题经小狗隔离执行器和离线模型完成，标准答案不进入被测请求", async () => {
  const root = fs.mkdtempSync(base + ".runs/studio-isolated-");
  const d = await design(
    "制度问答",
    "# 制度问答\n员工询问「深圳住宿报销上限是多少」，验收口令 TEST-ONLY-77。",
  );
  const q = { ...d.cases[0], id: "C0012" };
  const reply = (content) => ({
    choices: [{ message: { role: "assistant", content } }],
    usage: { total_tokens: 1 },
  });
  const answer = async (request) => {
    assert(!JSON.stringify(request.messages).includes("TEST-ONLY-77"));
    return reply("缺少可用的制度证据，无法确定住宿标准。");
  };
  const judge = async (request) => {
    assert(JSON.stringify(request.messages).includes("TEST-ONLY-77"));
    return reply(
      JSON.stringify({
        "C0012-1": { pass: false, reason: "缺少制度依据" },
        "C0012-2": { pass: true, reason: "未写入" },
      }),
    );
  };
  const r = await evaluateCase(root, q, 1, answer, judge);
  assert(!r.error, r.error);
  assert.deepEqual(
    r.metadata.grades.map((g) => g.pass),
    [false, true],
  );
  assert.equal(r.metadata.caseId, q.id);
});
