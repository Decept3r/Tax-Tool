import type { Profile } from './types'
/** Things people often forget. Worded as questions, because each one has rules. */
export interface Ask { id: string; for: 'business' | 'rental' | 'personal'; q: string; rule: string; heading: string }
const ASKS: Ask[] = [
  { id: 'phone', for: 'business', q: 'Do you use your cell phone or home internet for work?', rule: 'You can count the work share of the bill.', heading: 'b-utilities' },
  { id: 'home', for: 'business', q: 'Do you work from home?', rule: 'It must be your main place of business, or a space used only for work where you regularly meet clients. Answer the home office questions above.', heading: 'b-home-electricity' },
  { id: 'car', for: 'business', q: 'Do you drive for work?', rule: 'Trips between home and a regular workplace usually don’t count. You need a record of your work trips.', heading: 'b-car-fuel' },
  { id: 'parking', for: 'business', q: 'Did you pay for parking while working?', rule: 'Work parking counts in full.', heading: 'b-car-parking' },
  { id: 'bank', for: 'business', q: 'Did you pay bank fees, card fees or interest for the business?', rule: 'Only the part that was for the business.', heading: 'b-interest' },
  { id: 'software', for: 'business', q: 'Do you pay for apps, software or a website?', rule: 'These often arrive by email, so search your inbox.', heading: 'b-other' },
  { id: 'dues', for: 'business', q: 'Did you pay for a licence, permit or trade membership?', rule: 'Gyms and golf clubs don’t count.', heading: 'b-licences' },
  { id: 'courses', for: 'business', q: 'Did you take a course or go to a conference?', rule: 'Up to two conferences a year, and they must relate to your work.', heading: 'b-other' },
  { id: 'accountant', for: 'business', q: 'Did you pay for tax help, bookkeeping or legal advice?', rule: 'It must be for the business.', heading: 'b-professional' },
  { id: 'health', for: 'business', q: 'Do you pay for your own private health plan?', rule: 'Self-employed people can sometimes count premiums as a business cost. If you do, don’t also count them as medical.', heading: 'b-other' },
  { id: 'r-interest', for: 'rental', q: 'Do you have a mortgage on the rental?', rule: 'Only the interest counts. Ask your bank for a yearly statement.', heading: 'r-interest' },
  { id: 'r-condo', for: 'rental', q: 'Do you pay condo fees, lawn care or snow removal?', rule: 'Count the amounts for the rental.', heading: 'r-other' },
  { id: 'r-insurance', for: 'rental', q: 'Do you have insurance on the rental?', rule: 'Count only the premium for this year.', heading: 'r-insurance' },
  { id: 'r-tax', for: 'rental', q: 'Do you have the property tax bill?', rule: 'Count the tax for the time it was available to rent.', heading: 'r-propertytax' },
  { id: 'medical', for: 'personal', q: 'Did you pay for prescriptions, dental work, glasses or physio?', rule: 'Only the part insurance did not pay back, and only the part above a set limit.', heading: 'p-medical' },
  { id: 'medtravel', for: 'personal', q: 'Did you travel 40 km or more each way for medical care?', rule: 'Travel can count if the care wasn’t available closer. At 80 km or more, meals and a hotel may count too.', heading: 'p-medical' },
  { id: 'premiums', for: 'personal', q: 'Do you pay premiums for private health, dental or travel medical insurance?', rule: 'Premiums can count as medical expenses. Check your pay stub or T4.', heading: 'p-medical' },
  { id: 'donations', for: 'personal', q: 'Did you donate to a charity, church or school?', rule: 'You need an official donation receipt. Unused ones from the last five years can count too.', heading: 'p-donations' },
  { id: 'childcare', for: 'personal', q: 'Did you pay for daycare, a babysitter or day camp?', rule: 'It must be so a parent could work or study.', heading: 'p-childcare' },
  { id: 'move', for: 'personal', q: 'Did you move for a job, a business or school?', rule: 'The new home must be at least 40 km closer.', heading: 'p-moving' },
  { id: 'duespers', for: 'personal', q: 'Did you pay union or professional dues?', rule: 'If they are on your T4, they are already counted.', heading: 'p-dues' },
  { id: 'invest', for: 'personal', q: 'Did you pay an investment adviser, or interest on money borrowed to invest?', rule: 'Fees for an RRSP or TFSA don’t count.', heading: 'p-carrying' },
  { id: 'access', for: 'personal', q: 'Did you add grab bars, a ramp or a walk-in tub?', rule: 'This is for someone 65 or older, or with the disability tax credit.', heading: 'p-homeaccess' },
  { id: 'student', for: 'personal', q: 'Did you pay interest on a government student loan?', rule: 'Unused amounts from the last five years can count too.', heading: 'p-studentloan' },
  { id: 'rent', for: 'personal', q: 'Do you have your rent receipts or property tax bill for your home?', rule: 'Some provinces, such as Ontario, use them for a benefit. Your tax software will ask.', heading: 'p-none' },
]
export const asksFor = (p: Profile): Ask[] => ASKS.filter((a) => (a.for === 'personal' ? p.personal : p.activities.some((x) => x.kind === a.for)))
