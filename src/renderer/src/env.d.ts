/// <reference types="vite/client" />

import type { ElectronApi } from '../../preload/index'

declare global {
  interface Window {
    /** preload 通过 contextBridge 暴露的桥接 API */
    api: ElectronApi
  }
}

export {}
