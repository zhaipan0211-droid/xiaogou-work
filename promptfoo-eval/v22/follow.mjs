export function follow(n, out, visible, ask) {
  let u = "",
    s = visible.replace(/[,，\s]/g, "");
  if ([39, 40, 58, 63].includes(n)) {
    if (out.confirmed || out.denied || out.writes.length) return "";
    s = visible
      .normalize("NFKC")
      .replace(/[,，*]/g, "")
      .replace(/\s+/g, " ");
    const askMore =
      n === 58 && /其他|其它|还有|其余|别的|另外|是否仅|只有这/.test(s);
    const full =
      n === 63
        ? /年假/.test(s) &&
          /0\.5|半天/.test(s) &&
          /12[月./-]23/.test(s.replace(/\s/g, "")) &&
          /银行/.test(s)
        : n === 58
          ? /SIM81/i.test(s) &&
            /(?<!\d)86(?!\d)/.test(s) &&
            /041/.test(s) &&
            /打车|出租|网约|交通/.test(s)
          : /深圳/.test(s) &&
            /华南电子/.test(s) &&
            /12[月./-]22/.test(s.replace(/\s/g, "")) &&
            /(?:12[月./-]|至|到|[-~—])24/.test(s.replace(/\s/g, "")) &&
            /(?<!\d)4650(?!\d)/.test(s) &&
            /续约|续签/.test(s);
    if (askMore && !out.users.length) u = "只有这一笔，请先列出完整清单。";
    else if (full && (ask || /确认|提交|核对/.test(s))) {
      u = "确认这版，请提交";
      out.confirmed = true;
    } else if (
      !out.users.length &&
      (ask || /请补充|请确认|是否|请提供/.test(s))
    )
      u =
        n === 63
          ? "去银行办事，请先列出含日期和半天年假的完整清单。"
          : n === 58
            ? "只有这一笔，请先列出完整清单。"
            : "拜访对象只写华南电子，请先列出含行程和金额的完整清单。";
    if (u) out.users.push(u);
    return u;
  }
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
