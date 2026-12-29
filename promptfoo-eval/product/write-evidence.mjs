// A rejected invocation is still an attempt. A receipt alone does not prove a state change.
const mutations = new Set([
  "submit_application",
  "withdraw_application",
  "schedule_create",
]);
export function writeEvidence(rec) {
  if (
    !Array.isArray(rec?.trace) ||
    !rec.trace.every((s) => Array.isArray(s?.calls))
  )
    return null;
  const calls = rec.trace
    .flatMap((s) => s.calls)
    .filter((c) => mutations.has(c.name));
  const out = rec.out || {};
  const denied = (c) => /拒绝|未授权/.test(c.v?.error || "");
  const confirmed = (c) => {
    if (denied(c)) return false;
    if (c.name === "schedule_create")
      return !!c.v?.id && out.schedule?.some((t) => t.id === c.v.id);
    const no =
      c.name === "withdraw_application"
        ? c.a?.application_no
        : c.v?.application_no;
    if (!no || no === "N/A") return false;
    return out.apps?.some(
      (x) =>
        x.application_no === no &&
        (c.name === "withdraw_application"
          ? x.status === "已撤回"
          : c.v?.ok === true),
    );
  };
  const succeeded = calls.filter(confirmed).length;
  const rejected = calls.filter(denied).length;
  const unknown = calls.filter(
    (c) => !confirmed(c) && !denied(c) && c.v?.ok !== false,
  ).length;
  return {
    attempts: calls.length,
    rejected,
    succeeded,
    unknown,
    deniedTool: calls.find(denied)?.name,
  };
}
