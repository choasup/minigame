export const screen = (() => {
  const info = wx.getSystemInfoSync()
  return {
    width: info.windowWidth,
    height: info.windowHeight,
    pixelRatio: info.pixelRatio || 1
  }
})()

export function rand(min, max) {
  return Math.random() * (max - min) + min
}

export function randInt(min, max) {
  return Math.floor(rand(min, max + 1))
}

export function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v))
}

export function rectsOverlap(a, b) {
  return !(a.x + a.w < b.x ||
           b.x + b.w < a.x ||
           a.y + a.h < b.y ||
           b.y + b.h < a.y)
}

const STORAGE_KEY = 'best_score_v1'

export function loadBestScore() {
  try {
    const v = wx.getStorageSync(STORAGE_KEY)
    return Number(v) || 0
  } catch (e) {
    return 0
  }
}

export function saveBestScore(score) {
  try {
    wx.setStorageSync(STORAGE_KEY, score)
  } catch (e) {}
}
