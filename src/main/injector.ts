import type { WebContents } from 'electron'
import type { SendResult, SiteConfig } from '../shared/ipc'

/** 注入结果：verified 表示文本是否真正写入了输入框（站点可能忽略合成事件） */
type InjectOutcome = Omit<SendResult, 'id'> & { verified?: boolean }

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * 等待页面加载就绪。若正在加载则等待 did-stop-loading，超时返回错误。
 */
function waitForReady(wc: WebContents, timeoutMs = 15000): Promise<void> {
  if (!wc.isLoading()) return Promise.resolve()
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      cleanup()
      reject(new Error('页面加载超时，请稍后重试'))
    }, timeoutMs)
    const onLoad = (): void => {
      cleanup()
      resolve()
    }
    const cleanup = (): void => {
      clearTimeout(timer)
      wc.removeListener('did-stop-loading', onLoad)
    }
    wc.once('did-stop-loading', onLoad)
  })
}

/** 输入框定位代码（js 注入与键盘模拟两种模式共用，依赖脚本内的 CONFIG 常量） */
const INPUT_FINDER = `
  const isVisible = (el) => {
    const rect = el.getBoundingClientRect();
    if (rect.width < 20 || rect.height < 15) return false;
    const style = window.getComputedStyle(el);
    return style.display !== 'none' && style.visibility !== 'hidden';
  };

  const findInput = () => {
    for (const sel of CONFIG.inputSelectors || []) {
      try {
        const found = Array.from(document.querySelectorAll(sel)).filter(isVisible);
        if (found.length > 0) return found[found.length - 1];
      } catch (e) { /* 非法选择器，跳过 */ }
    }
    // 通用兜底检测：聊天输入框通常是页面下部最大的可见输入元素
    const candidates = [];
    const consider = (el, type) => {
      if (!el || !isVisible(el)) return;
      const r = el.getBoundingClientRect();
      candidates.push({ el, type, area: r.width * r.height, top: r.top });
    };
    document.querySelectorAll('textarea').forEach((el) => consider(el, 'textarea'));
    document.querySelectorAll('input:not([type]), input[type="text"]').forEach((el) => consider(el, 'input'));
    document.querySelectorAll('[contenteditable="true"], [contenteditable=""]').forEach((el) => consider(el, 'contenteditable'));
    document.querySelectorAll('[role="textbox"]').forEach((el) => {
      if (el.tagName !== 'TEXTAREA' && el.tagName !== 'INPUT') consider(el, 'contenteditable');
    });
    if (candidates.length === 0) return null;
    candidates.sort((a, b) => {
      if (Math.abs(b.area - a.area) > 4000) return b.area - a.area;
      return b.top - a.top;
    });
    return candidates[0].el;
  };
`

/**
 * 构建注入脚本。脚本为自执行函数，逻辑：
 * 1. 按站点配置选择器找输入框，失败则通用兜底检测（可见的最大输入框、位置靠下优先）
 * 2. 兼容 React 受控组件的填值方式（原生 value setter / execCommand insertText）
 * 3. 验证文本是否真正写入（千问等站点会忽略 isTrusted=false 的合成事件）
 * 4. 触发发送：配置按钮 → Enter 键完整序列
 */
export function buildInjectionScript(text: string, config: SiteConfig): string {
  const cfg = JSON.stringify(config)
  const txt = JSON.stringify(text)
  return `(() => {
  'use strict';
  const CONFIG = ${cfg};
  const TEXT = ${txt};
  const result = { success: false, method: 'none', error: null, verified: undefined };
${INPUT_FINDER}
  const setValue = (input) => {
    const tag = input.tagName;
    if (tag === 'TEXTAREA' || tag === 'INPUT') {
      // React 等框架拦截了 value 属性，必须用原生 setter + 派发 input 事件
      const proto = tag === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
      const desc = Object.getOwnPropertyDescriptor(proto, 'value');
      desc.set.call(input, TEXT);
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
      return 'native-setter';
    }
    if (input.isContentEditable) {
      input.focus();
      const selection = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(input);
      range.collapse(false);
      selection.removeAllRanges();
      selection.addRange(range);
      try {
        if (document.execCommand('insertText', false, TEXT)) return 'exec-command';
      } catch (e) { /* 继续兜底 */ }
      input.dispatchEvent(new InputEvent('beforeinput', { inputType: 'insertText', data: TEXT, bubbles: true, cancelable: true }));
      input.dispatchEvent(new InputEvent('input', { inputType: 'insertText', data: TEXT, bubbles: true }));
      return 'beforeinput';
    }
    return 'unsupported';
  };

  const makeEnterEvent = (type) => {
    const ev = new KeyboardEvent(type, { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true });
    try {
      Object.defineProperty(ev, 'keyCode', { get: () => 13 });
      Object.defineProperty(ev, 'which', { get: () => 13 });
    } catch (e) { /* 某些环境只读，忽略 */ }
    return ev;
  };

  const triggerSend = (input) => {
    if (CONFIG.sendButtonSelector) {
      try {
        const btn = Array.from(document.querySelectorAll(CONFIG.sendButtonSelector)).find(isVisible);
        if (btn) { btn.click(); return 'button-configured'; }
      } catch (e) { /* 非法选择器 */ }
    }
    if (CONFIG.sendByEnter !== false) {
      input.dispatchEvent(makeEnterEvent('keydown'));
      input.dispatchEvent(makeEnterEvent('keypress'));
      input.dispatchEvent(makeEnterEvent('keyup'));
      return 'enter-key';
    }
    return 'none';
  };

  const input = findInput();
  if (!input) {
    result.error = '未找到输入框，可在「站点设置」中配置自定义选择器';
    return result;
  }
  input.focus();
  const method = setValue(input);
  if (method === 'unsupported') {
    result.error = '该输入框类型暂不支持自动输入';
    return result;
  }
  result.method = method;
  // 稍等页面框架完成状态更新，再验证写入结果并触发发送
  return new Promise((resolve) => {
    setTimeout(() => {
      // 验证文本是否真正进入输入框：千问等站点会忽略合成事件，值会被弹回
      const current = typeof input.value === 'string' ? input.value : (input.textContent || '');
      const probe = TEXT.split('\\n').map((s) => s.trim()).filter(Boolean)[0] || TEXT;
      result.verified = String(current).includes(probe);
      if (!result.verified) {
        result.error = '站点拒绝了脚本注入，将改用键盘模拟重试';
        resolve(result);
        return;
      }
      const sendMethod = triggerSend(input);
      if (sendMethod === 'none') {
        result.error = '未找到发送方式，可在「站点设置」中配置发送按钮选择器';
      } else {
        result.success = true;
        result.method = method + '+' + sendMethod;
      }
      resolve(result);
    }, 200);
  });
})()`
}

/** 定位并 focus 输入框（键盘模拟模式使用），返回是否找到 */
function buildFocusScript(config: SiteConfig): string {
  const cfg = JSON.stringify(config)
  return `(() => {
  'use strict';
  const CONFIG = ${cfg};
${INPUT_FINDER}
  const input = findInput();
  if (!input) return { found: false };
  input.focus();
  return { found: true };
})()`
}

/** 点击配置的发送按钮（键盘模拟模式优先用按钮，其次 Enter 键） */
function buildClickSendButtonScript(config: SiteConfig): string {
  const cfg = JSON.stringify(config)
  return `(() => {
  'use strict';
  const CONFIG = ${cfg};
${INPUT_FINDER}
  if (!CONFIG.sendButtonSelector) return false;
  try {
    const btn = Array.from(document.querySelectorAll(CONFIG.sendButtonSelector)).find(isVisible);
    if (btn) { btn.click(); return true; }
  } catch (e) { /* 非法选择器 */ }
  return false;
})()`
}

/**
 * 键盘模拟发送：使用 Electron 可信输入 API（insertText / sendInputEvent），
 * 事件 isTrusted=true，可绕过千问等站点对合成事件的限制。
 * 注意：需要键盘焦点，调用方必须保证同一时刻只有一个视图在执行（互斥）。
 */
export async function keyboardSend(
  wc: WebContents,
  text: string,
  config: SiteConfig
): Promise<InjectOutcome> {
  try {
    await waitForReady(wc)
  } catch (err) {
    return {
      success: false,
      method: 'keyboard-not-ready',
      error: err instanceof Error ? err.message : String(err)
    }
  }
  try {
    // 1. 键盘焦点切到该视图，并 focus 到输入框
    wc.focus()
    const focusRes = (await wc.executeJavaScript(buildFocusScript(config), true)) as {
      found: boolean
    } | null
    if (!focusRes || !focusRes.found) {
      return {
        success: false,
        method: 'keyboard',
        error: '未找到输入框，可在「站点设置」中配置自定义选择器'
      }
    }

    // 2. 清空已有内容（与 js 模式的覆盖语义保持一致）
    wc.selectAll()
    await sleep(30)
    wc.sendInputEvent({ type: 'keyDown', keyCode: 'Delete' })
    wc.sendInputEvent({ type: 'keyUp', keyCode: 'Delete' })
    await sleep(60)

    // 3. 以可信输入插入文本（走 IME 提交路径，等同真实键入）
    wc.insertText(text)
    await sleep(250)

    // 4. 触发发送：配置按钮优先，否则真实 Enter 键
    if (config.sendButtonSelector) {
      const clicked = (await wc.executeJavaScript(buildClickSendButtonScript(config), true)) as boolean
      if (clicked) return { success: true, method: 'keyboard-insert-text+button' }
    }
    if (config.sendByEnter !== false) {
      wc.sendInputEvent({ type: 'keyDown', keyCode: 'Enter' })
      wc.sendInputEvent({ type: 'keyUp', keyCode: 'Enter' })
      return { success: true, method: 'keyboard-insert-text+enter' }
    }
    return {
      success: false,
      method: 'keyboard-insert-text',
      error: '未找到发送方式，可在「站点设置」中配置发送按钮选择器'
    }
  } catch (err) {
    return { success: false, method: 'keyboard-exception', error: String(err) }
  }
}

/**
 * 对指定 webContents 执行注入发送，返回发送结果。
 */
export async function injectSend(
  wc: WebContents,
  text: string,
  config: SiteConfig
): Promise<InjectOutcome> {
  try {
    await waitForReady(wc)
  } catch (err) {
    return { success: false, method: 'not-ready', error: err instanceof Error ? err.message : String(err) }
  }
  try {
    const outcome = (await wc.executeJavaScript(buildInjectionScript(text, config), true)) as InjectOutcome
    if (typeof outcome !== 'object' || outcome === null) {
      return { success: false, method: 'bad-result', error: '注入脚本返回了意外的结果' }
    }
    return outcome
  } catch (err) {
    return { success: false, method: 'exception', error: String(err) }
  }
}
