# Shoebox

Shoebox is an app for Mac and Windows that reads scanned receipts, sorts them under CRA headings, and adds them up by month and by year. It gets the numbers ready for a Canadian personal tax return, including self-employment (T2125) and rental income (T776).

It does not send anything to the CRA. You copy the numbers into tax software the CRA has approved.

## Install it on a Mac

Needs macOS 13 (Ventura) or later. The same file works on Apple and Intel Macs.

1. Download **Shoebox-Mac** (the .dmg file) from the [Releases page](https://github.com/Decept3r/Tax-Tool/releases/latest) and open it.
2. Drag **Shoebox** onto **Applications**.
3. Open Shoebox from Applications. The Mac will say it can’t check the app, because it isn’t signed with a paid Apple certificate. Press **Done**, not Move to Trash.
4. Open **System Settings > Privacy & Security**, scroll down to **Security**, and press **Open Anyway** beside Shoebox. This is only needed once.
5. If the Mac asks whether Shoebox can use your Documents folder, press **Allow**. That is where receipts are kept.

## Install it on Windows

1. Copy `release/Shoebox-Setup-1.1.0.exe` to the computer and double-click it.
2. Windows may say “Windows protected your PC”, because the app isn’t signed with a paid certificate. Click **More info**, then **Run anyway**.
3. Shoebox opens by itself. It also puts an icon on the desktop.

## Use it

1. **Answer two questions.** Say what you file, and how you want to enter receipts.
2. **Add scans.** Drag them into the window. PDF, JPG, PNG, TIFF and iPhone (HEIC) files all work.
3. **Check what it isn’t sure about.** Compare it with the picture and press **Looks good**. Nothing uncertain is counted until you do.
4. **Extra claims.** Work out the home office, car and medical amounts, and see what might be missing.
5. **File my taxes.** Follow the steps, and copy each number with one click.

## Three ways to enter receipts

You can switch at any time in **Settings**.

| | With Claude (recommended) | Manual | Let this computer have a try |
|---|---|---|---|
| Who fills in the boxes | Claude. You check what it isn’t sure about | You, looking at each scan | The computer. You check every one |
| Faded, crumpled or handwritten | Good | If you can read it, it works | Poor |
| Several receipts on one page | Yes | Yes, press **Add another receipt from this scan** | One, then add the others yourself |
| Cost | About 1 to 2 US cents a page | Free | Free |
| Privacy | Pictures go to Anthropic to be read | Nothing leaves the computer | Nothing leaves the computer |

Claude uses Sonnet 5.6 at low effort.

### Connecting Claude

1. Go to [platform.claude.com](https://platform.claude.com/) and make an account.
2. Under **Billing**, add about $10.
3. Under **API keys**, press **Create key**. If it asks where your code runs, choose **Somewhere else**.
4. Copy the key. It is shown only once.
5. In Shoebox, open **Settings**, choose **Read with Claude**, and paste it in.

The key is stored in locked form on that computer. It is not part of the installer, so each computer needs it pasted in once. Treat it like a password: anyone who has it can spend the credit on the account.

## Where things are kept

Everything is in a folder called `Shoebox Receipts` in Documents. **Settings > Make a backup** copies it to a USB stick. Uninstalling Shoebox leaves this folder alone.

## Good to know

- Line numbers match the CRA’s 2025 forms, the newest available in December 2026. Yearly limits for 2025 and 2026 are in `src/shared/rates.ts`. Add a row there each year.
- Big purchases (capital cost allowance) are listed but not calculated. Tax software does that.
- For Quebec businesses that claim back GST and QST, both come off expenses. Have someone check the QST total.
- The car worksheet handles one car.
- Shoebox does not give tax advice. Keep all paper receipts.

## For developers

```
npm install
npm start            # build and run
npm test             # tax maths and sorting
npm run dist         # make the Windows installer in release/ (on Windows)
npm run dist:mac     # make the Mac disk image in release/ (on a Mac)
```

GitHub builds and tests the Mac app on every push to `main`. Pushing a tag such as `v1.2.0` also puts it on the Releases page.

To test the whole app, make fake scans and then run the three flows. The Claude flow uses a stand-in server, so it costs nothing.

```
node_modules/.bin/electron tests/e2e/make-scans.cjs C:/temp/scans
node tests/e2e/run.mjs offline C:/temp/scans C:/temp/run1
node tests/e2e/run.mjs claude C:/temp/scans C:/temp/run2
node tests/e2e/run.mjs manual C:/temp/scans C:/temp/run3
```
