import fs from 'node:fs'
import path from 'node:path'
import { app, BrowserWindow, dialog, ipcMain, Menu, net, protocol, safeStorage, shell } from 'electron'
import { pathToFileURL } from 'node:url'
import type { AppSettings, Library, Reader, ScanFile } from '../shared/types'
import { checkKey, ReadError, readPages } from './claude'
import * as out from './exports'
import { devLangPath, readImage, stopOcr } from './ocr'
import { Store } from './store'

protocol.registerSchemesAsPrivileged([{ scheme: 'shoebox', privileges: { standard: true, secure: true, supportFetchAPI: true } }])
if (process.env.SHOEBOX_TEST_DIR) app.setPath('userData', path.join(process.env.SHOEBOX_TEST_DIR, 'app'))
if (!app.requestSingleInstanceLock()) app.quit()

const settingsFile = () => path.join(app.getPath('userData'), 'settings.json')
interface Saved { key?: string; reader?: Reader }
const readSaved = (): Saved => { try { return JSON.parse(fs.readFileSync(settingsFile(), 'utf8')) } catch { return {} } }
const writeSaved = (s: Saved) => { fs.mkdirSync(path.dirname(settingsFile()), { recursive: true }); fs.writeFileSync(settingsFile(), JSON.stringify(s)) }
function getKey(): string | null { const k = readSaved().key; if (!k) return null; try { return safeStorage.decryptString(Buffer.from(k, 'base64')) } catch { return null } }

let store: Store
let win: BrowserWindow | null = null
const mac = process.platform === 'darwin'
const MAC_ACCESS = 'Open System Settings, then Privacy & Security, then Files & Folders, and turn on Documents under Shoebox. Then open Shoebox again.'
const today = () => new Date().toLocaleDateString('en-CA')
const settings = (): AppSettings => { const k = getKey() !== null, r = readSaved().reader; return { hasKey: k, reader: k ? r ?? 'claude' : r === 'manual' ? 'manual' : 'offline', folder: store.root, version: app.getVersion() } }

type Result<T> = { ok: true; value: T } | { ok: false; error: string; stop?: boolean }
/** Every call answers with a message a person can read, never a raw error. */
function handle<A extends unknown[], T>(name: string, fn: (...a: A) => T | Promise<T>) {
  ipcMain.handle(name, async (e, ...a): Promise<Result<T>> => {
    if (e.senderFrame !== win?.webContents.mainFrame) return { ok: false, error: 'Not allowed' }
    try { return { ok: true, value: await fn(...(a as A)) } } catch (err) {
      if (err instanceof ReadError) return { ok: false, error: err.message, stop: err.stop }
      const code = (err as NodeJS.ErrnoException)?.code
      console.error(name, err)
      if (code === 'EBUSY' || code === 'EPERM' || code === 'EACCES') return { ok: false, error: mac ? `Your Mac wouldn’t let Shoebox use that file or folder. If the file is open in another program, close it and try again. If that doesn’t help: ${MAC_ACCESS}` : 'Windows wouldn’t let Shoebox save that file. If it is open in another program, close it and try again.' }
      if (code === 'ENOSPC') return { ok: false, error: 'This computer is out of storage space. Free some up and try again.' }
      return { ok: false, error: err instanceof Error && err.message ? err.message : 'Something went wrong. Please try again.' }
    }
  })
}

function register() {
  handle('load', () => ({ ...store.load(), settings: settings() }))
  handle('save', (lib: Library) => store.save(lib))
  ipcMain.on('save-now', (e, lib: Library) => { try { store.save(lib); e.returnValue = true } catch (err) { console.error(err); e.returnValue = false } })
  handle('import', (paths: string[], known: string[]) => store.import(paths, known))
  handle('pick', async (kind: 'files' | 'folder') => {
    const r = await dialog.showOpenDialog(win!, kind === 'folder' ? { title: 'Choose a folder of scans', message: 'Choose a folder of scans', properties: ['openDirectory'] } : { title: 'Choose your scans', message: 'Choose your scans', properties: ['openFile', 'multiSelections'], filters: [{ name: 'Scans and photos', extensions: ['pdf', 'jpg', 'jpeg', 'png', 'tif', 'tiff', 'heic', 'heif', 'webp', 'bmp', 'gif'] }] })
    return r.canceled ? [] : r.filePaths
  })
  handle('original', (id: string, ext: string) => new Uint8Array(fs.readFileSync(store.original(id, ext))))
  handle('save-page', (id: string, n: number, jpeg: Uint8Array, text: string) => { fs.writeFileSync(store.page(id, n), jpeg); if (text) fs.writeFileSync(store.page(id, n, 'txt'), text) })
  handle('remove-file', (f: ScanFile) => store.remove(f))
  handle('read-claude', async (f: ScanFile, profile: Library['profile']) => {
    const key = getKey(); if (!key) throw new ReadError('Add your Claude key in Settings first.', true)
    return readPages(key, Array.from({ length: f.pageCount }, (_, i) => ({ n: i + 1, jpeg: fs.readFileSync(store.page(f.id, i + 1)) })), profile)
  })
  handle('read-offline', async (f: ScanFile) => {
    const lang = app.isPackaged ? path.join(process.resourcesPath, 'ocr') : devLangPath(app.getAppPath())
    const pages: string[] = []
    for (let n = 1; n <= f.pageCount; n++) {
      const t = store.page(f.id, n, 'txt')
      pages.push(fs.existsSync(t) ? fs.readFileSync(t, 'utf8') : await readImage(store.page(f.id, n), lang).catch((e: Error) => { console.error(e); throw new ReadError('This scan couldn’t be read. Try again, or type it in yourself.') }))
    }
    return pages
  })
  handle('set-key', async (key: string) => {
    const k = key.trim()
    if (!/^sk-ant-/.test(k)) throw new ReadError('That doesn’t look like a Claude key. It should start with “sk-ant-”.')
    if (!safeStorage.isEncryptionAvailable()) throw new ReadError(`${mac ? 'Your Mac' : 'Windows'} can’t store the key safely on this computer, so it was not saved.`)
    await checkKey(k)
    writeSaved({ ...readSaved(), key: safeStorage.encryptString(k).toString('base64'), reader: 'claude' }); return settings()
  })
  handle('clear-key', () => { writeSaved({ reader: readSaved().reader === 'manual' ? 'manual' : 'offline' }); return settings() })
  handle('set-reader', (reader: Reader) => { writeSaved({ ...readSaved(), reader }); return settings() })

  const saveAs = async (name: string, ext: string, label: string) => {
    if (process.env.SHOEBOX_TEST_DIR) return path.join(process.env.SHOEBOX_TEST_DIR, `${name}.${ext}`)
    const r = await dialog.showSaveDialog(win!, { defaultPath: path.join(app.getPath('documents'), `${name}.${ext}`), filters: [{ name: label, extensions: [ext] }] })
    return r.canceled ? '' : r.filePath
  }
  const pickFolder = async (title: string) => {
    if (process.env.SHOEBOX_TEST_DIR) return process.env.SHOEBOX_TEST_DIR
    const r = await dialog.showOpenDialog(win!, { title, message: title, buttonLabel: 'Save here', properties: ['openDirectory', 'createDirectory'] })
    return r.canceled ? '' : r.filePaths[0]
  }
  handle('export', async (what: 'excel' | 'pdf' | 'folder' | 'letter', lib: Library, year: number, headingId?: string) => {
    if (what === 'folder') { const d = await pickFolder('Where should the folder go?'); return d ? out.sortedFolder(lib, year, d, store, today()) : '' }
    if (what === 'letter') { const f = await saveAs(`Receipts ${year} ${headingId}`, 'pdf', 'PDF'); if (f) await out.letterPdf(lib, year, headingId!, f, store); return f }
    const f = what === 'excel' ? await saveAs(`Receipts and totals ${year}`, 'xlsx', 'Excel') : await saveAs(`Tax summary ${year}`, 'pdf', 'PDF')
    if (f) await (what === 'excel' ? out.excel(lib, year, f) : out.summaryPdf(lib, year, f, today()))
    return f
  })
  handle('backup', async () => {
    const d = await pickFolder('Where should the backup go? A USB stick is a good choice.'); if (!d) return ''
    if (inside(d, store.root)) throw new ReadError('Choose a place outside the Shoebox folder.')
    let to = path.join(d, `Shoebox backup ${today()}`), i = 2; while (fs.existsSync(to)) to = path.join(d, `Shoebox backup ${today()} (${i++})`)
    await fs.promises.cp(store.root, to, { recursive: true })
    // Open the copy the same way the app would, so a bad backup is caught now and not when it is needed.
    new Store(to).load(); return to
  })
  handle('restore', async () => {
    const r = await dialog.showOpenDialog(win!, { title: 'Choose a Shoebox backup folder', message: 'Choose a Shoebox backup folder', properties: ['openDirectory'] }); if (r.canceled) return false
    const from = r.filePaths[0]
    if (!fs.existsSync(path.join(from, 'shoebox-data.json'))) throw new ReadError('That folder isn’t a Shoebox backup. Look for one named “Shoebox backup” and a date.')
    if (inside(from, store.root)) throw new ReadError('Choose a backup outside the Shoebox folder.')
    // Copy first, then swap, so a failed copy changes nothing. What was here before is kept beside it.
    const temp = `${store.root} (restoring)`; await fs.promises.rm(temp, { recursive: true, force: true }); await fs.promises.cp(from, temp, { recursive: true }); new Store(temp).load()
    const old = `${store.root} (before restore ${Date.now()})`; fs.renameSync(store.root, old) 
    try { fs.renameSync(temp, store.root) } catch (e) { fs.renameSync(old, store.root); throw e }
    return true
  })
  handle('open-folder', () => shell.openPath(store.root).then(() => undefined))
  handle('show', (p: string) => { shell.showItemInFolder(p) })
  handle('open-link', (url: string) => { const h = new URL(url); if (h.protocol === 'https:' && ['www.canada.ca', 'platform.claude.com'].includes(h.hostname)) return shell.openExternal(url) })
}
const inside = (child: string, parent: string) => { const r = path.relative(parent, child); return r === '' || (!r.startsWith('..') && !path.isAbsolute(r)) }

function open() {
  win = new BrowserWindow({
    width: 1320, height: 860, minWidth: 940, minHeight: 640, show: false, backgroundColor: '#f3f6f4', title: 'Shoebox', autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false, backgroundThrottling: false },
  })
  // On a Mac the first menu is always the app's own, and Quit lives there.
  Menu.setApplicationMenu(Menu.buildFromTemplate([...(mac ? [{ role: 'appMenu' as const }] : []), { role: 'editMenu' }, { label: 'View', submenu: [{ role: 'zoomIn', accelerator: 'CommandOrControl+=' }, { role: 'zoomOut' }, { role: 'resetZoom' }, { role: 'togglefullscreen' }] }, ...(mac ? [{ role: 'windowMenu' as const }] : [])]))
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (e) => e.preventDefault())
  win.webContents.session.setPermissionRequestHandler((_w, perm, cb) => cb(perm === 'clipboard-sanitized-write'))
  win.once('ready-to-show', () => { if (!process.env.SHOEBOX_TEST_HIDE) win?.show() })
  win.on('closed', () => { win = null })
  void win.loadURL('shoebox://app/index.html')
}

app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus() } })
app.whenReady().then(() => {
  try { store = new Store(process.env.SHOEBOX_TEST_DIR ? path.join(process.env.SHOEBOX_TEST_DIR, 'library') : path.join(app.getPath('documents'), 'Shoebox Receipts')) } catch (e) {
    // A Mac asks before an app may use Documents. If the answer was no, say how to change it instead of never opening.
    console.error(e); dialog.showErrorBox('Shoebox can’t open its folder', `Shoebox keeps your receipts in Documents, and it isn’t allowed in.\n\n${mac ? MAC_ACCESS : 'Check that you can save files in Documents, then open Shoebox again.'}`); app.quit(); return
  }
  // shoebox://app/... is the window itself. shoebox://page/<file id>/<page number> is a scan.
  const ui = path.join(__dirname, '../renderer')
  protocol.handle('shoebox', async (req) => {
    try {
      const u = new URL(req.url)
      if (u.hostname === 'page') { const [id, n] = u.pathname.slice(1).split('/'); return await net.fetch(pathToFileURL(store.page(id, Number(n))).href) }
      const file = path.join(ui, decodeURIComponent(u.pathname))
      if (u.hostname === 'app' && inside(file, ui)) return await net.fetch(pathToFileURL(file).href)
    } catch { /* falls through to not found */ }
    return new Response('', { status: 404 })
  })
  register(); open()
})
app.on('window-all-closed', () => { void stopOcr().finally(() => app.quit()) })
