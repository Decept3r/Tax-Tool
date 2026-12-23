const KEY = navigator.userAgent.includes('Mac') ? 'Command (⌘)' : 'Ctrl'
const QA: [string, string][] = [
  ['Does Shoebox send my taxes to the CRA?', 'No. It gets your numbers ready. You enter them in tax software the CRA has approved, and that software sends your return. File my taxes walks you through it.'],
  ['Why is a receipt waiting to be checked?', 'Something was hard to read, or it could go under more than one heading. Compare it with the picture, fix what’s wrong, and press “Looks good”. It isn’t in your totals until you do.'],
  ['Why does Shoebox stop asking about some shops?', 'It remembers what you chose. If you put the same shop under two different headings, it stops guessing and goes by what you bought.'],
  ['Can I do it without Claude?', 'Yes. In Settings, choose “Manual”. You see each scan and type in what it says. You can also press “Type one in” at any time, with or without a scan. If you add a Claude key later, Claude can read the ones you haven’t started.'],
  ['What if one page has several receipts?', 'Claude reads each one separately. If you type them in yourself, fill in the first one, then press “Add another receipt from this scan”.'],
  ['What if a receipt is in US dollars?', 'Look at your card statement for the Canadian amount. Type that in as the total and change the currency to CAD under “Tax and other details”.'],
  ['Something cost a lot and will last for years. Where does it go?', 'Choose “Big purchases that last”. Things like computers and furniture are usually claimed over several years. Some bought in 2026 may be claimed in full the first year. Your tax software asks about each one.'],
  ['Can I throw away the paper?', 'No. Keep it for at least six years. The CRA can ask for the original.'],
  ['Where are my files?', 'In a folder called “Shoebox Receipts” in Documents. If you read with Claude, pictures of your receipts are also sent to Anthropic to be read. Nothing else leaves this computer.'],
  ['The writing is too small.', `Hold ${KEY} and press + to make everything bigger. ${KEY} and − makes it smaller.`],
]
export const Help = () => <><h1>Help</h1><section className="card"><h2>How it works</h2><ol className="how"><li><b>Scan.</b> Lay receipts flat with good light. Several on one page is fine if they don’t overlap.</li><li><b>Add.</b> Drag the scans into Shoebox, or press “Add scans”.</li><li><b>Check.</b> Look at the ones marked “needs checking”.</li><li><b>Extra claims.</b> Answer a few questions so nothing gets missed.</li><li><b>File.</b> Open “File my taxes” and follow the steps.</li></ol></section><section className="qa"><h2>Questions</h2>{QA.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}</section></>
