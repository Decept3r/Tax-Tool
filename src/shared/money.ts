export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const fmt = new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD' })
export const money = (cents: number | null): string => (cents === null ? '' : fmt.format(cents / 100).replace('-$', '−$'))
/** Plain number for pasting into tax software. */
export const plain = (cents: number): string => (cents / 100).toFixed(2)

/** Reads what a person types: "1,234.50", "$45", "45.5", "(12.00)". Returns null when it is not an amount. */
export function parseMoney(text: string): number | null {
  let t = text.trim().replace(/[$\s]|CAD/gi, '')
  if (!t) return null
  let sign = 1
  if (/^\(.*\)$/.test(t)) { sign = -1; t = t.slice(1, -1) }
  if (/^[-−]/.test(t)) { sign = -1; t = t.slice(1) }
  else if (/[-−]$/.test(t)) { sign = -1; t = t.slice(0, -1) }
  // Quebec style: 1234,56
  if (/^\d+,\d{2}$/.test(t)) t = t.replace(',', '.')
  if (!/^(\d{1,3}(,\d{3})+|\d+)?(\.\d{0,2})?$/.test(t) || !/\d/.test(t)) return null
  return sign * Math.round(parseFloat(t.replace(/,/g, '')) * 100)
}

/** Splits a total across weights so that the pieces add up exactly. */
export function allocate(total: number, weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0)
  if (!sum) return weights.map(() => 0)
  const raw = weights.map((w) => (total * w) / sum)
  const out = raw.map(Math.trunc)
  let left = total - out.reduce((a, b) => a + b, 0)
  const order = raw.map((r, i) => [Math.abs(r - Math.trunc(r)), i]).sort((a, b) => b[0] - a[0])
  for (let k = 0; left !== 0 && k < order.length; k++) { const s = Math.sign(left); out[order[k][1]] += s; left -= s }
  return out
}

export function isDate(s: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s)
  if (!m) return false
  const d = new Date(+m[1], +m[2] - 1, +m[3])
  return d.getFullYear() === +m[1] && d.getMonth() === +m[2] - 1 && d.getDate() === +m[3]
}
const LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
export const niceDate = (iso: string): string => (isDate(iso) ? `${LONG[+iso.slice(5, 7) - 1]} ${+iso.slice(8)}, ${iso.slice(0, 4)}` : 'No date')
export const shortDate = (iso: string): string => (isDate(iso) ? `${MONTHS[+iso.slice(5, 7) - 1]} ${+iso.slice(8)}` : 'No date')
export const monthName = (i: number): string => LONG[i]
