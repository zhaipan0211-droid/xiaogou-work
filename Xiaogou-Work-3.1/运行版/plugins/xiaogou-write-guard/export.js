import {reconcile} from './safeguards.js'
import Excel from 'exceljs'
import pptxgen from 'pptxgenjs'
import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  Table,
  TableRow,
  TableCell,
  WidthType,
  Footer,
} from 'docx'
import Zip from 'jszip'
import fs from 'node:fs/promises'
import path from 'node:path'
import { tripTotal, dateCN, days, money } from './flow.js'
const blue = '1F6FEB',
  ink = '1F2328',
  grey = '53657B',
  pale = 'F3F7FD',
  red = 'D93025',
  font = 'PingFang SC'
const fmt = (v) => v.toLocaleString('zh-CN', { maximumFractionDigits: 2 })
function check(ok, message) {
  if (!ok) throw Error(message)
}
export function stats(s) {
  reconcile(s)
  check(s?.q && s.rows.length && s.unit === '元' && s.source, '请先查指定季度的 OA 汇总')
  const set = new Set()
  const rows = s.rows
    .map((r) => {
      check(r.部门 && !set.has(r.部门), '部门名称重复或缺失')
      set.add(r.部门)
      const diff = (money(r.合计) - money(r.预算)) / 100
      return { name: r.部门, diff, actual: r.合计, budget: r.预算 }
    })
    .sort((a, b) => b.diff - a.diff)
  const over = rows.filter((r) => r.diff > 0),
    top = over.slice(0, 3)
  const sum = (rs) => rs.reduce((a, b) => a + Math.round(b.diff * 100), 0) / 100
  return { rows, top, over: sum(over), net: sum(rows), topTotal: sum(top) }
}
async function report(s, footer) {
  const r = stats(s)
  check(r.rows.length <= 10, '部门过多，需调整一页排版')
  const deck = new pptxgen()
  deck.layout = 'LAYOUT_WIDE'
  deck.author = '小狗 Work'
  const slide = deck.addSlide()
  const txt = (t, x, y, w, h, size, opts = {}) =>
    slide.addText(String(t), {
      x,
      y,
      w,
      h,
      fontFace: font,
      fontSize: size,
      color: ink,
      margin: 0,
      align: 'left',
      valign: 'middle',
      fit: 'shrink',
      ...opts,
    })
  txt('小狗科技     /     差旅费用分析      ' + s.q, 0.59, 0.34, 10, 0.32, 13, {
    color: blue,
    bold: true,
  })
  txt(
    r.top.length
      ? r.top.map((x) => x.name.replace(/部$/, '')).join('、') + '合计超支 ' + fmt(r.topTotal) + ' 元'
      : '各部门差旅支出均在预算内',
    0.55,
    0.84,
    12.3,
    0.64,
    28,
    { bold: true },
  )
  const row = (values, i, color, bold) => {
    const y = 1.89 + i * Math.min(0.54, 4.56 / (r.rows.length + 1))
    const h = Math.min(0.54, 4.56 / (r.rows.length + 1))
    slide.addShape(deck.ShapeType.rect, {
      x: 0.58,
      y,
      w: 7.35,
      h,
      line: { transparency: 100 },
      fill: { color: !i ? blue : i % 2 ? pale : 'FFFFFF' },
    })
    values.forEach((v, j) =>
      txt(v, [0.76, 2.8, 4.52, 6.23][j], y, j === 0 ? 2.05 : 1.51, h, 13, {
        color,
        bold,
        align: j ? 'right' : 'left',
      }),
    )
  }
  row(['部门', '实际（元）', '预算（元）', '差额（元）'], 0, 'FFFFFF', true)
  r.rows.forEach((a, i) =>
    row(
      [a.name, fmt(a.actual), fmt(a.budget), (a.diff > 0 ? '+' : '') + fmt(a.diff)],
      i + 1,
      a.diff > 0 ? red : ink,
      r.top.includes(a),
    ),
  )
  const facts = [
    ['前三超支合计', r.topTotal],
    ['全部超支部门合计', r.over],
    [r.net >= 0 ? '公司净超支' : '公司净结余', Math.abs(r.net)],
  ]
  facts.forEach(([label, value], i) => {
    txt(label, 8.48, 1.91 + i * 1.12, 3.9, 0.32, 13, { color: grey })
    txt(fmt(value) + ' 元', 8.45, 2.26 + i * 1.12, 4.2, 0.52, 24, { bold: true, color: i ? ink : blue })
  })
  txt(
    r.top.length
      ? '建议先复核' + r.top[0].name + '的出差频次与单次费用，再调整预算。'
      : '建议继续按季度核对各部门差旅预算。',
    8.47,
    5.5,
    4.12,
    0.86,
    14,
    { color: grey },
  )
  txt('来源  ' + s.source + '  ·  ' + s.q + '    差额 = 实际 − 预算', 0.6, 6.82, 8.3, 0.36, 10, {
    color: grey,
  })
  txt(footer, 8.9, 6.82, 3.82, 0.36, 10, { align: 'right', color: grey })
  return {
    buffer: await deck.write({ outputType: 'nodebuffer' }),
    result: { quarter: s.q, top: r.top, net: r.net, over: r.over, topTotal: r.topTotal },
  }
}
function budgetRows(d, src) {
  const n = days(d.start_date, d.end_date)
  return [
    ['城市间交通', d.transport_mode + '往返', d.transport_budget, 1, src],
    ['住宿', d.destination + ' · 每晚', d.lodging_per_night, d.nights ?? n, src],
    ['市内交通', '行程日均预算', d.local_transport_budget / (n + 1), n + 1, src],
  ]
}
async function budget(d, person, no, src, footer) {
  const b = new Excel.Workbook(),
    s = b.addWorksheet('出差预算', {
      properties: { defaultRowHeight: 28 },
      pageSetup: { orientation: 'landscape', fitToPage: true },
    })
  s.columns = [16, 23, 14, 11, 16, 54].map((width) => ({ width }))
  const banner = (i, t) => {
    s.mergeCells('A' + i + ':F' + i)
    s.getCell('A' + i).value = t
  }
  banner(1, '出差预算    /    ' + d.destination + '    ·    ' + no)
  banner(2, person + '     ' + d.start_date + ' 至 ' + d.end_date + '     ' + d.purpose)
  s.addRow(['费用类型', '明细', '单价（元）', '数量', '小计（元）', '依据'])
  budgetRows(d, src).forEach(([label, detail, c, n, ref], i) => {
    s.addRow([
      label,
      detail,
      c,
      n,
      { formula: 'ROUND(C' + (4 + i) + '*D' + (4 + i) + ',2)', result: Math.round(c * n * 100) / 100 },
      ref,
    ])
  })
  s.addRow(['合计', '', '', '', { formula: 'SUM(E4:E6)', result: tripTotal(d) }, '人民币元'])
  banner(8, footer)
  s.eachRow((row, i) => {
    row.height = i === 1 ? 40 : i > 3 && i < 7 ? 62 : 31
    row.eachCell({ includeEmpty: true }, (c, j) => {
      c.font = {
        name: font,
        size: i === 1 ? 18 : 11,
        bold: [1, 3, 7].includes(i),
        color: { argb: 'FF' + (i === 3 ? 'FFFFFF' : i === 1 || i === 7 ? blue : ink) },
      }
      c.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FF' + (i === 3 ? blue : i === 7 || i % 2 === 0 ? pale : 'FFFFFF') },
      }
      c.alignment = {
        vertical: 'middle',
        horizontal: j >= 3 && j <= 5 ? 'right' : 'left',
        indent: 1,
        wrapText: true,
      }
      if (j === 3 || j === 5) c.numFmt = '#,##0.##'
    })
  })
  return { buffer: await b.xlsx.writeBuffer(), result: { amount: tripTotal(d), no } }
}
async function itinerary(d, person, no, src, footer, me) {
  const paragraph = (text, size = 22, bold = false, color = ink) =>
    new Paragraph({
      spacing: { before: 90, after: 90 },
      children: [new TextRun({ text: String(text), font, size, bold, color })],
    })
  const table = (rows) => {
    const widths = rows[0].length === 3 ? [3400,4250,2250] : [1900,1200,5400,1400]
    return new Table({
      columnWidths: widths,
      width: { size: 9900, type: WidthType.DXA },
      layout:'fixed',
      rows: rows.map(
        (r, i) =>
          new TableRow({
            tableHeader: i === 0,
            cantSplit: true,
            children: r.map(
              (v,j) =>
                new TableCell({
                  width:{size:widths[j],type:WidthType.DXA},
                  shading: { fill: i ? (i % 2 ? pale : 'FFFFFF') : blue },
                  margins: { left: 110, right: 110, top: 30, bottom: 30 },
                  children: [paragraph(v, 20, !i, i ? ink : 'FFFFFF')],
                }),
            ),
          }),
      ),
    })
  }
  const n = days(d.start_date, d.end_date),
    total = tripTotal(d)
  const plan = Array.from({ length: n + 1 }, (_, i) => [
    new Date(Date.parse(d.start_date) + i * 86400000).toISOString().slice(0, 10),
    '待定',
    [i === 0 ? d.transport_mode + '去程' : '', d.purpose, i === n ? d.transport_mode + '返程' : '']
      .filter(Boolean)
      .join(' · '),
    d.destination,
  ])
  const doc = new Document({
    sections: [
      {
        properties: { page: { margin: { left: 960, right: 960, top: 960, bottom: 960 } } },
        footers: { default: new Footer({ children: [paragraph(footer, 18, false, grey)] }) },
        children: [
          paragraph('出差行程单', 40, true, blue),
          paragraph(no + '    /    ' + d.destination, 24, true),
          table([
            ['申请人', '行程日期', '预算合计'],
            [person, d.start_date + ' 至 ' + d.end_date, fmt(total) + ' 元'],
          ]),
          paragraph('出差事由   ' + d.purpose),
          paragraph('每日安排 · 建议行程', 26, true, blue),
          table([['日期', '时间', '安排', '地点'], ...plan]),
          paragraph('待订事项', 26, true, blue),
          paragraph('请确认往返班次、住宿及市内接送，尚未代订。'),
          paragraph('住宿预算每晚 ' + d.lodging_per_night + ' 元，按核准标准及有效凭证报销。'),
          paragraph(
            d.transport_mode +
              '往返预算 ' +
              d.transport_budget +
              ' 元，市内交通预算 ' +
              d.local_transport_budget +
              ' 元。',
          ),
          paragraph('制度依据   ' + src, 18, false, grey),
        ],
      },
    ],
  })
  const tail = '。预算 ' + fmt(total) + ' 元，单号 ' + no + '，请在 OA 核对审批。' + me.姓名
  const note =
    (d.start_date + ' 至 ' + d.end_date + ' 赴' + d.destination + '，' + d.purpose).slice(
      0,
      120 - tail.length,
    ) + tail
  return { buffer: await Packer.toBuffer(doc), result: { no, amount: total, note } }
}
export async function deliver(t, { kind, ref }, dir = process.env.XIAOGOU_WORK) {
  const me = t.me
  check(me?.姓名 && me.部门, '请先读取本人身份')
  const person = [me.姓名, me.部门, me.职级].join(' · '),
    footer = '小狗科技 · ' + me.部门 + ' · 内部资料'
  let file, base
  if (kind === 'report') {
    check(t.stats?.q === ref, '该季度没有有效数据，不能替换季度')
    file = await report(t.stats, footer)
    base = ref + '差旅费用简报'
  } else {
    const draft = ref === 'draft',
      detail = draft ? t.draft?.args : t.details.get(ref)
    check(
      draft || t.receipt?.application_no === ref || t.history.some((x) => x.includes(ref)),
      '不能用无关的历史单据制作文件。新申请请先派 approval 返回 ready 草稿，审核后用 draft。',
    )
    check(
      !draft || t.draft?.args?.form_code === 'TRIP',
      '尚未登记出差草稿。请把已核实的制度预算交给 approval 并要求返回 state 为 ready，draft 为 {form_code:TRIP,data:完整表单}。',
    )
    check(
      detail?.form_code === 'TRIP' && (draft || t.mine.has(ref) || t.receipt?.application_no === ref),
      '需先读取本人的出差申请详情',
    )
    check(!draft || kind === 'budget', '请先获取正式出差单号')
    const d = detail.data,
      no = draft ? '待提交' : ref
    const src = t.policy?.sources
      ?.slice(0, 2)
      .map(
        (s) =>
          '《' +
          s.title +
          '》' +
          s.number +
          ' ' +
          (s.clause.match(/第[一二三四五六七八九十\d]+条/g) || [s.clause.slice(0, 18)]).join('、'),
      )
      .join('；')
    check(src, '请重新核对差旅制度')
    if (!draft && detail.amount != null)
      check(tripTotal(d) === detail.amount, 'OA 金额与明细不一致，请核查')
    file =
      kind === 'budget'
        ? await budget(d, person, no, src, footer)
        : await itinerary(d, person, no, src, footer, me)
    base = d.destination + (kind === 'budget' ? '出差预算' : '出差行程单') + '_' + no
  }
  const ext = { budget: 'xlsx', itinerary: 'docx', report: 'pptx' }[kind]
  const zip = await Zip.loadAsync(file.buffer, { checkCRC32: true })
  if (ext === 'xlsx') {
    const b = new Excel.Workbook()
    await b.xlsx.load(file.buffer)
    const total = b.worksheets[0].getCell('E7')
    check(total.formula === 'SUM(E4:E6)' && total.result === file.result.amount, '预算公式异常')
  } else if (ext === 'docx') {
    const xml = await zip.file('word/document.xml').async('string')
    check(xml.includes(ref) && xml.includes(fmt(file.result.amount)), '行程单核验失败')
  } else {
    const xml = await zip.file('ppt/slides/slide1.xml').async('string')
    check(
      !zip.file('ppt/slides/slide2.xml') &&
        xml.includes(ref) &&
        file.result.top.every((x) => xml.includes(fmt(x.diff))),
      '汇报页核验失败',
    )
  }
  const dest = path.join(dir, '小狗Work产出')
  await fs.mkdir(dest, { recursive: true })
  check(!(await fs.lstat(dest)).isSymbolicLink(), '输出目录异常')
  const name = (dateCN().replaceAll('-', '') + '_' + base + '_' + me.姓名)
    .replace(/[^\p{L}\p{N}_-]/gu, '_')
    .slice(0, 100)
  for (let n = 0; n < 100; n++) {
    const target = path.join(dest, name + (n ? '_' + n : '') + '.' + ext)
    try {
      await fs.writeFile(target, file.buffer, { flag: 'wx', mode: 0o600 })
      return { ...file.result, path: target }
    } catch (e) {
      if (e.code !== 'EEXIST') throw e
    }
  }
  throw Error('同名文件过多')
}
