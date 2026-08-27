/**
 * IPC 通道常量与跨进程共享的数据类型。
 * 主进程、预加载脚本、渲染进程三方共同依赖此文件。
 */

/** 所有 IPC 通道名称常量 */
export const IPC = {
  // renderer -> main (invoke/handle)
  VIEW_CREATE: 'view:create',
  VIEW_DESTROY: 'view:destroy',
  VIEW_UPDATE_BOUNDS: 'view:update-bounds',
  VIEW_SET_VISIBLE: 'view:set-visible',
  VIEW_RELOAD: 'view:reload',
  VIEW_NAV_BACK: 'view:nav-back',
  VIEW_NAV_FORWARD: 'view:nav-forward',
  VIEW_LOAD_URL: 'view:load-url',
  VIEW_SEND_MESSAGE: 'view:send-message',

  // main -> renderer (push)
  VIEW_STATE_CHANGED: 'view:state-changed'
} as const

export type IpcChannel = (typeof IPC)[keyof typeof IPC]

/** 视图唯一标识 */
export type ViewId = string

/** 视图边界（相对于主窗口内容区，逻辑像素 / CSS 像素，禁止乘 DPR） */
export interface ViewBounds {
  x: number
  y: number
  width: number
  height: number
}

/** 发送状态 */
export type SendStatus = 'idle' | 'sending' | 'success' | 'error'

/** 视图状态（主进程持有真相，推送给渲染进程用于渲染卡片头部） */
export interface ViewState {
  id: ViewId
  url: string
  title: string
  isLoading: boolean
  canGoBack: boolean
  canGoForward: boolean
}

/** 渲染进程 -> 主进程：创建视图请求 */
export interface CreateViewRequest {
  id: ViewId
  url: string
}

/** 渲染进程 -> 主进程：更新视图边界与可见性 */
export interface BoundsUpdate {
  id: ViewId
  bounds: ViewBounds
  /** 可选，若提供则同时设置可见性（放大模式下其他视图隐藏） */
  visible?: boolean
}

/**
 * 发送模式：
 * - js：executeJavaScript 注入脚本（默认，速度快）
 * - keyboard：模拟真实键盘输入（isTrusted=true，适合限制合成事件的站点，如千问）
 */
export type SendMode = 'js' | 'keyboard'

/** 站点配置：决定注入脚本如何定位输入框与触发发送 */
export interface SiteConfig {
  /** 输入框选择器，按优先级排序 */
  inputSelectors: string[]
  /** 发送按钮选择器（为空则走通用检测或 Enter 键） */
  sendButtonSelector?: string
  /** 是否通过 Enter 键发送（默认 true） */
  sendByEnter: boolean
  /** 发送模式（默认 js；js 注入失败时主进程会自动回退 keyboard） */
  sendMode?: SendMode
}

/** 用户可对某站点做的部分覆盖 */
export type SiteConfigOverride = Partial<SiteConfig>

/** 渲染进程 -> 主进程：发送消息请求 */
export interface SendRequest {
  id: ViewId
  text: string
  /** 可选：覆盖默认站点配置（来自用户自定义） */
  siteConfig?: SiteConfigOverride
}

/** 主进程 -> 渲染进程：发送结果 */
export interface SendResult {
  id: ViewId
  success: boolean
  /** 使用的输入/发送方法描述，便于调试 */
  method: string
  error?: string
}
