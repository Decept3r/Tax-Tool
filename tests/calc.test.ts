import { describe, expect, it } from 'vitest'
import { bestMedical, findDuplicate, findGaps, summarize, taxYearOf, vendorKey } from '../src/shared/calc'
import { HEADINGS } from '../src/shared/headings'
import { fromClaude, byHand, fromText, learn, blankReceipt, recall, untouched, type RawReceipt } from '../src/shared/ingest'
import { allocate, isDate, parseMoney } from '../src/shared/money'
import { guessHeading, readDate, readText } from '../src/shared/offline'
import { keyDates } from '../src/shared/rates'
import { copyRows, letterHtml, safeName, summaryHtml } from '../src/shared/report'
import { emptyHome, emptyLibrary, emptyYear, type Library, type Receipt } from '../src/shared/types'

const lib = (over: Partial<Library['profile']> = {}): Library => {
  const l = emptyLibrary()
  l.profile = { ...l.profile, setupDone: true, activities: [{ id: 'biz', kind: 'business', name: 'Hair by Ann', about: '' }, { id: 'flat', kind: 'rental', name: 'Elm St', about: '' }], ...over }
  return l
}
const rec = (o: Partial<Receipt>): Receipt => blankReceipt({ status: 'ok', date: '2026-03-10', vendor: 'X', belongsTo: 'biz', heading: 'b-office', total: 1000, ...o })
const biz = (l: Library, y = 2026) => summarize(l, y).forms.find((f) => f.key === 'biz')!
const line = (l: Library, id: string) => biz(l).lines.find((x) => x.id === id)!
const income = (l: Library, cents: number) => l.income.push({ id: 'i', date: '2026-01-05', payer: 'A', amount: cents, gst: 0, activityId: 'biz' })

describe('totals', () => {
  it('adds by month and year', () => {
    const l = lib(); l.receipts = [rec({ total: 1010 }), rec({ total: 2020 }), rec({ total: 500, date: '2026-12-31' }), rec({ total: 999, date: '2025-12-31' })]
    const o = line(l, 'b-office')
    expect(o.months[2]).toBe(3030); expect(o.months[11]).toBe(500); expect(o.total).toBe(3530)
    expect(biz(l, 2025).lines[0].total).toBe(999)
  })
  it('leaves out anything not confirmed, unreadable, foreign or personal', () => {
    const l = lib(); l.receipts = [rec({ status: 'check' }), rec({ total: null }), rec({ currency: 'USD' }), rec({ heading: 'p-none', belongsTo: 'personal' }), rec({ total: 700 }), rec({ date: '' })]
    const s = summarize(l, 2026)
    expect(biz(l).expenseTotal).toBe(700); expect(s.counted).toBe(1); expect(s.waiting.count).toBe(4)
  })
  it('halves meals and keeps the full amount', () => {
    const l = lib(); l.receipts = [rec({ heading: 'b-meals', total: 8000 })]
    expect(line(l, 'b-meals')).toMatchObject({ total: 4000, beforeLimit: 8000 })
  })
  it('applies share and money back', () => {
    const l = lib(); l.receipts = [rec({ total: 10000, sharePct: 60 }), rec({ total: 5000, reimbursed: 2000 })]
    expect(biz(l).expenseTotal).toBe(9000)
  })
  it('takes GST off only for regular registrants', () => {
    const r = [rec({ total: 11300, gst: 1300 }), rec({ heading: 'b-meals', total: 11300, gst: 1300 })]
    const a = lib({ gstMode: 'regular' }); a.receipts = r
    expect(biz(a).expenseTotal).toBe(10000 + 5000); expect(biz(a).itc).toBe(1300 + 650)
    const q = lib({ gstMode: 'quick' }); q.receipts = r
    expect(biz(q).expenseTotal).toBe(11300 + 5650); expect(biz(q).itc).toBe(0)
  })
  it('keeps full rental costs and puts the personal part on its own line', () => {
    const l = lib(); l.receipts = [rec({ belongsTo: 'flat', heading: 'r-insurance', total: 10000, sharePct: 75 })]
    const f = summarize(l, 2026).forms.find((x) => x.key === 'flat')!
    expect(f.expenseTotal).toBe(10000); expect(f.personalPortion).toBe(2500); expect(f.net).toBe(-7500)
  })
  it('lists big purchases without adding them to expenses', () => {
    const l = lib(); l.receipts = [rec({ heading: 'b-capital', total: 150000 })]
    expect(biz(l).expenseTotal).toBe(0); expect(biz(l).capital).toHaveLength(1)
  })
  it('does not count a receipt whose business was removed', () => {
    const l = lib(); l.receipts = [rec({ belongsTo: 'gone' })]
    expect(summarize(l, 2026).waiting.count).toBe(1)
  })
})

describe('car', () => {
  const setup = () => { const l = lib(); l.years[2026] = emptyYear(); l.receipts = [rec({ heading: 'b-car-fuel', total: 100001 }), rec({ heading: 'b-car-repairs', total: 50000, date: '2026-07-01' }), rec({ heading: 'b-car-parking', total: 2000 })]; return l }
  it('uses km share and counts parking in full; months add up', () => {
    const l = setup(); l.years[2026].car = { totalKm: 20000, workKm: { biz: 5000 }, trips: [] }
    const c = line(l, 'car')
    expect(c.total).toBe(Math.round(150001 * 0.25) + 2000); expect(c.months.reduce((a, b) => a + b, 0)).toBe(c.total)
  })
  it('prefers the trip list, and only this year’s trips', () => {
    const l = setup(); l.years[2026].car = { totalKm: 1000, workKm: { biz: 900 }, trips: [{ id: '1', activityId: 'biz', date: '2026-02-01', where: '', why: '', km: 100 }, { id: '2', activityId: 'biz', date: '2025-02-01', where: '', why: '', km: 500 }] }
    expect(biz(l).car!.share).toBe(0.1)
  })
  it('counts only parking until km are entered, and never more than 100%', () => {
    const l = setup(); expect(line(l, 'car').total).toBe(2000)
    l.years[2026].car = { totalKm: 10, workKm: { biz: 50 }, trips: [] }
    expect(biz(l).car!.share).toBe(1); expect(biz(l).car!.warnings.length).toBeGreaterThan(0)
  })
  it('caps loan interest', () => {
    const l = lib(); l.years[2026] = emptyYear(); l.years[2026].car = { totalKm: 1, workKm: { biz: 1 }, trips: [] }
    l.receipts = [rec({ heading: 'b-car-interest', total: 900000 })]
    expect(line(l, 'car').total).toBe(Math.round((35000 / 30) * 365))
  })
})

describe('home office', () => {
  const setup = (inc: number) => { const l = lib(); l.years[2026] = emptyYear(); l.years[2026].homes.biz = { ...emptyHome(), officeArea: 100, homeArea: 1000, qualifies: 'principal' }; l.receipts = [rec({ heading: 'b-home-heat', total: 200000 })]; if (inc) income(l, inc); return l }
  it('uses the area share', () => { expect(line(setup(1000000), 'home').total).toBe(20000) })
  it('uses hours and days for a shared room', () => {
    const l = setup(1000000); Object.assign(l.years[2026].homes.biz, { onlyForWork: false, hoursPerDay: 12, daysPerWeek: 7 })
    expect(line(l, 'home').total).toBe(10000)
  })
  it('cannot make or grow a loss, and carries the rest forward', () => {
    const h = biz(setup(5000)).home!; expect(h.claim).toBe(5000); expect(h.carryOut).toBe(15000)
    expect(biz(setup(0)).home!.claim).toBe(0)
  })
  it('needs a qualifying use', () => {
    const l = setup(1000000); l.years[2026].homes.biz.qualifies = 'neither'; expect(line(l, 'home').total).toBe(0)
    Object.assign(l.years[2026].homes.biz, { qualifies: 'clients', onlyForWork: false, hoursPerDay: 8, daysPerWeek: 5 }); expect(line(l, 'home').total).toBe(0)
  })
  it('uses last year’s carry-forward even with no bills', () => {
    const l = setup(1000000); l.receipts = []; l.years[2026].homes.biz.carryForward = 700
    const x = line(l, 'home'); expect(x.total).toBe(700); expect(x.months.reduce((a, b) => a + b, 0)).toBe(700)
  })
})

describe('medical', () => {
  const m = (date: string, total: number, o: Partial<Receipt> = {}) => rec({ heading: 'p-medical', belongsTo: 'personal', date, total, ...o })
  it('finds the best 12 months and takes off the threshold', () => {
    const l = lib(); l.years[2026] = { ...emptyYear(), netIncome: 5000000 }
    l.receipts = [m('2025-10-01', 200000), m('2026-02-01', 100000), m('2026-09-30', 50000), m('2026-11-01', 10000)]
    const r = bestMedical(l, 2026)
    expect(r.threshold).toBe(150000); expect(r.paid).toBe(350000); expect(r.end).toBe('2026-09-30'); expect(r.start).toBe('2025-10-01'); expect(r.claim).toBe(200000); expect(r.calendarClaim).toBe(10000)
  })
  it('puts the best 12 months on the copy sheet and in the CRA letter', () => {
    const l = lib(); l.receipts = [m('2025-10-01', 200000, { vendor: 'Dentist A' }), m('2026-09-30', 50000), m('2026-11-01', 10000)]
    const f = summarize(l, 2026).forms.find((x) => x.key === 'personal')!
    expect(copyRows(f, l, 2026)[0]).toMatchObject({ line: '33099', amount: 250000 })
    expect(letterHtml(l, 2026, 'p-medical', () => '')).toContain('Dentist A')
  })
  it('never spans more than 12 months, and skips used and repaid costs', () => {
    const l = lib(); l.receipts = [m('2025-09-29', 30000), m('2026-09-29', 100000, { reimbursed: 60000 }), m('2026-01-01', 5000, { claimedBefore: true })]
    expect(bestMedical(l, 2026)).toMatchObject({ paid: 40000, claim: 0, threshold: 289000 })
  })
})

describe('helpers', () => {
  it('reads typed money', () => {
    for (const [a, b] of [['$1,234.50', 123450], ['45', 4500], ['12,34', 1234], ['(5.00)', -500], ['-3.1', -310], ['.5', 50], ['abc', null], ['1.2.3', null], ['', null], ['12,3', null]] as const) expect(parseMoney(a), a).toBe(b)
  })
  it('splits exactly', () => { for (const t of [100, 101, -7, 0, 33333]) expect(allocate(t, [1, 1, 1, 0]).reduce((a, b) => a + b, 0)).toBe(t); expect(allocate(5, [0, 0])).toEqual([0, 0]) })
  it('checks dates', () => { expect(isDate('2026-02-29')).toBe(false); expect(isDate('2024-02-29')).toBe(true) })
  it('puts early-year RRSP contributions in the year before', () => {
    expect(taxYearOf({ date: '2027-03-01', heading: 'p-rrsp' })).toBe(2026); expect(taxYearOf({ date: '2027-03-02', heading: 'p-rrsp' })).toBe(2027); expect(taxYearOf({ date: '2028-02-29', heading: 'p-rrsp' })).toBe(2027); expect(taxYearOf({ date: '2028-03-01', heading: 'p-rrsp' })).toBe(2028)
    const l = lib(); l.receipts = [rec({ heading: 'p-rrsp', belongsTo: 'personal', date: '2027-02-01' })]
    expect(summarize(l, 2026).forms.find((f) => f.key === 'personal')!.lines[0].months[12]).toBe(1000)
  })
  it('has 2026 dates', () => expect(keyDates(2026).map((d) => d.date)).toEqual(['2026-12-31', '2027-02-22', '2027-03-01', '2027-04-30', '2027-06-15']))
  it('has unique heading ids', () => expect(new Set(HEADINGS.map((h) => h.id)).size).toBe(HEADINGS.length))
  it('finds duplicates and gaps', () => {
    const a = rec({ vendor: 'STAPLES #123' }), b = rec({ vendor: 'Staples Canada Inc.' })
    expect(vendorKey(a.vendor)).toBe('STAPLES'); expect(findDuplicate(b, [a, b])).toBe(a); expect(findDuplicate(rec({ total: 1 }), [a])).toBeUndefined()
    const l = lib(); l.receipts = [1, 2, 3, 5, 6, 7, 9].map((n) => rec({ vendor: 'Rogers', date: `2026-0${n}-15` }))
    expect(findGaps(l, 2026, '2026-10-05')).toEqual([{ vendor: 'Rogers', months: [3, 7] }]); expect(findGaps(l, 2026, '2027-01-05')[0].months).toEqual([3, 7, 9, 10, 11])
  })
})

describe('sorting what was read', () => {
  const file = { id: 'f', name: 'a.pdf', ext: 'pdf', hash: '', pageCount: 3, state: 'done' as const, error: '', addedAt: '' }
  const raw = (o: Partial<RawReceipt> = {}): RawReceipt => ({ pages: [1], vendor: 'Staples', date: '2026-03-01', total: 45.2, gst_hst: 5.2, pst_qst: null, gst_number: null, currency: 'CAD', description: 'printer paper', belongs_to: 'biz', heading: 'b-office', patient: null, lasting_purchase: false, amount_clear: true, date_clear: true, heading_clear: true, question: null, ...o })
  const one = (o: Partial<RawReceipt>, l = lib()) => fromClaude([raw(o)], file, l, '2026-12-22')[0]
  it('accepts a clear receipt', () => expect(one({})).toMatchObject({ status: 'ok', total: 4520, gst: 520, heading: 'b-office', belongsTo: 'biz' }))
  it.each([[{ total: null }], [{ date: null }], [{ date: '2026-13-40' }], [{ date: '2027-05-01' }], [{ currency: 'USD' }], [{ heading: 'unsure' }], [{ heading_clear: false }], [{ amount_clear: false }], [{ lasting_purchase: true }], [{ gst_hst: 20 }], [{ heading: 'b-utilities' }]])('asks for a look: %j', (o) => expect(one(o).status).toBe('check'))
  it('flags the same receipt twice in one scan', () => expect(fromClaude([raw(), raw()], file, lib(), '2026-12-22').map((r) => r.status)).toEqual(['ok', 'check']))
  it('fixes a mismatched owner and bad page numbers', () => expect(one({ belongs_to: 'flat', pages: [9] })).toMatchObject({ belongsTo: 'biz', pages: [1] }))
  it('remembers a shop until answers differ', () => {
    const l = lib(); l.vendors = learn(l, rec({ vendor: 'Rogers', heading: 'b-utilities', sharePct: 40 }))
    expect(one({ vendor: 'ROGERS', heading: 'unsure', heading_clear: false }, l)).toMatchObject({ status: 'ok', heading: 'b-utilities', sharePct: 40 })
    l.vendors = learn(l, rec({ vendor: 'Rogers', heading: 'b-office' })); expect(one({ vendor: 'ROGERS', heading: 'unsure' }, l).status).toBe('check')
  })
  it('keeps slips but never counts them', () => { const l = lib(); l.receipts = [one({ heading: 'p-slip', belongs_to: 'personal', total: null, date: null })]; expect(l.receipts[0].status).toBe('ok'); expect(summarize(l, 2026).waiting.count).toBe(0) })
  it('always asks a person to check plain-text reading', () => {
    const r = fromText(['STAPLES #88\n123 Main St\nDate: 2026-04-02\nPaper 40.00\nSubtotal 40.00\nHST 5.20\nTOTAL $45.20\nHST # 123456789 RT0001'], file, lib(), '2026-12-22')[0]
    expect(r).toMatchObject({ status: 'check', vendor: 'STAPLES #88', date: '2026-04-02', total: 4520, gst: 520, gstNumber: '123456789 RT0001', heading: 'b-office' })
  })
})

describe('plain text reading', () => {
  const T = '2026-12-22'
  it('reads dates', () => {
    for (const [a, b] of [['Mar 4, 2026', '2026-03-04'], ['04-MAR-26', '2026-03-04'], ['25/03/2026', '2026-03-25'], ['2026/03/25', '2026-03-25'], ['99/99/2026', ''], ['2031-01-01', '']]) expect(readDate(a, T).date, a).toBe(b)
    expect(readDate('03/04/2026', T).unclear).toBe(true); expect(readDate('04/04/2026', T).unclear).toBe(false)
  })
  it('is not fooled by subtotals, savings or tax totals', () => {
    expect(readText('SHOP NAME\nSUBTOTAL 10.00\nTOTAL TAX 1.30\nTOTAL 11.30\nTOTAL SAVINGS 5.00', T).total).toBe(1130)
    expect(readText('CAFE ROUGE\nTOTAL\n$ 1,204.50', T).total).toBe(120450)
  })
  it('sorts by profile', () => {
    expect(guessHeading('PETRO-CANADA fuel', lib().profile)).toEqual({ heading: 'b-car-fuel', belongsTo: 'biz' })
    expect(guessHeading('Shoppers Drug Mart', lib().profile)?.heading).toBe('p-medical')
    expect(guessHeading('PETRO-CANADA', lib({ activities: [] }).profile)).toBeNull()
  })
})

describe('reports', () => {
  it('escapes what was typed and makes safe file names', () => {
    const l = lib(); l.receipts = [rec({ vendor: '<img src=x>', heading: 'b-capital', total: 90000 })]
    expect(summaryHtml(l, 2026, '2026-12-22')).not.toContain('<img src=x>')
    expect(safeName('a/b\\c:d*? .')).toBe('a b c d'); expect(safeName('...')).toBe('Untitled')
  })
})

describe('found in review', () => {
  const file = { id: 'f', name: 'a.pdf', ext: 'pdf', hash: '', pageCount: 3, state: 'done' as const, error: '', addedAt: '' }
  const raw = (o: Partial<RawReceipt>): RawReceipt => ({ pages: [1], vendor: 'Costco', date: '2026-03-01', total: 226, gst_hst: 0, pst_qst: null, gst_number: null, currency: 'CAD', description: 'groceries', belongs_to: 'personal', heading: 'p-none', patient: null, lasting_purchase: false, amount_clear: true, date_clear: true, heading_clear: true, question: null, ...o })
  it('asks when a known shop is clearly used for something else', () => {
    const l = lib(); l.vendors = learn(l, rec({ vendor: 'Costco', heading: 'b-supplies' }))
    const r = fromClaude([raw({})], file, l, '2026-12-22')[0]
    expect(r).toMatchObject({ heading: 'p-none', status: 'check' }); expect(r.reasons[0]).toContain('Last time')
  })
  it('does not learn from big purchases', () => expect(learn(lib(), rec({ vendor: 'Staples', heading: 'b-capital' }))).toEqual({}))
  it('gives all or none of the GST credit on big purchases, and lists the net cost', () => {
    const l = lib({ gstMode: 'regular' }); const buy = (sharePct: number) => rec({ heading: 'b-capital', total: 113000, gst: 13000, sharePct })
    l.receipts = [buy(60)]; expect(biz(l).itc).toBe(13000); expect(summaryHtml(l, 2026, '2026-12-22')).toContain('$1,000.00')
    l.receipts = [buy(40)]; expect(biz(l).itc).toBe(0); expect(summaryHtml(l, 2026, '2026-12-22')).toContain('$1,130.00')
  })
  it('takes QST off for Quebec registrants', () => {
    const l = lib({ gstMode: 'regular', province: 'QC' }); l.receipts = [rec({ heading: 'b-supplies', total: 11498, gst: 500, pst: 998 })]
    expect(biz(l)).toMatchObject({ expenseTotal: 10000, itc: 500, qst: 998 })
  })
  it('lowers the home office limit by CCA', () => {
    const l = lib(); income(l, 500000); l.years[2026] = emptyYear(); l.years[2026].homes.biz = { ...emptyHome(), officeArea: 1, homeArea: 1, qualifies: 'principal', cca: 300000 }
    l.receipts = [rec({ heading: 'b-home-heat', total: 400000 })]; expect(biz(l).home).toMatchObject({ claim: 200000, carryOut: 200000 })
  })
  it('counts only stock that was sold', () => {
    const l = lib(); l.years[2026] = emptyYear(); l.years[2026].stock.biz = { open: 100000, close: 400000 }; l.receipts = [rec({ heading: 'b-purchases', total: 1000000 })]
    expect(biz(l).goodsTotal).toBe(700000); expect(copyRows(biz(l), l, 2026).find((r) => r.line === '8500')!.amount).toBe(400000)
  })
  it('splits one car between two businesses, with parking on its own', () => {
    const l = lib(); l.profile.activities.push({ id: 'two', kind: 'business', name: 'Two', about: '' }); l.years[2026] = emptyYear(); l.years[2026].car = { totalKm: 1000, workKm: { biz: 100, two: 500 }, trips: [] }
    l.receipts = [rec({ heading: 'b-car-fuel', belongsTo: 'two', total: 100000 }), rec({ heading: 'b-car-parking', belongsTo: 'two', total: 20000 })]
    const f = (k: string) => summarize(l, 2026).forms.find((x) => x.key === k)!.car!.claim
    expect(f('two')).toBe(70000); expect(f('biz')).toBe(10000)
  })
  it('keeps each dependant separate and finds a window ending January 1', () => {
    const l = lib(); const m = (date: string, total: number, o: Partial<Receipt> = {}) => rec({ heading: 'p-medical', belongsTo: 'personal', date, total, ...o })
    l.receipts = [m('2025-02-10', 400000), m('2025-11-10', 200000), m('2026-06-10', 50000), m('2026-06-10', 70000, { heading: 'p-medicalother', patient: 'Dad' }), m('2026-06-11', 80000, { heading: 'p-medicalother', patient: 'Mum' })]
    expect(bestMedical(l, 2026)).toMatchObject({ end: '2026-01-01', paid: 600000, claim: 311000 })
    expect(copyRows(summarize(l, 2026).forms.find((x) => x.key === 'personal')!, l, 2026).map((r) => [r.line, r.amount])).toEqual([['33099', 600000], ['33199', 70000], ['33199', 80000]])
  })
  it('will not count a receipt with no share, and never drops a faint page', () => {
    const l = lib(); l.receipts = [rec({ sharePct: 0 })]; expect(summarize(l, 2026)).toMatchObject({ counted: 0, waiting: { count: 1 } })
    expect(fromText(['STAPLES\nTOTAL 5.00\n2026-01-02', ' . '], file, lib(), '2026-12-22')).toHaveLength(2)
  })
})

describe('manual mode', () => {
  it('makes one empty receipt per page and guesses nothing', () => {
    const l = lib(), got = byHand({ id: 'f', name: 'a.pdf', ext: 'pdf', hash: '', pageCount: 3, state: 'done', error: '', addedAt: '' }, l)
    expect(got.map((r) => r.pages)).toEqual([[1], [2], [3]])
    expect(got.every((r) => r.status === 'check' && r.total === null && untouched(r))).toBe(true)
    expect(untouched({ ...got[0], total: 500 })).toBe(false)
    expect(untouched(blankReceipt())).toBe(false)
  })
  it('recalls a shop only while its heading is always the same', () => {
    const l = lib(), b = l.profile.activities[0].id
    const r = blankReceipt({ vendor: 'Staples #88', heading: 'b-office', belongsTo: b, sharePct: 80 })
    l.vendors = learn(l, r)
    expect(recall(l, 'STAPLES')).toEqual({ heading: 'b-office', belongsTo: b, sharePct: 80 })
    l.vendors = learn(l, { ...r, heading: 'p-none', belongsTo: 'personal' })
    expect(recall(l, 'STAPLES')).toBeUndefined()
  })
})
