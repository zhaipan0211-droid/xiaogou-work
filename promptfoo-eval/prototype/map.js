const sampleBranches = {
  出差申请: [
    ["发现同程单", "请本人核对"],
    ["清单有变", "重新展示"],
    ["未授权", "暂停提交"],
  ],
  差旅报销: [
    ["缺少票号", "要求补充"],
    ["清单有变", "重置确认"],
    ["未确认", "等候确认"],
  ],
  查单与撤回: [
    ["已办结", "停止撤回"],
    ["对象不明", "核对单号"],
    ["未授权", "暂停撤回"],
  ],
};
function branchAt(s, f) {
  if (f.branch !== undefined) return f.branch;
  const t = template(s);
  if (!s.sample || !t) return null;
  return (
    sampleBranches[t[0]]?.[
      t.slice(3).findIndex((x) => x.split("|")[0] === f.name)
    ] || null
  );
}
function fullMap() {
  const scenes = chosen(),
    allNodes = scenes.map(sceneStats);
  const branches = allNodes.flatMap((ns, si) =>
    ns.filter((n) => branchAt(scenes[si], n.f)),
  );
  const coveredBranches = branches.filter(
    (n) => n.f.exceptions?.length || n.kept.some((c) => c.branch),
  ).length;
  const count = allNodes.flat().filter((n) => n.count > 0).length;
  const max = Math.max(...allNodes.map((xs) => xs.length));
  const height = 150 * scenes.length + 16,
    width = 478 + 204 * max;
  const start = 304,
    end = width - 146;
  let paths = "",
    boxes = "";
  const center = (si) => si * 150 + 54,
    mid = (center(0) + center(scenes.length - 1)) / 2;
  function line(d, marker = "arrow", color = "#91a7cd") {
    paths += `<path d="${d}" fill="none" stroke="${color}" stroke-width="1.6" ${marker === "branch" ? 'stroke-dasharray="4 3"' : ""} ${marker ? `marker-end="url(#${marker})"` : ""}/>`;
  }
  function box(x, y, w, h, cls, html, action = "", v = "", title = "") {
    const el = action ? "button" : "div";
    boxes += `<${el} class="mapBox ${cls}" style="left:${x}px;top:${y - h / 2}px;width:${w}px;height:${h}px" title="${esc(title)}" ${action ? `type="button" data-a="${action}" data-v="${v}"` : ""}>${html}</${el}>`;
  }
  box(
    12,
    mid,
    99,
    60,
    "endpoint",
    `<strong>用户请求</strong><small>识别意图</small>`,
  );
  box(
    end + 34,
    mid,
    100,
    60,
    "endpoint doneEnd",
    `<strong>返回结果</strong><small>流程结束</small>`,
  );
  line(`M111 ${mid}H131`, "");
  line(`M${end + 9} ${mid}H${end + 31}`);
  if (scenes.length > 1)
    for (const x of [131, end + 9])
      line(`M${x} ${center(0)}V${center(scenes.length - 1)}`, "");
  scenes.forEach((s, si) => {
    const y = center(si),
      nodes = allNodes[si];
    line(`M131 ${y}H151`);
    box(
      154,
      y,
      121,
      76,
      "mapScene " + (si === flowIndex && draft().step === 1 ? "chosen" : ""),
      `<small>场景 ${si + 1}</small><strong>${esc(s.name)}</strong><small>${s.approved ? "✓ 已确认" : "待确认"}</small>`,
      draft().step === 1 ? "flowTab" : "",
      si,
      s.name,
    );
    let prev = 275;
    for (const n of nodes) {
      const x = start + n.fi * 204,
        f = n.f,
        k = si + ":" + n.fi,
        branch = branchAt(s, f);
      line(`M${prev} ${y}H${x - 4}`);
      box(
        x,
        y,
        170,
        76,
        "mapTask " +
          (n.count ? "hasCases" : n.waiting.length ? "waiting" : "gap"),
        `<strong>${esc(f.name)}</strong><span>${n.count ? "✓ " + n.count + " 题覆盖" : n.waiting.length ? "待选 " + n.waiting.length + " 题" : "未覆盖"}</span>`,
        "node",
        k,
        `${f.name} · ${f.rule}`,
      );
      prev = x + 170;
      if (branch) {
        const q = n.newCases.filter((c) => c.branch);
        const kept = n.kept.filter((c) => c.branch);
        const covered = kept.length + (f.exceptions || []).length;
        line(`M${x + 85} ${y + 38}v16`, "branch", "#bc90da");
        box(
          x - 6,
          y + 76,
          182,
          39,
          "mapBranch " + (covered ? "covered" : ""),
          `<strong>${esc(branch.join(" → "))}</strong><small>${covered ? covered + " 题覆盖" : q.some((c) => !c.decision || (draft().easy && draft().step < 2)) ? "分支待选" : "分支未覆盖"}</small>`,
          "node",
          k + ":exception",
          branch.join(" → "),
        );
      }
    }
    line(`M${prev} ${y}H${end + 9}`, "");
  });
  return `<section class="panel businessGraph"><div class="mapTools">${bar(`<h2>${i("flow", 20)} 业务全流程图</h2>${tag(`${scenes.length} 个场景 · 主节点 ${count} / ${allNodes.flat().length}${branches.length ? " · 分支 " + coveredBranches + " / " + branches.length : ""} 已覆盖`, "gray")}`, b("mapZoom", "−", "-1") + b("mapZoom", "适应宽度", "0") + b("mapZoom", "＋", "1") + b("mapExpand", "放大查看", "", "pale"))}</div>
 <div class="mapViewport"><div class="mapStage" style="width:${width}px;height:${height}px"><svg width="${width}" height="${height}" aria-hidden="true"><defs>${["arrow", "branch"].map((id, j) => `<marker id="${id}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0L10 5L0 10Z" fill="${j ? "#bc90da" : "#91a7cd"}"/></marker>`).join("")}</defs>${paths}</svg>${boxes}</div></div>
 <div class="mapFoot"><small>实线为主路径，虚线为条件分支。点击节点查看或关联用例，主路径和分支分别计数。</small>${draft().step === 1 ? "<small>点击场景可编辑流程。</small>" : ""}</div></section>`;
}
let scaleOffset = 0;
function mapZoom(amount = 0) {
  const viewport = $(".mapViewport"),
    stage = $(".mapStage");
  if (!viewport || !viewport.clientWidth) return;
  const width = parseFloat(stage.style.width);
  const fit = Math.min(1.12, (viewport.clientWidth - 4) / width);
  const vertical =
    fit < 0.76 &&
    ((amount === 0 && scaleOffset <= 0) || (amount < 0 && scaleOffset <= 0.13));
  stage.classList.toggle("stackMap", vertical);
  const scale = vertical
    ? 1
    : Math.min(
        1.85,
        Math.max(0.45, fit + scaleOffset + amount * 0.12, amount > 0 ? 0.8 : 0),
      );
  scaleOffset = vertical ? 0 : scale - fit;
  stage.style.zoom = scale;
}
const mapObserver = new ResizeObserver(() => mapZoom());
function observeMap() {
  mapObserver.disconnect();
  if ($(".mapViewport")) mapObserver.observe($(".mapViewport"));
}
function toggleMap() {
  const map = $(".businessGraph");
  if (!map) return;
  const open = map.classList.toggle("largeMap");
  map.querySelector("[data-a=mapExpand]").textContent = open
    ? "收起全图"
    : "放大查看";
  scaleOffset = 0;
  mapZoom();
}
document.addEventListener("keydown", (ev) => {
  if (ev.key === "Escape" && !modal.open && $(".largeMap")) toggleMap();
});
