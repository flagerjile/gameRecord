import type { GameRecordApi } from './index'

declare global {
  interface Window {
    api: GameRecordApi
  }
}

export {}
