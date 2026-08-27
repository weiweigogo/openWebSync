import { join } from 'node:path'
import { app, BrowserWindow, ipcMain } from 'electron'
// OpenWebSync 主进程入口
import { IPC } from '../shared/ipc'
import type {
  BoundsUpdate,
  CreateViewRequest,
  SendRequest,
  ViewState
} from '../shared/ipc'
import { ViewManager } from './viewManager'

let mainWindow: BrowserWindow | null = null
let viewManager: ViewManager | null = null

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1320,
    height: 880,
    minWidth: 940,
    minHeight: 620,
    title: 'OpenWebSync',
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })

  viewManager = new ViewManager(mainWindow)

  mainWindow.on('closed', () => {
    viewManager?.destroyAll()
    viewManager = null
    mainWindow = null
  })

  // 开发模式加载 dev server，生产模式加载打包后的 renderer
  if (process.env['ELECTRON_RENDERER_URL']) {
    void mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    void mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

function registerIpc(): void {
  const manager = (): ViewManager | null => viewManager

  ipcMain.handle(IPC.VIEW_CREATE, (_e, req: CreateViewRequest): ViewState | null => {
    return manager()?.create(req.id, req.url) ?? null
  })

  ipcMain.handle(IPC.VIEW_DESTROY, (_e, req: { id: string }): void => {
    manager()?.destroy(req.id)
  })

  ipcMain.handle(IPC.VIEW_UPDATE_BOUNDS, (_e, req: BoundsUpdate): void => {
    manager()?.updateBounds(req)
  })

  ipcMain.handle(IPC.VIEW_SET_VISIBLE, (_e, req: { id: string; visible: boolean }): void => {
    manager()?.setVisible(req.id, req.visible)
  })

  ipcMain.handle(IPC.VIEW_RELOAD, (_e, req: { id: string }): void => {
    manager()?.reload(req.id)
  })

  ipcMain.handle(IPC.VIEW_NAV_BACK, (_e, req: { id: string }): void => {
    manager()?.goBack(req.id)
  })

  ipcMain.handle(IPC.VIEW_NAV_FORWARD, (_e, req: { id: string }): void => {
    manager()?.goForward(req.id)
  })

  ipcMain.handle(IPC.VIEW_LOAD_URL, (_e, req: { id: string; url: string }): void => {
    manager()?.loadUrl(req.id, req.url)
  })

  ipcMain.handle(IPC.VIEW_SEND_MESSAGE, (_e, req: SendRequest) => {
    const m = manager()
    if (!m) return { id: req.id, success: false, method: 'no-manager', error: '主窗口未就绪' }
    return m.send(req.id, req.text, req.siteConfig)
  })
}

app.whenReady().then(() => {
  registerIpc()
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
