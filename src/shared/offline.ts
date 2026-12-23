import { heading } from './headings'
import { isDate, parseMoney } from './money'
import type { Profile } from './types'

/** Reads the useful fields out of plain receipt text. Used when Claude is not switched on. */
export interface OfflineRead { vendor: string; date: string; total: number | null; gst: number; pst: number; gstNumber: string }

const AMOUNT = /(?:CA?D?\s*)?\$?\s*(-?\d{1,3}(?:[, ]\d{3})*[.,]\s?\d{2}|-?\d+[.,]\d{2})(?!\d|%)/g
function amounts(line: string): number[] {
  return [...line.matchAll(AMOUNT)].map((m) => parseMoney(m[1].replace(/\s/g, '').replace(/,(\d{2})$/, '.$1'))).filter((x): x is number => x !== null)
}
const MON: Record<string, number> = { jan: 1, feb: 2, fev: 2, mar: 3, apr: 4, avr: 4, may: 5, mai: 5, jun: 6, jul: 7, aug: 8, aou: 8, sep: 9, oct: 10, nov: 11, dec: 12 }
const iso = (y: number, m: number, d: number) => { const s = `${y < 100 ? 2000 + y : y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`; return isDate(s) ? s : '' }

/** Returns '' when there is no date, or when day and month could be swapped. */
export function readDate(text: string, today: string): { date: string; unclear: boolean } {
  const ok = (s: string) => s !== '' && s <= today && s >= `${+today.slice(0, 4) - 8}-01-01`
  const t = text.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  let m = /\b(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/.exec(t)
  if (m) { const s = iso(+m[1], +m[2], +m[3]); if (ok(s)) return { date: s, unclear: false } }
  m = /\b([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(20\d{2})\b/.exec(t)
  if (m && MON[m[1].toLowerCase()]) { const s = iso(+m[3], MON[m[1].toLowerCase()], +m[2]); if (ok(s)) return { date: s, unclear: false } }
  m = /\b(\d{1,2})[-\s]([A-Za-z]{3})[a-z]*\.?[-,\s]+(20\d{2}|\d{2})\b/.exec(t)
  if (m && MON[m[2].toLowerCase()]) { const s = iso(+m[3], MON[m[2].toLowerCase()], +m[1]); if (ok(s)) return { date: s, unclear: false } }
  m = /\b(\d{1,2})[-/.](\d{1,2})[-/.](20\d{2}|\d{2})\b/.exec(t)
  if (m) {
    const a = iso(+m[3], +m[1], +m[2]), b = iso(+m[3], +m[2], +m[1])
    if (ok(a) && ok(b) && a !== b) return { date: a, unclear: true }
    if (ok(a)) return { date: a, unclear: false }
    if (ok(b)) return { date: b, unclear: false }
  }
  return { date: '', unclear: false }
}

export function readText(text: string, today: string): OfflineRead & { dateUnclear: boolean } {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
  const vendor = (lines.slice(0, 6).find((l) => (l.match(/[A-Za-z]/g)?.length ?? 0) >= 4 && !/receipt|invoice|welcome|customer copy|^(tel|phone|date)\b/i.test(l)) ?? '').replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9).!]+$/g, '').slice(0, 60)

  let total: number | null = null
  const pick = (re: RegExp, not?: RegExp) => {
    let found: number | null = null
    lines.forEach((l, i) => {
      if (!re.test(l) || not?.test(l)) return
      const here = amounts(l); const v = here.length ? here[here.length - 1] : amounts(lines[i + 1] ?? '')[0]
      if (v !== undefined) found = v
    })
    return found
  }
  const notTotal = /sub\s*-?\s*total|total\s*(items?|savings?|tax|discount|points|hst|gst|number)|you saved|savings/i
  total = pick(/grand\s*total|total\s*(due|paid|amount)|amount\s*(due|paid)|balance\s*due/i, notTotal) ?? pick(/\btotal\b/i, notTotal)
  const tax = (re: RegExp) => { let s = 0; for (const l of lines) if (re.test(l) && !/(#|no\.?|number|reg)\s*:?\s*\d|total\s+(before|with)/i.test(l) && !/\d{9}/.test(l.replace(/\s/g, ''))) { const v = amounts(l); if (v.length) s = v[v.length - 1] } return s }
  const gst = tax(/\b(h\.?s\.?t|g\.?s\.?t|t\.?p\.?s|t\.?v\.?h)\b/i)
  const pst = tax(/\b(p\.?s\.?t|q\.?s\.?t|t\.?v\.?q)\b/i)
  const n = /\b(\d{3}\s?\d{3}\s?\d{3})\s*-?\s*RT\s*-?\s*(\d{4})\b/i.exec(text)
  const { date, unclear } = readDate(text, today)
  return { vendor, date, dateUnclear: unclear, total, gst: total !== null && gst < Math.abs(total) ? gst : 0, pst: total !== null && pst < Math.abs(total) ? pst : 0, gstNumber: n ? `${n[1].replace(/\s/g, '')} RT${n[2]}` : '' }
}

/** Word rules, most specific first. Each lists the heading for a business, a rental and a person. */
const RULES: [RegExp, { b?: string; r?: string; p?: string }][] = [
  [/\b(T4A?|T5|T3|T2202|T5008|T4E|RL-?1)\b.*\b(statement|slip|relev|remuneration)|statement of (remuneration|investment income|pension)/i, { p: 'p-slip' }],
  [/official (donation )?receipt for income tax|charit(y|able).*(registration|BN)|donation/i, { p: 'p-donations' }],
  [/rrsp|reer|registered retirement/i, { p: 'p-rrsp' }],
  [/pharma|shoppers drug|rexall|dental|dentist|denture|optom|optical|eyewear|physio|chiro|massage therap|hearing|orthodont|medical clinic|prescription|\bRx\b/i, { p: 'p-medical' }],
  [/daycare|day care|child ?care|babysit|nursery school|day camp/i, { p: 'p-childcare' }],
  [/tuition|t2202|university|college fees/i, { p: 'p-tuition' }],
  [/union dues|professional dues|college of (nurses|teachers|physicians)/i, { p: 'p-dues' }],
  [/petro.?can|esso|shell|ultramar|irving oil|husky|pioneer|gas bar|unleaded|\blitres?\b.*\bgas|fuel sale/i, { b: 'b-car-fuel', r: 'r-vehicle' }],
  [/parking|impark|indigo park|green p|precise parklink/i, { b: 'b-car-parking' }],
  [/canadian tire auto|jiffy lube|mr\.? lube|midas|oil change|tires?\b|auto (service|repair)|kal tire/i, { b: 'b-car-repairs', r: 'r-vehicle' }],
  [/service ?ontario|registry of motor|\bicbc\b|\bsaaq\b|licence plate|vehicle registration/i, { b: 'b-car-licence' }],
  [/property tax|municipal tax|tax bill/i, { b: 'b-home-tax', r: 'r-propertytax' }],
  [/enbridge|fortis|union gas|natural gas|furnace oil|heating/i, { b: 'b-home-heat', r: 'r-utilities' }],
  [/hydro|toronto hydro|electric(ity)?\b|nova scotia power|sask ?power|epcor|enmax|alectra/i, { b: 'b-home-electricity', r: 'r-utilities' }],
  [/\b(rogers|bell (canada|mobility)|telus|fido|koodo|virgin plus|freedom mobile|shaw|videotron|cogeco|eastlink|sasktel|internet)\b/i, { b: 'b-utilities', r: 'r-other' }],
  [/insurance|assurance|intact|aviva|desjardins|co-operators/i, { b: 'b-insurance', r: 'r-insurance' }],
  [/canada post|purolator|fedex|\bups\b|\bdhl\b|courier/i, { b: 'b-delivery', r: 'r-office' }],
  [/staples|bureau en gros|office depot|stationery|toner|ink cartridge/i, { b: 'b-office', r: 'r-office' }],
  [/facebook|meta platforms|google ads|vistaprint|advert|kijiji|flyers?\b/i, { b: 'b-advertising', r: 'r-advertising' }],
  [/restaurant|tim hortons|starbucks|mcdonald|caf[eé]|bistro|grill|pizza|sushi|\bpub\b|diner|\btip\b|gratuity|swiss chalet|\bA&W\b|subway/i, { b: 'b-meals' }],
  [/hotel|motel|\binn\b|marriott|hilton|airbnb|air canada|westjet|porter air|via rail|\buber\b|\btaxi\b|\blyft\b/i, { b: 'b-travel' }],
  [/home depot|lowe'?s|\brona\b|home hardware|plumb|paint|roofing|repair/i, { b: 'b-repairs', r: 'r-repairs' }],
  [/condo fee|strata|snow remov|landscap|lawn/i, { r: 'r-other' }],
  [/\blaw\b|barrister|solicitor|accountant|\bCPA\b|bookkeep|notary/i, { b: 'b-professional', r: 'r-professional' }],
  [/adobe|microsoft 365|quickbooks|software|zoom\.us|dropbox|workshop|conference/i, { b: 'b-other' }],
  [/bank fee|service charge|monthly fee|interest charge/i, { b: 'b-interest', r: 'r-interest' }],
]
/** Best guess from words on the receipt. A person always confirms these. */
export function guessHeading(text: string, p: Profile): { heading: string; belongsTo: string } | null {
  const biz = p.activities.find((a) => a.kind === 'business'), ren = p.activities.find((a) => a.kind === 'rental')
  for (const [re, to] of RULES) {
    if (!re.test(text)) continue
    const id = (biz && to.b) || (ren && to.r) || to.p
    if (id && heading(id)) return { heading: id, belongsTo: id.startsWith('p-') ? 'personal' : id.startsWith('b-') ? biz!.id : ren!.id }
  }
  return null
}
