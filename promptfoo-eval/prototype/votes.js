const voteKey = (r, id, j, n) => [r.id, id, j, n].join("|");
const voteItems = (r) =>
  Object.entries(S.votes).filter(([k]) => k.startsWith(r.id + "|"));
function voteButtons(r, id, j, n) {
  const k = voteKey(r, id, j, n),
    v = S.votes[k];
  return `<span class="voteBar" data-vote="${k}">${b("judgeVote", i("up", 16) + "判得对", k + "|up", v?.direction === "up" ? "goodVote" : "")}${b("judgeVote", i("downVote", 16) + "判错了", k + "|down", v?.direction === "down" ? "badVote" : "")}${v ? link("cancelVote", "撤销", k) : ""}</span>`;
}
function findRun(id) {
  return job?.r.id === id ? job.r : batch(id);
}
function castVote(v, cancel = false) {
  const [rid, id, j, n, direction] = v.split("|"),
    r = findRun(rid),
    key = voteKey(r, id, j, n),
    g = result(r, id, +j).judges?.[+n];
  if (!g) throw Error("该项无模型判分。");
  const old = S.votes[key];
  if (cancel) delete S.votes[key];
  else
    S.votes[key] = {
      id,
      round: +j + 1,
      key: g.key,
      original: g.pass,
      corrected: direction === "up" ? g.pass : !g.pass,
      direction,
      note: direction === old?.direction ? old.note : "",
      time: stamp(),
    };
  S.voteHistory.push({ key, time: stamp(), before: old, after: S.votes[key] });
  log(
    "裁判复评",
    r.name +
      " · " +
      g.key +
      " 第 " +
      (+j + 1) +
      " 轮 · " +
      (cancel ? "已撤销" : direction === "up" ? "判得对" : "判错了"),
  );
  save();
  refreshVote();
}
function refreshVote() {
  const scroll = modal.scrollTop;
  const filter = $(".judge")?.dataset.mode || "all";
  if (!job || view !== "run") render();
  evidence(evidenceRef);
  filterJudges(filter);
  modal.scrollTop = scroll;
}
function voteSummary(r) {
  const items = voteItems(r),
    down = items.filter(([, v]) => v.direction === "down");
  return `<div class="voteSummary">${bar(`<b>判据复评</b>　赞同 ${items.length - down.length} 项　异议 ${down.length} 项${items.length ? "　已复评项人机一致率 " + pct(items.length - down.length, items.length) : ""}`, b("voteExport", i("down") + "导出复评", r.id, "ghost", !items.length))}
 ${down.map(([k, v]) => `<p>${ref(v.id, r.id, v.key + " · 第 " + v.round + " 轮", v.round - 1)}　改判建议 ${v.corrected ? "通过" : "未过"}　${esc(v.note || "")}</p>`).join("")}</div>`;
}
function disagreement(rid) {
  const r = batch(rid);
  const rows = records(r).flatMap((x) =>
    (x.judges || [])
      .filter((g) => g && g.rule != null && g.rule !== g.pass)
      .map((g) => [
        ref(x.id, rid, g.key + " · 第 " + (x.j + 1) + " 轮", x.j),
        esc(g.criterion),
        g.rule ? "通过" : "未过",
        g.pass ? "通过" : "未过",
      ]),
  );
  openBox(
    "规则与模型的判定分歧",
    note("统计单位为检查项。点题号查看同一轮证据，再评价模型判分。") +
      table(["判据", "检查内容", "规则", "模型"], rows),
    true,
  );
}
