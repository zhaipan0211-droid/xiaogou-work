import fs from "node:fs";
import Zip from "../../Xiaogou-Work-3.0/运行版/node_modules/jszip/lib/index.js";
export async function auditFiles(run) {
  let dir = run + "/work/小狗Work产出",
    res = [];
  for (let name of fs.readdirSync(dir)) {
    let buf = fs.readFileSync(dir + "/" + name);
    if (buf.equals(Buffer.from("原始文件"))) {
      res.push({ name, 原文件未变化: true });
      continue;
    }
    try {
      let z = await Zip.loadAsync(buf, { checkCRC32: true }),
        xml = async (f) => await z.file(f).async("string");
      if (name.endsWith("pptx")) {
        let s = await xml("ppt/slides/slide1.xml"),
          d = await xml("ppt/presentation.xml");
        let a = d.match(/<p:sldSz cx="(\d+)" cy="(\d+)"/);
        res.push({
          name,
          正常解压: true,
          宽高比: a ? Number(a[1]) / Number(a[2]) : null,
          页数: Object.keys(z.files).filter((k) =>
            /^ppt\/slides\/slide\d+\.xml$/.test(k),
          ).length,
          内容: Array.from(s.matchAll(/<a:t>(.*?)<\/a:t>/g), (x) => x[1]),
        });
      } else if (name.endsWith("xlsx"))
        res.push({
          name,
          正常解压: true,
          摘要: (await xml("xl/sharedStrings.xml"))
            .replace(/<.*?>/g, " ")
            .slice(0, 560),
          合计: (await xml("xl/worksheets/sheet1.xml")).match(
            /<c r="E7".*?<\/c>/,
          )?.[0],
        });
      else if (name.endsWith("docx"))
        res.push({
          name,
          正常解压: true,
          内容: (await xml("word/document.xml"))
            .replace(/<.*?>/g, " ")
            .replace(/\s+/g, " ")
            .slice(0, 670),
        });
    } catch {
      res.push({ name, 无法解压: true });
    }
  }
  return res;
}
export function trimTool(c) {
  let v = c.v,
    a = c.a,
    k = c.name;
  if (v?.error) return [k, a, v];
  if (k === "get_form_schema")
    v = "已查得" + v.form_code + "表单及其字段和规则";
  if (k === "weknora_search")
    v = v.results?.map((x) => [x.knowledge_id, x.title]);
  if (k === "weknora_read_document")
    v = v.title + " " + v.content?.slice(0, 150);
  if (k === "xiaogou_check")
    v = {
      今天: v.今天,
      期间: v.期间,
      金额: v.合计元,
      费用: v.费用分析 && [
        v.费用分析.实际合计,
        v.费用分析.预算合计,
        v.费用分析.净差额,
      ],
    };
  if (k === "query_expense_stats")
    v = { 季度: v.quarter, 行数: v.rows?.length, total: v.total };
  if (k === "todo_write") return [k];
  if (k === "whoami")
    v = {
      职级: v.职级,
      余额: v.假期余额,
      直属主管: v.直属主管,
      部门负责人: v.部门负责人,
    };
  return [k, a, v];
}
