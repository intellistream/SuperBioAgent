import { contextBridge, ipcRenderer, webUtils } from 'electron'
import { events } from '../shared/contracts/events'
import type { DesktopAPI } from '../shared/contracts/desktop'
function subscribe<T>(channel: string, callback: (s: T) => void) {
  const listener = (_: Electron.IpcRendererEvent, data: T) => callback(data)
  ipcRenderer.on(channel, listener)
  return () => ipcRenderer.removeListener(channel, listener)
}

const service: DesktopAPI = {
  isMac: process.platform === 'darwin',
  copyText: (text) => ipcRenderer.invoke(events.copyText, text),
  github: (page) => ipcRenderer.invoke(events.github, page),
  onProgress: (callback) => subscribe(events.progress, callback),
  models: {
    list: () => ipcRenderer.invoke(events.models),
    open: (kind) => ipcRenderer.invoke(events.modelOpen, kind),
    drop: (file, kind) => ipcRenderer.invoke(events.modelDrop, webUtils.getPathForFile(file), kind),
    register: (ticket, profile) => ipcRenderer.invoke(events.modelRegister, ticket, profile),
    select: (kind, key) => ipcRenderer.invoke(events.modelSelect, kind, key),
    forget: (key) => ipcRenderer.invoke(events.modelForget, key),
  },
  chat: {
    read: () => ipcRenderer.invoke(events.chatRead),
    onProgress: (callback) => subscribe(events.chatProgress, callback),
    subscribe: (callback) => subscribe(events.chatChanged, callback),
    save: (data) => ipcRenderer.invoke(events.chatSave, data),
    test: (data) => ipcRenderer.invoke(events.chatTest, data),
    remove: (id) => ipcRenderer.invoke(events.chatRemove, id),
    select: (id) => ipcRenderer.invoke(events.chatSelect, id),
    send: (req) => ipcRenderer.invoke(events.chatSend, req),
    stop: (id) => ipcRenderer.invoke(events.chatStop, id),
    clear: (id) => ipcRenderer.invoke(events.chatClear, id),
    remember: (value) => ipcRenderer.invoke(events.chatRemember, value),
  },
  read: () => ipcRenderer.invoke(events.read),
  submit: (request) => ipcRenderer.invoke(events.submit, request),
  cancel: (id) => ipcRenderer.invoke(events.cancel, id),
  remove: (id) => ipcRenderer.invoke(events.remove, id),
  clear: () => ipcRenderer.invoke(events.clear),
  result: (id) => ipcRenderer.invoke(events.result, id),
  save: (id, format) => ipcRenderer.invoke(events.save, id, format),
  configure: (patch) => ipcRenderer.invoke(events.configure, patch),
  simulateFailure: (value) => ipcRenderer.invoke(events.simulateFailure, value),
  subscribe: (callback) => subscribe(events.changed, callback),
}
contextBridge.exposeInMainWorld('superBio', service)
