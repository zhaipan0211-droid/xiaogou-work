import fs from "node:fs";
import path from "node:path";
import { base, rt, read, save } from "./source.mjs";
export function prepare(run, url, ui = false) {
  const profile = path.join(run, "home/profiles/yunfan"),
    orig = path.join(rt, "home/profiles/yunfan");
  fs.mkdirSync(profile, { recursive: true });
  fs.mkdirSync(path.join(run, "work"), { recursive: true });
  fs.symlinkSync(
    path.join(rt, "home/skills"),
    path.join(run, "home/skills"),
    "dir",
  );
  fs.symlinkSync(
    path.join(rt, "node_modules"),
    path.join(run, "node_modules"),
    "dir",
  );
  fs.copyFileSync(orig + "/cordis.yml", profile + "/cordis.yml");
  const pkg = JSON.parse(read(orig + "/package.json"));
  let patch = read(orig + "/cordis.patch.yml").replace(
    "https://aihubmix.com/v1",
    url + "/v1",
  );
  if (!patch.includes(url + "/v1")) throw Error("模型地址未隔离");
  if (ui)
    fs.symlinkSync(orig + "/node_modules", profile + "/node_modules", "dir");
  else {
    pkg.dsh.profile.bundles = [
      "@deepseek-ai/dsh-base",
      "@deepseek-ai/dsh-headless",
    ];
    const plugins = profile + "/node_modules";
    fs.mkdirSync(plugins);
    fs.symlinkSync(
      rt + "/plugins/yunfan-write-guard",
      plugins + "/dsh-yunfan-write-guard",
      "dir",
    );
    fs.symlinkSync(
      base + "suite/test-tools",
      plugins + "/dsh-yunfan-test-tools",
      "dir",
    );
    patch = patch
      .split(/(?=^- (?:id: |insert:))/m)
      .filter(
        (s) =>
          !/^-(?: id: (ui-settings-general|ui-chat|workspace-controller|weknora)\s| insert:)/.test(
            s,
          ),
      )
      .map((s) =>
        s.startsWith("- id: preset-standard")
          ? "- insert:\n    - id: yunfan-office-scope\n      name: dsh-yunfan-write-guard/scope\n    - id: test-tools\n      name: dsh-yunfan-test-tools\n"
          : s,
      )
      .join("");
    if (
      patch.includes("mcp-yunfan-oa") ||
      !patch.includes("yunfan-office-scope")
    )
      throw Error("工具隔离检查失败");
  }
  save(profile + "/package.json", pkg);
  fs.writeFileSync(profile + "/cordis.patch.yml", patch);
  const env = {
    TZ: "Asia/Shanghai",
    DSH_HOME: run + "/home",
    YUNFAN_WORK: run + "/work",
    YUNFAN_KB_URL: url,
    YUNFAN_OA_URL: url + "/mcp",
    YUNFAN_KB_KEY: "test",
    YUNFAN_OA_KEY: "test",
    AIHUBMIX_API_KEY: "test",
    TRIAL_URL: url,
  };
  for (const k of ["HOME", "PATH", "TMPDIR", "LANG", "USER", "SHELL"])
    if (process.env[k]) env[k] = process.env[k];
  return env;
}
