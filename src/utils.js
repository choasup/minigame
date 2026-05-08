// 屏幕信息（获取一次缓存）
export const screen = (() => {
  const info = wx.getSystemInfoSync()
  return {
    width: info.windowWidth,
    height: info.windowHeight,
    pixelRatio: info.pixelRatio || 1,
    safeBottom: (info.screenHeight && info.safeArea) ? (info.screenHeight - info.safeArea.bottom) : 0
  }
})()

export function rand(min, max) { return Math.random() * (max - min) + min }
export function randInt(min, max) { return Math.floor(rand(min, max + 1)) }
export function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)) }
export function lerp(a, b, t) { return a + (b - a) * t }

export function rectsOverlap(a, b) {
  return !(a.x + a.w < b.x || b.x + b.w < a.x ||
           a.y + a.h < b.y || b.y + b.h < a.y)
}

export function pointInRect(x, y, r) {
  return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h
}

// 32-bit 字符串哈希（FNV-1a + 雪崩混合），让 "seed-0"/"seed-1" 这种相邻输入也能良好分散
export function hashSeed(str) {
  let h = 2166136261 >>> 0
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 16777619) >>> 0
  }
  h ^= h >>> 13
  h = Math.imul(h, 0x5bd1e995) >>> 0
  h ^= h >>> 15
  return h >>> 0
}

// 用 LCG 把 hash 当种子做可重现随机；先 burn 3 次进一步去相关
export function seededRandom(seed) {
  let s = (seed || 1) >>> 0
  for (let i = 0; i < 3; i++) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
  }
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 0x100000000
  }
}

export function pickFrom(arr, rng = Math.random) {
  return arr[Math.floor(rng() * arr.length)]
}

// 本地存储
const STORAGE_KEY = 'block_town_state_v1'

export function saveState(state) {
  try { wx.setStorageSync(STORAGE_KEY, JSON.stringify(state)) } catch (e) {}
}

export function loadState() {
  try {
    const raw = wx.getStorageSync(STORAGE_KEY)
    if (!raw) return null
    return JSON.parse(raw)
  } catch (e) { return null }
}

export function clearState() {
  try { wx.removeStorageSync(STORAGE_KEY) } catch (e) {}
}

export function now() { return Date.now() }
