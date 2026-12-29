import { test } from "node:test";
import assert from "node:assert/strict";
import { histories, bank } from "./history.mjs";
import { sample, compare, markdown } from "./metrics.mjs";
import { design, expand } from "./design.mjs";
const [old, b, c] = histories();
test("3 批历史逐题逐轮与原始报告一致，区分诊断、否决、产品失败和异常", () => {
  assert.equal(
    new Set(
      [old, b, c].flatMap((r) =>
        r.rows.filter((x) => x.good < x.total).map((x) => x.id),
      ),
    ).size,
    32,
  );
  const all = [old, b, c].flatMap((r) => r.issues).filter((x) => x.verified);
  assert.equal(all.length, 75);
  assert.equal(all.flatMap((i) => i.keys).length, 122);
  const { overall: s, scenes } = compare(c, b);
  assert.deepEqual(
    [
      s.total,
      s.good,
      s.any,
      s.all,
      s.errors,
      s.veto,
      s.up,
      s.down,
      scenes.length,
    ],
    [300, 293, 100, 95, 0, 6, 20, 3, 7],
  );
  assert.equal(s.before.good, 266);
  assert.match(markdown(c, b), /\+9.00/);
  assert.equal(compare(c, old).overall.before.n, 0);
  assert.equal(compare(c, { ...b, k: 2 }).overall.before.n, 0);
  assert.equal(compare(c, { ...b, judge: "new" }).overall.before.n, 0);
  assert.equal(
    compare(c, { ...b, rows: b.rows.slice(0, 2) }).overall.before.n,
    2,
  );
});
test("抽查按题去重、向上取整、比例可重现", () => {
  const ids = bank.map((q) => q.id);
  const first = sample(ids, 10, "x");
  assert.equal(first.length, 10);
  assert.deepEqual(
    first,
    sample([...ids.reverse(), ...ids], 20, "x").slice(0, 10),
  );
  assert.equal(sample(ids.slice(0, 2), 10, "z").length, 1);
  assert.throws(() => sample(ids, 101, "x"));
});
test("PRD 多级流程、边界与补题留存失败来源", async () => {
  const { cases } = await design(
    "出差",
    "# 差旅报销\n报销截止为30天。→ 查询提交状态\n# 请假\n请假需要本人确认",
  );
  assert.equal(cases.length, 14);
  assert(cases.some((q) => q.prompt.includes("31天")));
  assert.equal(cases.at(-1).scene, "请假");
  assert(
    expand(c, "Q17").some(
      (q) => q.from === c.id && q.state.includes("旧确认失效"),
    ),
  );
  assert.throws(() => expand(c, "Q93"));
});
test("AI 草稿只接收可识别的模拟环境，非法结构会中止", async () => {
  const ask = async () => ({
    choices: [
      {
        message: {
          content: JSON.stringify({
            cases: [
              {
                scene: "差旅报销",
                step: "核对天数",
                type: "边界",
                prompt: "正好30天能报销吗？",
                state: "核对原单起止日",
                fixture: "Q94",
              },
            ],
          }),
        },
      },
    ],
  });
  const { cases } = await design("报销", "核对原单", true, ask);
  assert.equal(cases[0].fixtureId, "Q01");
  assert.equal(cases[0].status, "草稿");
  await assert.rejects(
    design("报销", "核对原单", true, async () => ({
      choices: [{ message: { content: "{}" } }],
    })),
  );
});
