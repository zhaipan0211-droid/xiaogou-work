function moment(ms) {
  return ms
    ? new Date(ms).toLocaleTimeString("zh-CN", {
        timeZone: "Asia/Shanghai",
        hour12: false,
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      })
    : "—";
}
function timeline(x) {
  if (!x.timeline)
    return `<p>${esc(x.error || (x.start ? "文本接口 · " + moment(x.start) : cnTrace(x)))}</p>`;
  const e = writeStats(x);
  const summary =
    x.mode === "web"
      ? "界面检查"
      : `${x.steps.length} 次工具调用 · 发起写入 ${e.attempts} 次 · 授权拒绝 ${e.rejected} 次 · 已确认写入 ${e.succeeded ?? "未知"} 次${e.unknown ? " · 待核实 " + e.unknown + " 次" : ""}`;
  return `<p>${moment(x.start)} 开始　·　${summary}</p>
 <details><summary>查看运行时间线</summary><small>使用记录中的模型步骤时间，组内按原调用顺序排列。未获授权的调用也计入尝试。写入结果以回查状态为准。</small>
 ${x.timeline.map((step, j) => `<div class="timeRow"><small>${Number.isFinite(step.at) ? "+" + (step.at / 1000).toFixed(2) + "s" : "时间未知"}</small><span>步骤 ${j + 1}　${esc(step.calls.map((name) => toolsCN[name] || name).join(" → ") || "无工具调用")}</span></div>`).join("")}
 <small>证据目录　${esc(x.ref)}</small></details>`;
}
function eventRow(r, x) {
  const q = question(r, x.id),
    f = getFail(x);
  const voted = Object.keys(S.votes).filter((k) =>
    k.startsWith([r.id, x.id, x.j, ""].join("|")),
  ).length;
  return `<button type="button" class="event ${f ? "error" : ""}" data-a="evidence" data-v="${r.id}|${x.id}|${x.j}">
 <small>${x.start ? moment(x.start + x.ms) : "模拟"}</small><span class="eventName"><strong>${x.id}　${esc(q.title)}</strong>${f ? `<small>${esc(f.name)}</small>` : ""}</span>
 <small>第 ${x.j + 1} 轮</small><small>${(x.ms / 1000).toFixed(1)} s</small><span class="verdict">${tag(x.ok ? "通过" : "未过", f ? "bad" : "")}${voted ? "<small>已复评</small>" : ""}</span>${i("right", 14)}</button>`;
}
