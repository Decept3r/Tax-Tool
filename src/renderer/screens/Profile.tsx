import { Plus } from 'lucide-react'
import { newId } from '../../shared/ingest'
import type { Activity, Profile as P } from '../../shared/types'
import { Choice, Field, Sure, Text } from '../ui'

const PROV = { AB: 'Alberta', BC: 'British Columbia', MB: 'Manitoba', NB: 'New Brunswick', NL: 'Newfoundland and Labrador', NS: 'Nova Scotia', NT: 'Northwest Territories', NU: 'Nunavut', ON: 'Ontario', PE: 'Prince Edward Island', QC: 'Quebec', SK: 'Saskatchewan', YT: 'Yukon' }
export function ProfileForm({ p, set }: { p: P; set: (p: P) => void }) {
  const acts = (kind: Activity['kind']) => p.activities.filter((a) => a.kind === kind)
  const add = (kind: Activity['kind']) => set({ ...p, activities: [...p.activities, { id: newId(), kind, name: '', about: '' }] })
  const edit = (id: string, x: Partial<Activity>) => set({ ...p, activities: p.activities.map((a) => (a.id === id ? { ...a, ...x } : a)) })
  const drop = (id: string) => set({ ...p, activities: p.activities.filter((a) => a.id !== id) })
  const block = (kind: Activity['kind'], title: string, sub: string, more: string) => <div className={`pick${acts(kind).length ? ' on' : ''}`}><label className="tick big"><input type="checkbox" checked={acts(kind).length > 0} disabled={acts(kind).length > 0} onChange={() => add(kind)} /><span>{title}<small>{sub}</small></span></label>
    {acts(kind).map((a) => <div key={a.id} className="act"><Text label={kind === 'business' ? 'Business name' : 'Address or nickname'} value={a.name} onChange={(name) => edit(a.id, { name })} placeholder={kind === 'business' ? 'Ann’s Hair Studio' : 'Elm Street'} />{kind === 'business' && <Text label="What do you do?" value={a.about} onChange={(about) => edit(a.id, { about })} placeholder="I cut and colour hair at home" help="This helps sort receipts correctly. One sentence is plenty." />}<Sure label="Remove" ask="Remove it? Its receipts and income will need sorting again." yes="Remove" onYes={() => drop(a.id)} /></div>)}
    {acts(kind).length > 0 && <button type="button" className="btn quiet" onClick={() => add(kind)}><Plus size={18} aria-hidden />{more}</button>}</div>
  return <><fieldset className="picks"><legend>What do you report on your taxes? Choose all that fit.</legend>{block('business', 'I’m self-employed', 'A business, freelance work or side jobs. Uses Form T2125.', 'Add another business')}{block('rental', 'I rent out a property', 'A house, apartment or room. Uses Form T776.', 'Add another property')}
    <div className={`pick${p.personal ? ' on' : ''}`}><label className="tick big"><input type="checkbox" checked={p.personal} onChange={(e) => set({ ...p, personal: e.target.checked })} /><span>I have personal receipts<small>Medical, donations, child care and so on.</small></span></label></div></fieldset>
    <Field label="Where did you live on December 31?">{(id) => <select id={id} value={p.province} onChange={(e) => set({ ...p, province: e.target.value })}>{Object.entries(PROV).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>}</Field>
    {acts('business').length > 0 && <Choice legend="Do you charge your customers GST or HST?" value={p.gstMode} onChange={(gstMode) => set({ ...p, gstMode })} options={[['no', 'No', 'You don’t have a GST/HST number. Most small side businesses are here.'], ['regular', 'Yes, and I claim back the GST/HST I pay', 'Your expenses are counted without GST/HST, since you get it back another way.'], ['quick', 'Yes, using the quick method', 'Your expenses are counted with GST/HST included.']]} />}
    {p.province === 'QC' && p.gstMode === 'regular' && acts('business').length > 0 && <p className="help">Your expenses are counted without QST too, since you claim it back. Shoebox shows the QST total for you or your accountant to check.</p>}</>
}
export const profileProblem = (p: P): string => (!p.personal && !p.activities.length ? 'Choose at least one.' : p.activities.some((a) => !a.name.trim()) ? 'Give each business or property a name.' : '')
