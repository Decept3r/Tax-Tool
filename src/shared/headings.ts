import type { FormKind } from './types'

/**
 * CRA headings. Line numbers and official names were checked against the 2025 editions of
 * T2125, T776 and the CRA line pages in December 2026 (the 2026 editions were not out yet).
 */
export type Group = 'main' | 'goods' | 'car' | 'home' | 'capital' | 'aside'

export interface Heading {
  id: string
  form: FormKind
  group: Group
  /** CRA line number, '' when the heading feeds a worksheet or has none. */
  line: string
  name: string
  help: string
  /** Extra guidance used by the reader, never shown. */
  hint?: string
}

const h = (form: FormKind, group: Group, id: string, line: string, name: string, help: string, hint?: string): Heading =>
  ({ id: `${form[0]}-${id}`, form, group, line, name, help, hint })

export const HEADINGS: Heading[] = [
  // ---- T2125 business
  h('business', 'main', 'advertising', '8521', 'Advertising', 'Ads, flyers, business cards, website ads.'),
  h('business', 'main', 'meals', '8523', 'Meals and entertainment', 'Restaurant meals and event tickets for business. Usually only half counts, and the app does that for you.', 'Restaurants, coffee shops, catering, event tickets for business. Not staff groceries for resale.'),
  h('business', 'main', 'baddebts', '8590', 'Bad debts', 'Money a customer never paid you, if you already counted it as income.'),
  h('business', 'main', 'insurance', '8690', 'Insurance', 'Business insurance. Not car or home insurance.'),
  h('business', 'main', 'interest', '8710', 'Interest and bank charges', 'Interest on business loans, bank and card fees.'),
  h('business', 'main', 'licences', '8760', 'Business taxes, licences, and memberships', 'Licences, trade association dues, business subscriptions. Not gyms or golf clubs.'),
  h('business', 'main', 'office', '8810', 'Office expenses', 'Small office items: pens, paper, stamps, ink. Not desks or computers.'),
  h('business', 'main', 'supplies', '8811', 'Office stationery and supplies', 'Things you use up while doing the work, such as cleaning supplies, hair colour or daycare food.', 'Materials consumed in delivering the service. Choose this over Office expenses when the item is used on the job, not at the desk.'),
  h('business', 'main', 'professional', '8860', 'Professional fees (includes legal and accounting fees)', 'Accountant, lawyer, bookkeeper, consultant.'),
  h('business', 'main', 'management', '8871', 'Management and administration fees', 'Fees paid to someone to manage or run part of the business.'),
  h('business', 'main', 'rent', '8910', 'Rent', 'Rent for a shop, studio, chair or storage. Not your home.'),
  h('business', 'main', 'repairs', '8960', 'Repairs and maintenance', 'Small repairs to business equipment or premises. Not your car.'),
  h('business', 'main', 'wages', '9060', 'Salaries, wages, and benefits (including employer’s contributions)', 'Pay for employees. Not money you take for yourself.'),
  h('business', 'main', 'propertytax', '9180', 'Property taxes', 'Property tax on a business building. Not your home.'),
  h('business', 'main', 'travel', '9200', 'Travel expenses', 'Flights, trains, taxis and hotels for business trips. Meals go under Meals.'),
  h('business', 'main', 'utilities', '9220', 'Utilities', 'Business phone, the business share of your cell phone and internet, and power at a shop.', 'Cell phone, internet, and utilities at business premises. Home electricity, gas and water belong under the home headings.'),
  h('business', 'main', 'fuel', '9224', 'Fuel costs (except for motor vehicles)', 'Fuel for equipment, propane. Not gas for your car.'),
  h('business', 'main', 'delivery', '9275', 'Delivery, freight, and express', 'Courier, postage for orders, shipping.'),
  h('business', 'main', 'other', '9270', 'Other expenses', 'Business costs that fit nowhere else, such as courses, conferences, software subscriptions or leased equipment.'),
  h('business', 'goods', 'purchases', '8320', 'Purchases for resale', 'Stock you buy to sell again, or materials that become part of what you sell. Enter any unsold stock under Extra claims.'),
  h('business', 'goods', 'directwages', '8340', 'Direct wage costs', 'Pay for people who make the goods you sell.'),
  h('business', 'goods', 'subcontracts', '8360', 'Subcontracts', 'Other people or companies you hire to do part of a job.'),
  h('business', 'goods', 'othercosts', '8450', 'Other costs of goods sold', 'Other costs of making what you sell.'),
  h('business', 'car', 'car-fuel', '', 'Car: gas and oil', 'Gas, oil and electric charging.'),
  h('business', 'car', 'car-insurance', '', 'Car: insurance', 'Your regular car insurance.'),
  h('business', 'car', 'car-licence', '', 'Car: licence and registration', 'Plates, stickers, driver’s licence fees.'),
  h('business', 'car', 'car-repairs', '', 'Car: repairs and maintenance', 'Oil changes, tires, repairs, car washes.'),
  h('business', 'car', 'car-interest', '', 'Car: loan interest', 'Interest only, not the whole payment. A yearly limit applies.'),
  h('business', 'car', 'car-lease', '', 'Car: lease payments', 'Monthly lease payments. A limit applies.'),
  h('business', 'car', 'car-other', '', 'Car: other', 'Roadside assistance and other car costs.'),
  h('business', 'car', 'car-parking', '', 'Car: business parking', 'Parking paid while working. All of it counts.', 'Parking at a client, supplier or job. Counted at 100%, not reduced by the km share.'),
  h('business', 'home', 'home-heat', '', 'Home: heat', 'Home heating, such as natural gas or oil.'),
  h('business', 'home', 'home-electricity', '', 'Home: electricity', 'Home hydro bill.'),
  h('business', 'home', 'home-insurance', '', 'Home: insurance', 'Home or tenant insurance.'),
  h('business', 'home', 'home-maintenance', '', 'Home: maintenance', 'Cleaning and small repairs to the home.'),
  h('business', 'home', 'home-mortgage', '', 'Home: mortgage interest', 'Interest only, not the whole payment.'),
  h('business', 'home', 'home-tax', '', 'Home: property taxes', 'Property tax on your home.'),
  h('business', 'home', 'home-other', '', 'Home: rent, water and other', 'Rent if you are a tenant, plus water and other home costs.'),
  h('business', 'capital', 'capital', '9936', 'Big purchases that last (capital items)', 'Computers, furniture, equipment and other things that last for years. Usually claimed over several years, so they are listed separately and not added to your expenses.', 'Computers, phones, furniture, machinery, vehicles, appliances, major renovations.'),
  // ---- T776 rental
  h('rental', 'main', 'advertising', '8521', 'Advertising', 'Rental listings and finder’s fees.'),
  h('rental', 'main', 'insurance', '8690', 'Insurance', 'Insurance on the rental, for this year only.'),
  h('rental', 'main', 'interest', '8710', 'Interest and bank charges', 'Mortgage interest only, not the whole payment.'),
  h('rental', 'main', 'office', '8810', 'Office expenses', 'Pens, paper, stamps, receipt books.'),
  h('rental', 'main', 'professional', '8860', 'Professional fees (including legal and accounting fees)', 'Lawyer for a lease, accountant, rent collection. Not fees to buy the property.'),
  h('rental', 'main', 'management', '8871', 'Management and administration fees', 'Property manager or tenant-finding service.'),
  h('rental', 'main', 'repairs', '8960', 'Repairs and maintenance', 'Repairs that put things back the way they were. Not upgrades, and not your own time.'),
  h('rental', 'main', 'wages', '9060', 'Salaries, wages, and benefits', 'Pay for a superintendent or helper.'),
  h('rental', 'main', 'propertytax', '9180', 'Property taxes', 'Property tax on the rental.'),
  h('rental', 'main', 'travel', '9200', 'Travel', 'Getting to the property. No hotels or meals.'),
  h('rental', 'main', 'utilities', '9220', 'Utilities', 'Heat, hydro and water, if you pay them and not the tenant.'),
  h('rental', 'main', 'vehicle', '9281', 'Motor vehicle expenses', 'Strict rules apply. With only one property you must be carrying tools or materials to do repairs yourself. Enter only the rental share.'),
  h('rental', 'main', 'other', '9270', 'Other expenses', 'Condo fees, landscaping, snow removal.'),
  h('rental', 'capital', 'capital', '9936', 'Big purchases that last (capital items)', 'Appliances, a new roof, renovations and other upgrades. Usually claimed over several years, so they are listed separately and not added to your expenses.', 'Appliances, furniture, roof, windows, furnace, renovations that improve the property.'),
  // ---- Personal
  h('personal', 'main', 'medical', '33099', 'Medical expenses (you, spouse, children under 18)', 'Prescriptions, dental, glasses, physio and more. Only the part insurance did not pay back.', 'Prescriptions, dentist, optometrist, glasses, physiotherapy, hearing aids, private health premiums. Not vitamins, over-the-counter drugs or cosmetics.'),
  h('personal', 'main', 'medicalother', '33199', 'Medical expenses (other people you support)', 'The same kinds of cost for a parent, grandparent, adult child or other relative who depends on you.'),
  h('personal', 'main', 'donations', '34900', 'Donations and gifts', 'Needs an official donation receipt from a registered charity.', 'Only official donation receipts with a charity registration number. Lottery tickets and GoFundMe do not count.'),
  h('personal', 'main', 'childcare', '21400', 'Child care expenses', 'Daycare, babysitters and day camps so a parent can work or study. Not lessons.'),
  h('personal', 'main', 'moving', '21900', 'Moving expenses', 'A move at least 40 km closer to a new job, business or full-time school.'),
  h('personal', 'main', 'carrying', '22100', 'Carrying charges and interest expenses', 'Fees for investment advice and interest on money borrowed to invest. Not RRSP or TFSA fees.'),
  h('personal', 'main', 'dues', '21200', 'Union and professional dues', 'Dues you must pay to do your job. If they are on your T4, do not add them here too.'),
  h('personal', 'main', 'employment', '22900', 'Other employment expenses', 'Costs your employer required you to pay. Needs a signed T2200 form in most cases.'),
  h('personal', 'main', 'disability', '21500', 'Disability supports', 'Supports needed to work or study. Do not also claim these as medical.'),
  h('personal', 'main', 'rrsp', '20800', 'RRSP contributions', 'Official RRSP receipts. Contributions up to the RRSP deadline early next year can count for this year.'),
  h('personal', 'main', 'studentloan', '31900', 'Interest on student loans', 'Government student loans only, not a bank loan or line of credit.'),
  h('personal', 'main', 'tuition', '32300', 'Tuition', 'Usually from a T2202 slip.'),
  h('personal', 'main', 'homeaccess', '31285', 'Home accessibility expenses', 'Grab bars, ramps and similar changes for someone 65 or older, or with the disability tax credit.'),
  h('personal', 'main', 'multigen', '45355', 'Multigenerational home renovation', 'Building a separate unit for a senior or an adult with a disability.'),
  h('personal', 'main', 'educator', '46800', 'Teacher and early childhood educator supplies', 'Classroom supplies bought by a certified teacher or educator.'),
  h('personal', 'main', 'political', '40900', 'Federal political contributions', 'Needs an official receipt from a federal party or candidate.'),
  h('personal', 'main', 'adoption', '31300', 'Adoption expenses', 'Agency, legal and travel costs in the year the adoption is final.'),
  h('personal', 'aside', 'slip', '', 'Tax slip (T4, T5 and so on)', 'Kept safely here, but not an expense. You enter slips straight into your tax software.'),
  h('personal', 'aside', 'none', '', 'Personal, not claimable', 'Everyday spending that does not go on a tax return.'),
]

export const UNSURE = 'unsure'
const byId = new Map(HEADINGS.map((x) => [x.id, x]))
export const heading = (id: string): Heading | undefined => byId.get(id)
export const headingName = (id: string): string => byId.get(id)?.name ?? 'Not sorted yet'
export const headingsFor = (form: FormKind): Heading[] => HEADINGS.filter((x) => x.form === form)
export const GROUP_NAMES: Record<Group, string> = {
  main: 'Expenses', goods: 'Cost of goods sold', car: 'Car costs', home: 'Home office costs', capital: 'Big purchases', aside: 'Not an expense',
}
