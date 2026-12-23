import { heading, headingsFor, UNSURE } from './headings'
import { allocate, isDate } from './money'
import { ratesFor } from './rates'
import { emptyHome, emptyYear, type Activity, type Library, type Profile, type Receipt, type YearInfo } from './types'

/** Months 0-11, plus slot 12 for RRSP contributions made early the next year. */
export type Months = number[]
const zero = (): Months => Array(13).fill(0)
const add = (m: Months, i: number, v: number) => { m[i] += v }
const sum = (m: number[]) => m.reduce((a, b) => a + b, 0)

export interface Line {
  id: string
  line: string
  name: string
  months: Months
  /** The figure that belongs on the form, in cents. */
  total: number
  /** Meals only: the amount before the 50% rule, because some software asks for that instead. */
  beforeLimit?: number
  count: number
  note?: string
  calculated?: boolean
}
export interface CarResult { pool: number; parking: number; share: number; businessKm: number; totalKm: number; claim: number; byHeading: { name: string; amount: number }[]; warnings: string[]; ready: boolean }
export interface HomeResult { pool: number; share: number; available: number; limit: number; claim: number; carryOut: number; byHeading: { name: string; amount: number }[]; warnings: string[]; ready: boolean }
export interface FormSummary {
  key: string
  kind: 'business' | 'rental' | 'personal'
  title: string
  formName: string
  lines: Line[]
  goods: Line[]
  capital: Receipt[]
  income: number
  incomeMonths: Months
  goodsTotal: number
  expenseTotal: number
  expenseMonths: Months
  /** T776 line 9949. */
  personalPortion: number
  net: number
  car?: CarResult
  home?: HomeResult
  /** GST/HST that may be claimed back on the GST/HST return. */
  itc: number
  /** QST that may be claimed back, for Quebec registrants. */
  qst: number
  /** GST/HST collected from customers. */
  gstCollected: number
}
export interface YearSummary { year: number; forms: FormSummary[]; waiting: { count: number; amount: number }; counted: number }

/** RRSP contributions in the first 60 days of a year belong to the year before. */
function rrspYear(iso: string): number {
  const y = +iso.slice(0, 4)
  const day = Math.round((Date.UTC(y, +iso.slice(5, 7) - 1, +iso.slice(8)) - Date.UTC(y, 0, 0)) / 864e5)
  return day <= 60 ? y - 1 : y
}
export function taxYearOf(r: Pick<Receipt, 'date' | 'heading'>): number | null {
  if (!isDate(r.date)) return null
  return r.heading === 'p-rrsp' ? rrspYear(r.date) : +r.date.slice(0, 4)
}
const slot = (r: Receipt, year: number) => (+r.date.slice(0, 4) > year ? 12 : +r.date.slice(5, 7) - 1)

/** Things that must be fixed before a receipt can be counted. */
export function blockers(r: Receipt, profile: Profile): string[] {
  const out: string[] = []
  if (heading(r.heading)?.group === 'aside') return out
  if (r.total === null) out.push('Type in the total.')
  if (!isDate(r.date)) out.push('Type in the date.')
  if (r.currency && r.currency !== 'CAD') out.push(`This receipt is in ${r.currency}. Type in the Canadian dollar amount from your card statement, then change the currency to CAD.`)
  const h = heading(r.heading)
  if (!h) out.push('Choose a heading.')
  else if (h.form !== 'personal' && !profile.activities.some((a) => a.id === r.belongsTo && a.kind === h.form)) out.push('Choose what this was for.')
  else if (h.form !== 'personal' && h.group !== 'car' && h.group !== 'home' && r.sharePct <= 0) out.push(h.form === 'business' ? 'Enter the share used for work. If none of it was, choose Personal.' : 'Enter the share used for the rental. If none of it was, choose Personal.')
  return out
}
export const counts = (r: Receipt, profile: Profile): boolean => r.status === 'ok' && blockers(r, profile).length === 0

/** Net cost after money back, share and GST/HST credits. Rental lines keep the full cost. */
export function claimOf(r: Receipt, profile: Profile): { claim: number; beforeLimit: number; itc: number; qst: number } {
  const h = heading(r.heading)!
  const paid = (r.total ?? 0) - r.reimbursed
  if (h.form !== 'business') return { claim: paid, beforeLimit: paid, itc: 0, qst: 0 }
  const pooled = h.group === 'car' || h.group === 'home'
  const share = pooled ? 1 : r.sharePct / 100
  const regular = profile.gstMode === 'regular'
  const gst = regular ? r.gst : 0, qst = regular && profile.province === 'QC' ? r.pst : 0
  // Equipment used more than half for the business gets the whole credit, otherwise none (RC4022).
  if (h.group === 'capital') { const all = r.sharePct > 50 ? 1 : 0; const cost = paid - (gst + qst) * all; return { claim: cost, beforeLimit: cost, itc: gst * all, qst: qst * all } }
  const base = (paid - gst - qst) * share
  const limit = h.id === 'b-meals' ? 0.5 : 1
  return { claim: Math.round(base * limit), beforeLimit: Math.round(base), itc: Math.round(gst * share * limit), qst: Math.round(qst * share * limit) }
}

export function summarize(lib: Library, year: number): YearSummary {
  const p = lib.profile
  const info: YearInfo = lib.years[year] ?? emptyYear()
  const inYear = lib.receipts.filter((r) => taxYearOf(r) === year)
  const good = inYear.filter((r) => counts(r, p) && heading(r.heading)!.group !== 'aside')
  const waiting = lib.receipts.filter((r) => !counts(r, p) && (taxYearOf(r) === year || taxYearOf(r) === null))
  const forms: FormSummary[] = []

  for (const a of p.activities) forms.push(a.kind === 'business'
    ? business(a, good, lib, year, info)
    : rental(a, good, lib, year))

  const personalReceipts = good.filter((r) => heading(r.heading)!.form === 'personal')
  if (p.personal || personalReceipts.length) {
    const lines = simpleLines('personal', 'main', personalReceipts, p, year)
    for (const l of lines) { if (l.id === 'p-medical') l.note = 'Only the part above a set limit helps you. See Extra claims.'; if (l.id === 'p-medicalother') l.note = 'Your tax software works out the allowed part for each person.' }
    const expenseMonths = zero(); lines.forEach((l) => l.months.forEach((v, i) => add(expenseMonths, i, v)))
    forms.push({ key: 'personal', kind: 'personal', title: 'Personal', formName: 'Main tax return (T1)', lines, goods: [], capital: [], income: 0, incomeMonths: zero(), goodsTotal: 0, expenseTotal: sum(expenseMonths), expenseMonths, personalPortion: 0, net: 0, itc: 0, qst: 0, gstCollected: 0 })
  }
  return { year, forms, waiting: { count: waiting.length, amount: waiting.reduce((s, r) => s + (r.currency === 'CAD' || !r.currency ? r.total ?? 0 : 0), 0) }, counted: good.length }
}

function simpleLines(form: 'business' | 'rental' | 'personal', group: 'main' | 'goods', list: Receipt[], p: Profile, year: number): Line[] {
  const out: Line[] = []
  for (const h of headingsFor(form)) {
    if (h.group !== group) continue
    const mine = list.filter((r) => r.heading === h.id)
    if (!mine.length) continue
    const months = zero(); let before = 0
    for (const r of mine) { const c = claimOf(r, p); add(months, slot(r, year), c.claim); before += c.beforeLimit }
    const line: Line = { id: h.id, line: h.line, name: h.name, months, total: sum(months), count: mine.length }
    if (h.id === 'b-meals') { line.beforeLimit = before; line.note = 'Half of what you spent, which is the usual limit.' }
    out.push(line)
  }
  return out
}

function incomeOf(lib: Library, a: Activity, year: number): { total: number; months: Months; gst: number } {
  const months = zero(); let gst = 0
  for (const i of lib.income) if (i.activityId === a.id && isDate(i.date) && +i.date.slice(0, 4) === year) { add(months, +i.date.slice(5, 7) - 1, i.amount); gst += i.gst }
  return { total: sum(months), months, gst }
}

function pool(list: Receipt[], group: 'car' | 'home', p: Profile, year: number) {
  const mine = list.filter((r) => heading(r.heading)!.group === group)
  const rows = headingsFor('business').filter((h) => h.group === group).map((h) => {
    const months = zero(); let itc = 0, qst = 0
    const own = mine.filter((r) => r.heading === h.id)
    for (const r of own) { const c = claimOf(r, p); add(months, slot(r, year), c.claim); itc += c.itc; qst += c.qst }
    return { id: h.id, name: h.name.replace(/^(Car|Home): /, ''), months, amount: sum(months), itc, qst, count: own.length }
  })
  return { rows, count: mine.length }
}

export function carWorkKm(info: YearInfo, year: number, activityId: string): number {
  const trips = info.car.trips.filter((t) => t.activityId === activityId && isDate(t.date) && +t.date.slice(0, 4) === year)
  return trips.length ? Math.round(trips.reduce((s, t) => s + t.km, 0) * 10) / 10 : info.car.workKm[activityId] ?? 0
}

function business(a: Activity, good: Receipt[], lib: Library, year: number, info: YearInfo): FormSummary {
  const p = lib.profile
  const { rates } = ratesFor(year)
  const mine = good.filter((r) => r.belongsTo === a.id && heading(r.heading)!.form === 'business')
  const lines = simpleLines('business', 'main', mine, p, year)
  const goods = simpleLines('business', 'goods', mine, p, year)
  const inc = incomeOf(lib, a, year)
  const direct = mine.filter((r) => ['main', 'goods', 'capital'].includes(heading(r.heading)!.group)).map((r) => claimOf(r, p))
  let itc = direct.reduce((s, c) => s + c.itc, 0), qst = direct.reduce((s, c) => s + c.qst, 0)
  const stock = info.stock[a.id]
  if (stock?.open) { const months = zero(); months[0] = stock.open; goods.unshift({ id: 'stock-open', line: '8300', name: 'Opening inventory', months, total: stock.open, count: 0, calculated: true, note: 'Stock you had on January 1.' }) }
  if (stock?.close) { const months = zero(); months[11] = -stock.close; goods.push({ id: 'stock-close', line: '8500', name: 'Closing inventory', months, total: -stock.close, count: 0, calculated: true, note: 'Stock not sold by December 31. It comes off your costs.' }) }
  const bizReceipts = good.filter((r) => heading(r.heading)!.form === 'business')

  // The car's running costs are shared by every business that uses it. Parking belongs to the business it was for.
  let car: CarResult | undefined
  {
    const parkingRow = pool(mine, 'car', p, year).rows.find((r) => r.id === 'b-car-parking')!
    const others = pool(bizReceipts, 'car', p, year).rows.filter((r) => r.id !== 'b-car-parking')
    const rows = [...others, parkingRow], count = rows.reduce((s, r) => s + r.count, 0)
    const businessKm = carWorkKm(info, year, a.id)
    const allKm = p.activities.filter((x) => x.kind === 'business').reduce((s, x) => s + carWorkKm(info, year, x.id), 0)
    const totalKm = info.car.totalKm
    const warnings: string[] = []
    const interest = others.find((r) => r.id === 'b-car-interest')!
    const cap = Math.round(rates.carInterestPerDay * 365)
    if (interest.amount > cap) {
      warnings.push('Car loan interest is over the yearly limit, so only the limit is counted.')
      interest.months = allocate(cap, interest.months); interest.amount = cap
    }
    if (interest.amount > 0) warnings.push('If you bought the car before 2024, the limit on loan interest is a bit lower. Your tax software works it out.')
    if (others.find((r) => r.id === 'b-car-lease')!.amount > rates.leasePerMonth * 12) warnings.push('Your lease may be over the CRA’s monthly limit. Use the lease worksheet in your tax software for the final figure.')
    if (allKm > totalKm && totalKm > 0) warnings.push('Work km is higher than total km. Please check both numbers.')
    const share = totalKm > 0 ? businessKm / Math.max(totalKm, allKm) : 0
    const poolMonths = zero(); others.forEach((r) => r.months.forEach((v, i) => add(poolMonths, i, v)))
    const carPool = sum(poolMonths)
    const shared = Math.round(carPool * share)
    const months = allocate(shared, poolMonths).map((v, i) => v + parkingRow.months[i])
    const ready = share > 0
    car = { pool: carPool, parking: parkingRow.amount, share, businessKm, totalKm, claim: shared + parkingRow.amount, byHeading: rows.filter((r) => r.count).map((r) => ({ name: r.name, amount: r.amount })), warnings, ready }
    itc += Math.round(others.reduce((s, r) => s + r.itc, 0) * share) + parkingRow.itc
    qst += Math.round(others.reduce((s, r) => s + r.qst, 0) * share) + parkingRow.qst
    if (count && (ready || parkingRow.count || p.activities.filter((x) => x.kind === 'business').length === 1)) lines.push({ id: 'car', line: '9281', name: 'Motor vehicle expenses (not including CCA)', months, total: car.claim, count, calculated: true, note: ready ? `${(share * 100).toFixed(1)}% of car costs, plus business parking.` : 'Enter your kilometres under Extra claims to count car costs.' })
  }

  const goodsTotal = goods.reduce((s, l) => s + l.total, 0)
  const before = inc.total - goodsTotal - lines.reduce((s, l) => s + l.total, 0)

  let home: HomeResult | undefined
  {
    const { rows, count } = pool(bizReceipts, 'home', p, year)
    const h = info.homes[a.id] ?? emptyHome()
    const big = mine.some((r) => r.heading === 'b-capital')
    const months = zero(); rows.forEach((r) => r.months.forEach((v, i) => add(months, i, v)))
    const homePool = sum(months)
    const okToClaim = h.qualifies === 'principal' || (h.qualifies === 'clients' && h.onlyForWork)
    let share = h.homeArea > 0 ? Math.min(1, h.officeArea / h.homeArea) : 0
    if (!h.onlyForWork) share *= Math.min(1, h.hoursPerDay / 24) * Math.min(1, h.daysPerWeek / 7)
    if (!okToClaim) share = 0
    const available = Math.round(homePool * share) + (okToClaim ? h.carryForward : 0)
    const limit = Math.max(0, before - h.cca)
    const claim = Math.min(available, limit)
    const warnings: string[] = []
    if (h.homeArea > 0 && h.officeArea > h.homeArea) warnings.push('The work space is bigger than the whole home. Please check both sizes.')
    if (available > limit) warnings.push(inc.total === 0
      ? 'Add your business income first. Home office costs can only be claimed against business profit.'
      : 'Home office costs can’t be more than your business profit. The rest carries forward to next year.')
    if (okToClaim && big && !h.cca) warnings.push('You have big purchases. If your tax software claims capital cost allowance (CCA) on them this year, enter that amount above, because it lowers this limit.')
    const ready = share > 0
    home = { pool: homePool, share, available, limit, claim, carryOut: available - claim, byHeading: rows.filter((r) => r.count).map((r) => ({ name: r.name, amount: r.amount })), warnings, ready }
    itc += Math.round(rows.reduce((s, r) => s + r.itc, 0) * share)
    qst += Math.round(rows.reduce((s, r) => s + r.qst, 0) * share)
    if (claim || (count && (ready || p.activities.filter((x) => x.kind === 'business').length === 1))) {
      const spread = homePool ? allocate(claim, months) : zero()
      if (!homePool) spread[11] = claim
      lines.push({ id: 'home', line: '9945', name: 'Business-use-of-home expenses', months: spread, total: claim, count, calculated: true, note: ready ? `${(share * 100).toFixed(1)}% of home costs, up to your business profit.` : 'Answer the home office questions under Extra claims to count home costs.' })
    }
  }

  const expenseMonths = zero(); lines.forEach((l) => l.months.forEach((v, i) => add(expenseMonths, i, v)))
  const expenseTotal = lines.reduce((s, l) => s + l.total, 0)
  return {
    key: a.id, kind: 'business', title: a.name, formName: 'Form T2125', lines, goods,
    capital: mine.filter((r) => r.heading === 'b-capital'), income: inc.total, incomeMonths: inc.months, goodsTotal,
    expenseTotal, expenseMonths, personalPortion: 0, net: inc.total - goodsTotal - expenseTotal, car, home, itc, qst, gstCollected: inc.gst,
  }
}

function rental(a: Activity, good: Receipt[], lib: Library, year: number): FormSummary {
  const p = lib.profile
  const mine = good.filter((r) => r.belongsTo === a.id && heading(r.heading)!.form === 'rental')
  const lines = simpleLines('rental', 'main', mine, p, year)
  const inc = incomeOf(lib, a, year)
  const expenseMonths = zero(); lines.forEach((l) => l.months.forEach((v, i) => add(expenseMonths, i, v)))
  const expenseTotal = sum(expenseMonths)
  const personalPortion = mine.filter((r) => heading(r.heading)!.group === 'main').reduce((s, r) => s + Math.round(claimOf(r, p).claim * (1 - r.sharePct / 100)), 0)
  return {
    key: a.id, kind: 'rental', title: a.name, formName: 'Form T776', lines, goods: [], capital: mine.filter((r) => r.heading === 'r-capital'),
    income: inc.total, incomeMonths: inc.months, goodsTotal: 0, expenseTotal, expenseMonths, personalPortion, net: inc.total - expenseTotal + personalPortion, itc: 0, qst: 0, gstCollected: inc.gst,
  }
}

// ---- medical window -------------------------------------------------------
export interface MedicalResult { start: string; end: string; paid: number; threshold: number; claim: number; calendarClaim: number; count: number; usesMax: boolean }
const shift = (iso: string, years: number, days: number) => {
  const d = new Date(Date.UTC(+iso.slice(0, 4) + years, +iso.slice(5, 7) - 1, +iso.slice(8) + days))
  return d.toISOString().slice(0, 10)
}
const medicalList = (lib: Library) => lib.receipts.filter((r) => r.heading === 'p-medical' && !r.claimedBefore && counts(r, lib.profile))
/** The receipts behind line 33099, which can include some from the year before. */
export function medicalReceipts(lib: Library, year: number): Receipt[] {
  const m = bestMedical(lib, year)
  return medicalList(lib).filter((r) => r.date >= m.start && r.date <= m.end).sort((a, b) => a.date.localeCompare(b.date))
}
/** Best 12-month period ending in the tax year for line 33099. */
export function bestMedical(lib: Library, year: number): MedicalResult {
  const list = medicalList(lib)
  const { rates } = ratesFor(year)
  const net = lib.years[year]?.netIncome ?? 0
  const usesMax = net <= 0
  const threshold = usesMax ? rates.medicalMax : Math.min(Math.round(net * 0.03), rates.medicalMax)
  const at = (end: string): MedicalResult => {
    const start = shift(end, -1, 1)
    const inside = list.filter((r) => r.date >= start && r.date <= end)
    const paid = inside.reduce((s, r) => s + (r.total ?? 0) - r.reimbursed, 0)
    return { start, end, paid, threshold, claim: Math.max(0, paid - threshold), calendarClaim: 0, count: inside.length, usesMax }
  }
  const calendar = at(`${year}-12-31`)
  // Sliding any window back to its last receipt, or to January 1, never loses anything, so these are the only end dates to try.
  let best = calendar; const first = at(`${year}-01-01`); if (first.paid > best.paid) best = first
  for (const d of new Set(list.filter((r) => +r.date.slice(0, 4) === year).map((r) => r.date))) { const x = at(d); if (x.paid > best.paid) best = x }
  return { ...best, calendarClaim: calendar.claim }
}

// ---- vendors, duplicates, gaps --------------------------------------------
export function vendorKey(name: string): string {
  return name.toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/['’`.]/g, '').replace(/[^A-Z&]+/g, ' ')
    .replace(/\b(INC|LTD|LTEE|LIMITED|CORP|CORPORATION|CO|COMPANY|STORE|CANADA|THE)\b/g, ' ').replace(/\s+/g, ' ').trim()
}
const sameVendor = (a: string, b: string) => { const x = vendorKey(a), y = vendorKey(b); return !x || !y || x === y || x.includes(y) || y.includes(x) }
export function findDuplicate(r: Receipt, all: Receipt[]): Receipt | undefined {
  if (r.total === null || !isDate(r.date)) return undefined
  return all.find((o) => o.id !== r.id && o.total === r.total && o.date === r.date && sameVendor(o.vendor, r.vendor))
}

export interface Gap { vendor: string; months: number[] }
/** Bills that show up most months but are missing in a few. */
export function findGaps(lib: Library, year: number, today: string): Gap[] {
  const last = +today.slice(0, 4) > year ? 11 : +today.slice(0, 4) === year ? +today.slice(5, 7) - 2 : -1
  const groups = new Map<string, Receipt[]>()
  for (const r of lib.receipts) {
    const h = heading(r.heading)
    if (taxYearOf(r) !== year || !h || h.group === 'aside' || h.group === 'capital') continue
    const k = vendorKey(r.vendor); if (k) groups.set(k, [...(groups.get(k) ?? []), r])
  }
  const out: Gap[] = []
  for (const list of groups.values()) {
    const seen = new Set(list.map((r) => +r.date.slice(5, 7) - 1))
    if (seen.size < 4 || list.length / seen.size > 1.5) continue
    const months: number[] = []
    for (let m = 0; m <= last; m++) if (!seen.has(m)) months.push(m)
    if (months.length && months.length <= seen.size) out.push({ vendor: list[0].vendor, months })
  }
  return out.sort((a, b) => a.vendor.localeCompare(b.vendor))
}

/** Gentle reminders about what the CRA may ask for. None of these stop a receipt from counting. */
export function tips(r: Receipt, p: Profile): string[] {
  const h = heading(r.heading); const out: string[] = []
  if (!h || h.group === 'aside') return out
  if (h.form !== 'personal' && !r.description.trim()) out.push('Add a few words about what you bought. The CRA asks for this when the receipt doesn’t say.')
  if (h.form === 'business' && p.gstMode === 'regular' && (r.total ?? 0) >= 10000 && r.gst > 0 && !r.gstNumber) out.push('To claim back GST/HST on $100 or more, the receipt needs the seller’s GST/HST number.')
  if (h.id === 'b-meals' && !r.note.trim()) out.push('Write down who you met and why, in the note.')
  if (h.id.startsWith('p-medical')) {
    if (!r.patient.trim()) out.push('Write down who this was for.')
    if (!r.reimbursed) out.push('Did insurance pay any of this back? If so, enter that amount.')
  }
  if (h.id === 'p-childcare') out.push('If you paid a person and not a daycare, the CRA wants their SIN on the receipt. Keep that on paper. Don’t type it here.')
  if (h.id === 'p-donations') out.push('Check that this is an official donation receipt with a charity registration number.')
  if (h.id === 'p-employment') out.push('You usually need a signed T2200 form from your employer.')
  return out
}

/** Purchases that may need to be claimed over several years. $500 is a prompt to check, not a CRA rule. */
export function maybeCapital(r: Pick<Receipt, 'total' | 'description' | 'vendor' | 'heading'>): boolean {
  const h = heading(r.heading)
  if (!h || h.form === 'personal' || h.group !== 'main') return false
  if (!['office', 'supplies', 'repairs', 'other'].some((x) => h.id.endsWith(`-${x}`))) return false
  const lasting = /\b(laptop|computer|monitor|printer|desk|chair|sofa|furniture|fridge|refrigerator|stove|washer|dryer|dishwasher|furnace|roof|windows?|camera|ipad|tablet|macbook|iphone|phone|saw|drill|compressor|mower|machine)\b/i.test(r.description)
  return (r.total ?? 0) >= 50000 || (lasting && (r.total ?? 0) >= 20000)
}
export const isUnsure = (id: string) => id === UNSURE || !heading(id)
