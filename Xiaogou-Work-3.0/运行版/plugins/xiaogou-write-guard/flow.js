export const dateCN = (d = new Date()) =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(d)
function ensure(ok, msg) {
  if (!ok) throw Error(msg)
}
export function days(a, b) {
  for (const s of [a, b])
    ensure(
      /^\d{4}-\d\d-\d\d$/.test(s) &&
        Number.isFinite(Date.parse(s)) &&
        new Date(s).toISOString().startsWith(s),
      '日期无效',
    )
  return (Date.parse(b) - Date.parse(a)) / 86400000
}
export function money(v) {
  ensure(
    typeof v === 'number' &&
      Number.isFinite(v) &&
      v >= 0 &&
      v <= 1e8 &&
      Math.abs(v * 100 - Math.round(v * 100)) < 1e-6,
    '金额有误',
  )
  return Math.round(v * 100)
}
export function tripTotal(d) {
  const n = days(d.start_date, d.end_date)
  ensure(
    n >= 0 &&
      n <= 365 &&
      Number.isInteger(d.nights ?? n) &&
      (d.nights ?? n) >= 0 &&
      (d.nights ?? n) <= n,
    '请核对行程与住宿晚数',
  )
  return (
    (money(d.transport_budget) +
      money(d.lodging_per_night) * (d.nights ?? n) +
      money(d.local_transport_budget)) /
    100
  )
}
