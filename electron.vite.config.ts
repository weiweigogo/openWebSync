import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin()]
  },
  preload: {
    plugins: [externalizeDepsPlugin()],
    build: {
      rollupOptions: {
        // 输出 CommonJS，保证 sandbox 环境下 preload 可用
        output: {
          format: 'cjs',
          entryFileNames: '[name].js',
          inlineDynamicImports: true
        }
      }
    }
  },
  renderer: {
    plugins: [react()],
    server: {
      // 固定端口：localStorage 按源（含端口）隔离，端口漂移会导致本地配置「丢失」
      port: 5173,
      strictPort: true
    }
  }
})
