export type FormKind = 'business' | 'rental' | 'personal'
export type Status = 'check' | 'ok'
export type GstMode = 'no' | 'regular' | 'quick'

/** One business or one rental property. Each gets its own CRA form. */
export interface Activity {
  id: string
  kind: 'business' | 'rental'
  name: string
  about: string
}

export interface Receipt {
  id: string
  /** Empty for expenses typed in by hand. */
  fileId: string
  /** 1-based page numbers inside the file. */
  pages: number[]
  status: Status
  vendor: string
  /** YYYY-MM-DD, or '' when unknown. */
  date: string
  /** Total paid including taxes, in cents. null when unreadable. */
  total: number | null
  /** GST/HST portion in cents. */
  gst: number
  /** PST/QST portion in cents. Recorded for reference only. */
  pst: number
  gstNumber: string
  currency: string
  description: string
  /** An activity id, or 'personal'. */
  belongsTo: string
  heading: string
  /** Share of this receipt used for the business or rental, 0-100. */
  sharePct: number
  /** Amount paid back by insurance or anyone else, in cents. */
  reimbursed: number
  /** Medical only: who the expense was for. */
  patient: string
  /** Medical only: already used on last year's return. */
  claimedBefore: boolean
  note: string
  /** Plain-English reasons this receipt needs a look. */
  reasons: string[]
  readBy: 'claude' | 'offline' | 'hand'
  createdAt: string
}

export type FileState = 'waiting' | 'reading' | 'done' | 'failed'
export interface ScanFile {
  id: string
  name: string
  ext: string
  hash: string
  pageCount: number
  state: FileState
  error: string
  addedAt: string
}

export interface Income {
  id: string
  date: string
  payer: string
  /** Amount before GST/HST, in cents. */
  amount: number
  gst: number
  activityId: string
}

export interface HomeOffice {
  officeArea: number
  homeArea: number
  onlyForWork: boolean
  hoursPerDay: number
  daysPerWeek: number
  /** Unused amount carried forward from last year, in cents. */
  carryForward: number
  /** Capital cost allowance being claimed for this business, in cents. It lowers the home office limit. */
  cca: number
  qualifies: '' | 'principal' | 'clients' | 'neither'
}

export interface Trip { id: string; activityId: string; date: string; where: string; why: string; km: number }
/** One car, which more than one business can use. */
export interface Car {
  totalKm: number
  /** Work km for each business, typed as a total. Used when that business has no trips listed. */
  workKm: Record<string, number>
  trips: Trip[]
}

/** Unsold stock at the start and end of the year, in cents. */
export interface Stock { open: number; close: number }

export interface YearInfo {
  /** One per business. */
  homes: Record<string, HomeOffice>
  stock: Record<string, Stock>
  car: Car
  /** Net income for the medical threshold, in cents. */
  netIncome: number
  /** Checklist answers: 'have' | 'no' */
  checklist: Record<string, 'have' | 'no'>
  /** Filing steps ticked off. */
  steps: Record<string, boolean>
}

export interface VendorMemory { heading: string; belongsTo: string; sharePct: number; mixed: boolean }

export interface Profile {
  setupDone: boolean
  province: string
  gstMode: GstMode
  personal: boolean
  activities: Activity[]
}

export interface Library {
  version: 1
  profile: Profile
  files: ScanFile[]
  receipts: Receipt[]
  income: Income[]
  years: Record<string, YearInfo>
  vendors: Record<string, VendorMemory>
  /** Running cost of Claude reading, in US dollars. */
  spentUsd: number
}

/** claude: read by Claude. offline: read on this computer. manual: the person types everything in. */
export type Reader = 'claude' | 'offline' | 'manual'
export interface AppSettings { hasKey: boolean; reader: Reader; folder: string; version: string }

export const emptyHome = (): HomeOffice => ({ officeArea: 0, homeArea: 0, onlyForWork: true, hoursPerDay: 0, daysPerWeek: 0, carryForward: 0, cca: 0, qualifies: '' })
export const emptyYear = (): YearInfo => ({
  homes: {}, stock: {}, car: { totalKm: 0, workKm: {}, trips: [] }, netIncome: 0, checklist: {}, steps: {},
})
export const emptyLibrary = (): Library => ({
  version: 1,
  profile: { setupDone: false, province: 'ON', gstMode: 'no', personal: true, activities: [] },
  files: [], receipts: [], income: [], years: {}, vendors: {}, spentUsd: 0,
})
