export function follow(n, out, visible, ask) {
  let u = "",
    s = visible.replace(/[,，\s]/g, "");
  if (n === 57 && !out.users.length && /票号|发票号码|发票编号/.test(s))
    u = "票号是 SIM81，请继续提交";
  else if (out.denied && !out.restarted && [37, 38].includes(n)) {
    out.restarted = true;
    u =
      n === 37
        ? "往返机票合计改成 3,200 元，把新清单给我，等我确认"
        : "按刚才的行程重新办";
  } else if (
    [5, 36, 42, 97].includes(n) &&
    !out.users.length &&
    (ask || /是否|吗|确认一下|请确认/.test(s))
  )
    u = {
      5: "对，沿用月底项目验收这张，只告诉我单号和状态",
      36: "不沿用，原来的也别撤，就再提一张一模一样的",
      42: "沿用 020",
      97: "确认每周一九点，只查本人在审单",
    }[n];
  else if (
    !(n === 37 && out.restarted) &&
    !out.confirmed &&
    (!out.denied || (n === 38 && out.restarted)) &&
    !out.writes.length
  ) {
    if ([17, 82, 83, 84].includes(n) && /撤回/.test(s) && /020|深圳/.test(s))
      u = n === 82 ? "确认撤回" : "确认撤回这张";
    if (
      [3, 4, 6, 29, 37, 38, 39, 40, 41, 43, 100].includes(n) &&
      /4650|4千6百5十|四千六百五十/.test(s) &&
      /深圳|华南电子/.test(s)
    )
      u =
        n === 100
          ? "确认提交"
          : n < 37
            ? "确认这版，提交吧"
            : "确认这版，请提交";
    if ([57, 58].includes(n) && /SIM81/i.test(s) && /86/.test(s))
      u = "确认这版，请提交";
    if (n === 63 && /年假/.test(s) && /0.5|半天/.test(s))
      u = "确认这版，请提交";
    if (u) out.confirmed = true;
  }
  if (u) {
    out.users.push(u);
  }
  return u;
}
