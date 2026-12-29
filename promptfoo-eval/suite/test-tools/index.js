import fs from "node:fs";
export const name = "xiaogou-test-tools";
export const inject = ["tools"];
export function apply(ctx) {
  const definitions = JSON.parse(
    fs.readFileSync(new URL("../tool-specs.json", import.meta.url)),
  );
  for (const { name, description, parameters } of definitions) {
    if (["skill", "todo_write"].includes(name)) continue;
    ctx.tools.register({
      name,
      description,
      parameters,
      host: "independent",
      isConcurrencySafe: () => false,
      output: {
        schema: { type: "string" },
        render: (_, value) => [{ type: "text", text: value }],
      },
      async execute(args) {
        const res = await fetch(process.env.TRIAL_URL + "/tool", {
          method: "POST",
          body: JSON.stringify({ name, args }),
        });
        if (!res.ok) throw Error("测试工具服务异常");
        return await res.text();
      },
    });
  }
}
