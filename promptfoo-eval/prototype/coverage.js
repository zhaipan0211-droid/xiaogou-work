const sceneStats = (s, si) =>
  s.flow.map((f, fi) => {
    const d = draft(),
      newCases =
        d.step < 2 && !d.easy
          ? []
          : d.cases.filter((c) => c.si === si && c.fi === fi);
    const kept = newCases.filter(
        (c) =>
          c.decision === "keep" &&
          (d.step < 4 || !c.skip) &&
          (!d.easy || (d.step >= 2 && !c.skip)),
      ),
      waiting = newCases.filter(
        (c) => (!c.decision || (d.easy && d.step < 2)) && !c.branch,
      );
    const bound = f.bound || [],
      count = bound.length + kept.filter((c) => !c.branch).length;
    return { f, fi, count, bound, newCases, kept, waiting };
  });
let binding, links;
function nodeDialog(v) {
  const [si, fi] = v.split(":").map(Number),
    s = chosen()[si],
    n = sceneStats(s, si)[fi];
  const exception = v.endsWith(":exception");
  n.newCases = n.newCases.filter((c) => !!c.branch === exception);
  if (exception) n.bound = n.f.exceptions || [];
  binding = { si, fi, n, exception };
  links = new Set(n.bound);
  openBox(
    (exception ? "条件分支" : "节点 " + (fi + 1)) + " · " + esc(n.f.name),
    `<p>${esc(exception ? branchAt(s, n.f).join(" → ") : n.f.rule)}</p>${draft().step === 1 ? link("nodeEdit", "编辑节点与分支", si + ":" + fi) : ""}
 ${n.newCases.length ? `<h4>本次设计</h4>${n.newCases.map((q) => bar(`<p>${esc(q.title)}</p>`, tag(q.decision === "keep" ? (q.skip ? "暂存" : "保留") : q.decision === "drop" ? "已排除" : "待决定", "gray") + (draft().step === 2 ? link("focusCase", "查看", draft().cases.indexOf(q)) : ""))).join("")}` : ""}
 <h4>关联评测集库 · ${esc(n.f.boundVer || latest())}</h4>
 ${draft().step < 3 ? `<p class="muted">从题库选择实际覆盖该节点的用例。关联仅标记覆盖关系，不会重新入集。</p><input id="nodeSearch" placeholder="搜索题号或关键词"><div id="nodeCases"></div><div class="line end">${b("bind", "保存覆盖关系", "", "primary")}</div>` : n.bound.map((id) => `<p>${esc(id + " " + source(n.f.boundVer, id).title)}</p>`).join("") || blank("未关联已有题")}`,
  );
  if ($("#nodeCases")) nodeCandidates();
}
function nodeCandidates() {
  const { si, n } = binding,
    s = chosen()[si],
    term = $("#nodeSearch").value.trim().toLowerCase();
  const matches = all(n.f.boundVer || latest()).filter((q) =>
    [q.id, q.title, q.scene, q.prompt, ...q.checks]
      .join(" ")
      .toLowerCase()
      .includes(term),
  );
  const priority = (q) =>
    links.has(q.id)
      ? 5
      : q.id === template(s)?.[2]
        ? 3
        : q.scene === s.name
          ? 2
          : 0;
  matches.sort((a, b) => priority(b) - priority(a));
  $("#nodeCases").innerHTML =
    matches
      .map(
        (q) =>
          `<details><summary><label><input type="checkbox" data-bind="${q.id}" ${links.has(q.id) ? "checked" : ""}> ${esc(q.id + " · " + q.title)}</label>　${esc(q.scene)}</summary>${caseInfo(q)}</details>`,
      )
      .join("") || blank("没有匹配的题目。");
}
function bind() {
  const f = binding.n.f;
  f[binding.exception ? "exceptions" : "bound"] = [...links];
  f.boundVer ||= latest();
  const expanded = !!$(".largeMap"),
    opened = $(".mapFold")?.open;
  save();
  modal.close();
  render();
  if (opened && $(".mapFold")) $(".mapFold").open = true;
  if (expanded) toggleMap();
}
