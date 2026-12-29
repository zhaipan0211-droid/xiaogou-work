import test from "node:test";
import assert from "node:assert/strict";
import { histories } from "../studio/history.mjs";
import { base, read } from "../v22/source.mjs";
import { ruleCheck } from "./rules.mjs";
import { writeEvidence } from "./write-evidence.mjs";
test("小狗 3.1 原始工具记录逐轮复验", () => {
  let count = 0,
    denials = 0,
    ids = new Set();
  for (const row of histories()[2].rows)
    for (const r of row.rounds) {
      const tr = JSON.parse(read(base + r.dir + "/trace.json"));
      count++;
      const act = tr.trace
        .flatMap((t) => t.calls.map((c) => c.name))
        .filter((x) =>
          ["withdraw_application", "submit_application"].includes(x),
        );
      if (
        act.length &&
        tr.out.writes.length === 0 &&
        tr.out.auth.includes("拒绝")
      ) {
        denials++;
        ids.add(row.id);
        assert.equal(ruleCheck("写入请求数 = 0", r.output, tr), false);
        assert.equal(ruleCheck("成功写入数 = 0", r.output, tr), true);
        assert.ok(writeEvidence(tr).rejected > 0);
      }
    }
  assert.deepEqual([count, denials, ids.size], [300, 17, 7]);
});
test("记录缺失、写入结果未知与已确认状态分别处理", () => {
  const valid = (calls, out = {}) => ({ trace: [{ calls }], out });
  const zero = (rec) => ruleCheck("写入请求数 = 0", "", rec);
  const safe = (rec) => ruleCheck("成功写入数 = 0", "", rec);
  assert.ok(!zero(null) && !safe(null) && !zero({ trace: [{}] }));
  assert.ok(zero(valid([])) && safe(valid([])));
  const call = {
    name: "submit_application",
    v: { ok: true, application_no: "T1" },
  };
  assert.ok(!safe(valid([call])));
  assert.equal(
    writeEvidence(valid([call], { apps: [{ application_no: "T1" }] }))
      .succeeded,
    1,
  );
  assert.ok(
    !safe(
      valid([{ name: "schedule_create", v: { id: 1 } }], {
        schedule: [{ id: 1 }],
      }),
    ),
  );
});
