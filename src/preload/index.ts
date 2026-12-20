import { contextBridge, ipcRenderer } from 'electron'
import type { IpcRendererEvent } from 'electron'
import type {
  AppData,
  CoverCandidate,
  DirectoryListing,
  FileKind,
  RunningProcess,
  TrackerState
} from '../shared/types'

const api = {
  loadData: (): Promise<AppData> => ipcRenderer.invoke('data:load'),
  saveData: (data: AppData): Promise<AppData> => ipcRenderer.invoke('data:save', data),
  getDataDir: (): Promise<string> => ipcRenderer.invoke('app:dataDir'),
  openDataDir: (): Promise<boolean> => ipcRenderer.invoke('app:openDataDir'),
  listDirectory: (directoryPath: string | undefined, kind: FileKind): Promise<DirectoryListing> =>
    ipcRenderer.invoke('fs:listDirectory', directoryPath, kind),
  pickCover: (sourcePath: string): Promise<string> => ipcRenderer.invoke('cover:pick', sourcePath),
  searchCovers: (keyword: string): Promise<CoverCandidate[]> => ipcRenderer.invoke('cover:search', keyword),
  searchCoversByAppId: (appId: string): Promise<CoverCandidate[]> =>
    ipcRenderer.invoke('cover:searchByAppId', appId),
  commitCoverPreview: (preview: string): Promise<string> =>
    ipcRenderer.invoke('cover:commitPreview', preview),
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
  },
  getTrackerState: (): Promise<TrackerState> => ipcRenderer.invoke('tracker:state'),
  listRunningProcesses: (): Promise<RunningProcess[]> => ipcRenderer.invoke('tracker:processes'),
  setAutoTrack: (enabled: boolean): Promise<TrackerState> => ipcRenderer.invoke('tracker:setEnabled', enabled),
  getAutoLaunch: (): Promise<{ enabled: boolean; system: boolean }> => ipcRenderer.invoke('system:autoLaunch'),
  setAutoLaunch: (enabled: boolean): Promise<{ enabled: boolean; system: boolean }> =>
    ipcRenderer.invoke('system:setAutoLaunch', enabled),
  onTrackerState: (callback: (state: TrackerState) => void) => {
    const listener = (_event: IpcRendererEvent, state: TrackerState) => callback(state)
    ipcRenderer.on('tracker:state', listener)
    return () => {
      ipcRenderer.removeListener('tracker:state', listener)
    }
  },
  onTrackerDataChanged: (callback: () => void) => {
    const listener = () => callback()
    ipcRenderer.on('tracker:dataChanged', listener)
    return () => {
      ipcRenderer.removeListener('tracker:dataChanged', listener)
    }
  }
}

contextBridge.exposeInMainWorld('api', api)

export type GameRecordApi = typeof api
