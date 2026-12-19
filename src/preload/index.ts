import { contextBridge, ipcRenderer } from 'electron'
import type { IpcRendererEvent } from 'electron'
import type { AppData, DirectoryListing, FileKind } from '../shared/types'

const api = {
  loadData: (): Promise<AppData> => ipcRenderer.invoke('data:load'),
  saveData: (data: AppData): Promise<AppData> => ipcRenderer.invoke('data:save', data),
  getDataDir: (): Promise<string> => ipcRenderer.invoke('app:dataDir'),
  openDataDir: (): Promise<boolean> => ipcRenderer.invoke('app:openDataDir'),
  listDirectory: (directoryPath: string | undefined, kind: FileKind): Promise<DirectoryListing> =>
    ipcRenderer.invoke('fs:listDirectory', directoryPath, kind),
  pickCover: (sourcePath: string): Promise<string> => ipcRenderer.invoke('cover:pick', sourcePath),
  exportData: (directory: string, fileName: string): Promise<string> =>
    ipcRenderer.invoke('data:export', { directory, fileName }),
  importData: (filePath: string): Promise<AppData> => ipcRenderer.invoke('data:import', filePath),
  minimizeWindow: (): Promise<void> => ipcRenderer.invoke('window:minimize'),
  toggleMaximizeWindow: (): Promise<boolean> => ipcRenderer.invoke('window:toggleMaximize'),
  closeWindow: (): Promise<void> => ipcRenderer.invoke('window:close'),
  isWindowMaximized: (): Promise<boolean> => ipcRenderer.invoke('window:isMaximized'),
  onWindowMaximizeChange: (callback: (maximized: boolean) => void) => {
    const listener = (_event: IpcRendererEvent, maximized: boolean) => callback(maximized)
    ipcRenderer.on('window:maximizeChanged', listener)
    return () => {
      ipcRenderer.removeListener('window:maximizeChanged', listener)
    }
  }
}

contextBridge.exposeInMainWorld('api', api)

export type GameRecordApi = typeof api
