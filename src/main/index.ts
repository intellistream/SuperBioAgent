import { app, BrowserWindow, Menu, nativeTheme, protocol, screen } from 'electron'
import { join } from 'node:path'
import { events } from '../shared/contracts/events'
import type { Theme } from '../shared/contracts/tasks'
import { Queue } from './services/queue'
import { ModelStore } from './services/models'
import { ChatService } from './services/chat'
import { windowsKeyring } from './storage/secrets'
import { registerAssets, devURL, homeURL } from './app/protocol'
import { readJson, writeJson } from './storage/json'
import { connect } from './ipc/routes'
app.setName('SuperBioAgent')
const mac = process.platform === 'darwin'
if (process.platform === 'win32') app.setAppUserModelId('org.intellistream.superbioagent')
protocol.registerSchemesAsPrivileged([
  { scheme: 'sba', privileges: { standard: true, secure: true, supportFetchAPI: true } },
])
app.commandLine.appendSwitch('disable-background-networking')

let win: BrowserWindow | null = null
let queue: Queue
function appearance(theme: Theme) {
  const dark = theme === 'dark' || (theme === 'system' && nativeTheme.shouldUseDarkColors)
  return { color: '#00000000', symbolColor: dark ? '#eef1f6' : '#282a31', height: 52 }
}
function start() {
  const filename = join(app.getPath('userData'), 'workspace-v1.json')
  let lastTheme: Theme | undefined
  queue = new Queue(
    app.getVersion(),
    (state) => {
      if (!win || win.isDestroyed()) return
      if (!mac && lastTheme !== state.settings.theme) {
        lastTheme = state.settings.theme
        win.setTitleBarOverlay(appearance(lastTheme))
      }
      win.webContents.send(events.changed, state)
    },

    (data) => writeJson(filename, data),
    undefined,
    (update) => {
      if (win && !win.isDestroyed()) win.webContents.send(events.progress, update)
    },
  )
  queue.restore(readJson(filename))
  const modelPath = app.isPackaged
    ? join(process.resourcesPath, 'models')
    : join(app.getAppPath(), 'resources', 'models')
  const models = new ModelStore(modelPath, join(app.getPath('userData'), 'models-v1.json'))
  const chat = new ChatService(
    app.getPath('userData'),
    windowsKeyring,
    (state) => {
      if (win && !win.isDestroyed()) win.webContents.send(events.chatChanged, state)
    },
    undefined,
    (update) => {
      if (win && !win.isDestroyed()) win.webContents.send(events.chatProgress, update)
    },
  )
  registerAssets()
  Menu.setApplicationMenu(
    mac
      ? Menu.buildFromTemplate([
          { role: 'appMenu' },
          { role: 'editMenu' },
          { label: '显示', submenu: [{ role: 'togglefullscreen' }] },
          { role: 'windowMenu' },
        ])
      : null,
  )
  const background = app.commandLine.hasSwitch('sba-background-test')
  const area = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea
  const minWidth = Math.min(940, area.width)
  const minHeight = Math.min(640, area.height)
  const width = Math.min(1340, Math.max(minWidth, area.width - 36))
  const height = Math.min(886, Math.max(minHeight, area.height - 40))
  const window = new BrowserWindow({
    width,
    height,
    minWidth,
    minHeight,
    show: false,
    x: Math.round(area.x + (area.width - width) / 2),
    y: Math.round(area.y + (area.height - height) / 2),
    title: 'SuperBioAgent',
    backgroundColor: '#f6f7fa',
    autoHideMenuBar: true,
    titleBarStyle: mac ? 'default' : 'hidden',
    titleBarOverlay: mac ? false : appearance(queue.snapshot().settings.theme),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      devTools: !app.isPackaged,
      webSecurity: true,
      backgroundThrottling: !background,
      spellcheck: false,
    },
  })
  win = window
  window.webContents.on('before-input-event', (event, input) => {
    if (input.type === 'keyDown' && input.key === 'F11' && !input.isAutoRepeat) {
      event.preventDefault()
      window.setFullScreen(!window.isFullScreen())
    }
  })
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  window.webContents.on('will-navigate', (event) => event.preventDefault())
  window.webContents.on('will-attach-webview', (event) => event.preventDefault())

  connect(window, homeURL, devURL, queue, models, chat)
  if (!mac)
    nativeTheme.on('updated', () => {
      if (win && !win.isDestroyed()) win.setTitleBarOverlay(appearance(queue.snapshot().settings.theme))
    })
  window.once('ready-to-show', () => {
    if (!background) window.show()
  })
  window.on('closed', () => {
    win = null
    queue.close()
    chat.close()
  })
  void window.loadURL(devURL || homeURL)
}
if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (win) {
      if (win.isMinimized()) win.restore()
      win.show()
      win.focus()
    }
  })
  app.whenReady().then(start)
  app.on('window-all-closed', () => app.quit())
}
