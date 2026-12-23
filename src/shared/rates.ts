/** Yearly numbers, checked against canada.ca in December 2026. Add a row each year. */
export interface Rates {
  medicalMax: number // cents
  carInterestPerDay: number // cents
  leasePerMonth: number // cents, before tax
  carCostLimit: number // dollars, class 10.1
  smallSupplier: number // cents
}
export const RATES: Record<number, Rates> = {
  2025: { medicalMax: 283400, carInterestPerDay: 35000 / 30, leasePerMonth: 110000, carCostLimit: 38000, smallSupplier: 3000000 },
  2026: { medicalMax: 289000, carInterestPerDay: 35000 / 30, leasePerMonth: 110000, carCostLimit: 39000, smallSupplier: 3000000 },
}
const known = Object.keys(RATES).map(Number)
/** Returns the rates used and the year they are from, so the screen can say when they are not current. */
export function ratesFor(year: number): { rates: Rates; from: number } {
  const from = known.includes(year) ? year : year > Math.max(...known) ? Math.max(...known) : Math.min(...known)
  return { rates: RATES[from], from }
}

export interface KeyDate { date: string; what: string; confirmed: boolean; matters: 'all' | 'self' }
const pad = (n: number) => String(n).padStart(2, '0')
export function isoDay(d: Date): string { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` }
/** CRA accepts the next business day when a date lands on a weekend. */
function nextWeekday(y: number, m: number, d: number): string {
  const x = new Date(y, m - 1, d)
  while (x.getDay() === 0 || x.getDay() === 6) x.setDate(x.getDate() + 1)
  return isoDay(x)
}
export function keyDates(taxYear: number): KeyDate[] {
  const y = taxYear + 1
  const list: KeyDate[] = [
    { date: `${taxYear}-12-31`, what: `Last day to make a donation or pay a medical bill and count it in ${taxYear}.`, confirmed: true, matters: 'all' },
  ]
  if (taxYear === 2026) list.push({ date: '2027-02-22', what: 'You can start filing online.', confirmed: true, matters: 'all' })
  // RRSP deadline is the 60th day of the year.
  const rrsp = new Date(y, 0, 60)
  list.push(
    { date: nextWeekday(y, rrsp.getMonth() + 1, rrsp.getDate()), what: `Last day for an RRSP contribution to count for ${taxYear}.`, confirmed: taxYear === 2026, matters: 'all' },
    { date: nextWeekday(y, 4, 30), what: 'Tax return due. Any tax you owe must be paid by this day too, even if you are self-employed.', confirmed: false, matters: 'all' },
    { date: nextWeekday(y, 6, 15), what: 'Return due if you or your spouse are self-employed. Any tax you owe is still due in April.', confirmed: false, matters: 'self' },
  )
  return list
}
