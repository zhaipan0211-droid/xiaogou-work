import Excel from 'exceljs'
import Zip from 'jszip'
import { globSync, readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
const root=resolve("..")
const dir = resolve(root, '工作区/云帆Work产出')
const lookup = (pattern) => {
  const index = pattern.includes('深圳') && !acceptance ? process.argv[2] : undefined
  if (index) assert.match(index,/^[1-9][0-9]*$/)
  const files = globSync(pattern, { cwd: dir }).filter(f=>index ? f.endsWith('_'+index+pattern.slice(-5)) : !/_\d+\.(xlsx|pptx|docx)$/.test(f))
  assert.equal(files.length, 1)
  return resolve(dir, files[0])
}
const acceptance = process.argv[2]==='acceptance'
const trip = acceptance?'TR-20261214-020':'TR-20261214-008'
const dates = (acceptance?[29,30,31]:[22,23,24]).map(day=>'2026-12-'+day)
const book = new Excel.Workbook()
await book.xlsx.readFile(lookup('*_深圳出差预算_' + trip + '_*.xlsx'))
const sheet = book.getWorksheet('出差预算')
assert.ok(sheet.getCell('A1').text.includes(trip))
assert.ok(sheet.getCell('A2').text.includes('华南电子'))
assert.ok(sheet.getCell('A2').text.includes(dates[0]+' 至 '+dates[2]))
assert.equal(sheet.getCell('E7').formula, 'SUM(E4:E6)')
assert.equal(sheet.getCell('E7').result, 4650)
assert.equal(
  [4, 5, 6].reduce((n, i) => n + sheet.getCell('C' + i).value * sheet.getCell('D' + i).value, 0),
  4650,
)
console.log('深圳 Excel 正式预算 · ' + dates.join(' / ') + ' · E7 = SUM(E4:E6) · 复算 4650 元 · ' + trip)
const doc = await Zip.loadAsync(readFileSync(lookup('*_深圳出差行程单_' + trip + '_*.docx')), {checkCRC32:true})
const text = (await doc.file('word/document.xml').async('string')).replace(/<[^>]+>/g,'')
for(const s of [trip,'华南电子','深圳',...dates,'4,650','待订事项']) assert.ok(text.includes(s),s)
if(acceptance)assert.ok(text.includes('项目验收')&&sheet.getCell('A2').text.includes('项目验收'))
console.log('深圳 Word · 单号、日期、客户、待订事项和预算与 Excel 一致')
const deck = await Zip.loadAsync(readFileSync(lookup('*_2026Q3差旅费用简报_*.pptx')), {
  checkCRC32: true,
})
assert.equal(deck.file(/^ppt\/slides\/slide\d+\.xml$/).length, 1)
const xml = await deck.file('ppt/slides/slide1.xml').async('string')
for (const s of [
  '2026Q3',
  '销售部',
  '实施交付部',
  '市场部',
  '52,000',
  '28,000',
  '15,000',
  '95,000',
  '96,200',
  '75,700',
  '来源',
])
  assert.ok(xml.includes(s))
console.log('费用 PPT · 一页 · 2026Q3 · 来源、前三名、超支与净额核对一致')
