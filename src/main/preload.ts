import { contextBridge, ipcRenderer, webUtils } from 'electron'
const names = ['load', 'save', 'import', 'pick', 'original', 'save-page', 'remove-file', 'read-claude', 'read-offline', 'set-key', 'clear-key', 'set-reader', 'export', 'backup', 'restore', 'open-folder', 'show', 'open-link'] as const
contextBridge.exposeInMainWorld('shoebox', {
  call: (name: (typeof names)[number], ...args: unknown[]) => (names.includes(name) ? ipcRenderer.invoke(name, ...args) : Promise.resolve({ ok: false, error: 'Not allowed' })),
  saveNow: (lib: unknown) => ipcRenderer.sendSync('save-now', lib),
  pathOf: (f: File) => webUtils.getPathForFile(f),
})
