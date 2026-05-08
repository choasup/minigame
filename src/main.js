// 《方块小镇 · AI 居民》主入口
// - 全 Canvas 绘制；零图片素材
// - 8×10 网格 + 方块放置 + 居民 + 心情币 + 本地存档

import { screen, pointInRect, saveState, loadState, now as nowMs } from './utils.js'
import { drawText, drawPanel, drawButton, roundRect } from './ui.js'
import { BLOCK_TYPES, drawGrass, drawBlock } from './blocks.js'
import { drawAvatar, drawCitizenSprite, updateCitizenWalk, greetCitizen, xpToNextLevel } from './citizens.js'
import { dailyQuote, randomQuote } from './dialog.js'
import { Town, dayPhase, isNightTime } from './town.js'
import * as Particles from './particles.js'
import { ensureTask, bumpMetric, claimTask } from './tasks.js'
import { spawnVisitor, pickNextVisitorAt, isVisitorExpired, welcomeVisitor } from './visitor.js'

// ====== 主体状态 ======
const game = {
  canvas: null,
  ctx: null,
  time: 0,         // 累计运行时间（秒）
  lastT: 0,
  town: null,
  // 网格在屏幕上的几何
  grid: { x: 0, y: 0, cellSize: 0, w: 0, h: 0 },
  // UI 模式
  mode: 'idle',          // idle | build | demolish
  selectedBlock: null,   // 当前选中的方块类型
  modal: null,           // null | 'shop' | 'citizen' | 'menu'
  modalData: null,       // 模态参数
  toast: null,           // {text, until}
  bubbles: [],           // 居民头顶冒泡台词 [{citizenId, text, until}]
  // 按钮缓存
  buttons: {},
  // 引导
  showIntroTip: true,
  introTipUntil: 0
}

// ====== 启动 ======
function boot() {
  const canvas = wx.createCanvas()
  canvas.width = screen.width
  canvas.height = screen.height
  game.canvas = canvas
  game.ctx = canvas.getContext('2d')
  game.ctx.imageSmoothingEnabled = false

  // 加载存档或初始化（空存档时也走 bootstrap）
  const saved = loadState()
  // 兼容老格式：旧版本直接存的是 town.toJSON()
  const townData = saved && saved.town ? saved.town : saved
  let t = townData ? Town.fromJSON(townData) : new Town()
  if (t.citizenList().length === 0) t.bootstrap()
  game.town = t

  // 任务（每个游戏日刷新；每个游戏日 = 60s）
  game.taskHolder = (saved && saved.taskHolder) ? saved.taskHolder : {}
  ensureTask(game.taskHolder, currentDaySeed())
  game.task = game.taskHolder.task

  // 串门访客
  game.visitor = null
  game.nextVisitorAt = pickNextVisitorAt(Date.now() - 30_000)   // 启动后 30~120 秒内首次

  // 计算网格几何
  layout()

  // 初次 tick：算离线收益
  const r = game.town.tick()
  if (r.earned > 1) showToast(`欢迎回来！离线收益 +${r.earned.toFixed(0)} ¥`, 4)
  if (r.levelUps > 0) showToast(`居民升级 ×${r.levelUps}！`, 3)

  // 输入
  wx.onTouchStart(onTouchStart)
  wx.onTouchMove(onTouchMove)
  wx.onTouchEnd(onTouchEnd)

  game.introTipUntil = nowMs() + 6000

  game.lastT = performance.now()
  requestAnimationFrame(loop)

  // 周期保存 + 切后台时存
  setInterval(persist, 5000)
  if (wx.onHide) wx.onHide(persist)
}

function persist() {
  saveState({ town: game.town.toJSON(), taskHolder: game.taskHolder })
}

function doShare() {
  const town = game.town
  const headcount = town.countHouses()
  const lvlSum = town.citizenList().reduce((s, c) => s + c.level, 0)
  const title = `我的小镇有 ${headcount} 位居民、累计 Lv${lvlSum}！`

  // 截图（mini-game 主画布）
  if (wx.canvasToTempFilePath) {
    wx.canvasToTempFilePath({
      canvas: game.canvas,
      x: 0, y: 0, width: screen.width, height: screen.height,
      destWidth: Math.min(720, screen.width * 2),
      destHeight: Math.min(1280, screen.height * 2),
      success: (res) => {
        if (wx.shareAppMessage) {
          wx.shareAppMessage({
            title,
            imageUrl: res.tempFilePath
          })
          showToast('分享面板已唤起', 2)
        } else {
          showToast('当前环境不支持分享', 2)
        }
      },
      fail: () => {
        // 降级：纯文本分享
        if (wx.shareAppMessage) wx.shareAppMessage({ title })
        showToast('截图失败，已用文字分享', 2)
      }
    })
  } else if (wx.shareAppMessage) {
    wx.shareAppMessage({ title })
    showToast('分享面板已唤起', 2)
  } else {
    showToast('当前环境不支持分享', 2)
  }
}

function currentDaySeed() {
  // 每 60 秒一日
  return Math.floor(Date.now() / 60000)
}

function layout() {
  const HUD_H = 90
  const ACTION_H = 110
  const padding = 8
  const availW = screen.width - padding * 2
  const availH = screen.height - HUD_H - ACTION_H - padding * 2
  const cell = Math.floor(Math.min(availW / game.town.cols, availH / game.town.rows))
  const w = cell * game.town.cols
  const h = cell * game.town.rows
  game.grid.cellSize = cell
  game.grid.w = w
  game.grid.h = h
  game.grid.x = (screen.width - w) / 2
  game.grid.y = HUD_H + (availH - h) / 2 + padding

  // 底部动作栏按钮（3 个：建造 / 拆除 / 商店）
  const btnY = screen.height - ACTION_H + 18
  const btnH = 56
  const gap = 12
  const btnW = (screen.width - gap * 4) / 3
  game.buttons.build    = { x: gap, y: btnY, w: btnW, h: btnH }
  game.buttons.demolish = { x: gap * 2 + btnW, y: btnY, w: btnW, h: btnH }
  game.buttons.shop     = { x: gap * 3 + btnW * 2, y: btnY, w: btnW, h: btnH }
}

// ====== 输入 ======
function onTouchStart(e) {
  const t = e.touches && e.touches[0]
  if (!t) return
  handleTap(t.clientX, t.clientY)
}
function onTouchMove() { /* v0.1 不支持拖拽，预留 */ }
function onTouchEnd() {}

function handleTap(x, y) {
  // 模态优先处理
  if (game.modal) {
    handleModalTap(x, y)
    return
  }

  // 分享按钮
  if (game.buttons.share && pointInRect(x, y, game.buttons.share)) {
    doShare()
    return
  }

  // 任务领取按钮
  if (game._taskClaimBtn && pointInRect(x, y, game._taskClaimBtn)) {
    const reward = claimTask(game.task)
    if (reward > 0) {
      game.town.coins += reward
      Particles.spawn(x, y, { count: 18, color: '#5cff8e', speed: 120, spread: Math.PI * 1.4, life: 0.7 })
      Particles.spawnText(x, y - 14, `+${reward} ¥`, '#5cff8e')
      showToast(`任务奖励 +${reward} ¥`, 2)
      persist()
    }
    return
  }

  // 顶部 HUD 区不拦截

  // 底部按钮
  if (pointInRect(x, y, game.buttons.build)) {
    if (game.mode === 'build') game.mode = 'idle'
    else { game.mode = 'build'; openModal('shop_quick') }
    return
  }
  if (pointInRect(x, y, game.buttons.demolish)) {
    game.mode = game.mode === 'demolish' ? 'idle' : 'demolish'
    showToast(game.mode === 'demolish' ? '点击方块拆除（返还 50%）' : '已退出拆除', 2)
    return
  }
  if (pointInRect(x, y, game.buttons.shop)) {
    openModal('shop')
    return
  }

  // 网格点击
  const cell = screenToCell(x, y)
  if (!cell) return
  const c = cell.c, r = cell.r

  // 优先：点中访客 → 挽留
  if (game.visitor && game.visitor._walk) {
    const g = game.grid
    const vx = g.x + game.visitor._walk.cx * g.cellSize
    const vy = g.y + game.visitor._walk.cy * g.cellSize
    const dist = Math.hypot(x - vx, y - vy)
    if (dist < g.cellSize * 0.7) {
      const reward = welcomeVisitor(game.visitor)
      game.town.coins += reward.coins
      // 给所有居民 +5 心情
      for (const cz of game.town.citizenList()) cz.mood = Math.min(100, cz.mood + 5)
      Particles.spawn(vx, vy, { count: 22, color: '#5ce1ff', speed: 130, spread: Math.PI * 2, life: 0.8 })
      Particles.spawnText(vx, vy - 14, `+${reward.coins} ¥`, '#ffd54a')
      showToast(reward.note + ` +${reward.coins} ¥`, 4)
      game.visitor = null
      game.nextVisitorAt = pickNextVisitorAt(nowMs())
      persist()
      return
    }
  }

  if (game.mode === 'demolish') {
    const cur = game.town.cell(c, r)
    if (cur) {
      const cellPx = cellCenterPx(c, r)
      game.town.remove(c, r)
      Particles.spawn(cellPx.x, cellPx.y, { count: 12, color: '#999', speed: 90, spread: Math.PI * 2, life: 0.5 })
      persist()
      showToast('已拆除', 1)
    }
    return
  }

  if (game.mode === 'build' && game.selectedBlock) {
    const res = game.town.place(c, r, game.selectedBlock)
    if (!res.ok) {
      showToast(res.reason || '无法放置', 1.5)
      return
    }
    persist()
    const cellPx = cellCenterPx(c, r)
    Particles.spawn(cellPx.x, cellPx.y, { count: 14, color: '#ffd54a', speed: 100, spread: Math.PI * 2, life: 0.55 })

    // 任务计数
    if (game.selectedBlock === 'TREE') bumpMetric(game.task, 'placeTree', 1)
    else if (game.selectedBlock === 'HOUSE') bumpMetric(game.task, 'placeHouse', 1)
    else bumpMetric(game.task, 'placeDecor', 1)

    if (res.citizen) {
      showToast(`欢迎新居民「${res.citizen.name}」！`, 3)
      Particles.spawnText(cellPx.x, cellPx.y - 24, '新居民！', '#5cff8e')
    }
    return
  }

  // 普通点击：看看是不是点到了某个居民
  const cellData = game.town.cell(c, r)
  if (cellData && cellData.citizenId) {
    const cz = game.town.citizens[cellData.citizenId]
    if (cz) {
      openModal('citizen', { id: cz.id })
    }
  }
}

// ====== 模态 ======
function openModal(name, data) { game.modal = name; game.modalData = data || null }
function closeModal() {
  // 关闭快速选块面板时，若没选中过，回到 idle，避免 UI 处于"在建造中但没选块"
  if (game.modal === 'shop_quick' && !game.selectedBlock) game.mode = 'idle'
  game.modal = null
  game.modalData = null
}

function handleModalTap(x, y) {
  // 关闭按钮
  if (game.modal === 'citizen' || game.modal === 'shop' || game.modal === 'shop_quick') {
    const close = currentModalCloseBtn()
    if (close && pointInRect(x, y, close)) { closeModal(); return }
  }
  if (game.modal === 'shop' || game.modal === 'shop_quick') {
    const items = currentShopItems()
    for (const it of items) {
      if (pointInRect(x, y, it.btn)) {
        const def = BLOCK_TYPES[it.id]
        if (game.town.coins < def.cost) { showToast('金币不够呢~', 1.5); return }
        // shop_quick：直接选中并进入 build 模式
        if (game.modal === 'shop_quick') {
          game.selectedBlock = it.id
          game.mode = 'build'
          showToast(`已选中 ${def.name}，点击空地放置（${def.cost} ¥）`, 3)
          closeModal()
          return
        }
        // 普通 shop：购买进库存
        game.town.coins -= def.cost
        game.town.inventory[it.id] = (game.town.inventory[it.id] || 0) + 1
        persist()
        showToast(`已购买 ${def.name} ×1，到「建造」里使用`, 2)
        return
      }
    }
  } else if (game.modal === 'citizen') {
    const cz = game.town.citizens[game.modalData?.id]
    if (!cz) { closeModal(); return }
    // 聊聊：仅刷新台词气泡，不影响心情
    const refresh = currentCitizenRefreshBtn()
    if (refresh && pointInRect(x, y, refresh)) {
      addBubble(cz, randomQuote(cz))
      return
    }
    // 打招呼：补心情 + 给金币 + 撒粒子（30s 冷却）
    const greet = currentCitizenGreetBtn()
    if (greet && pointInRect(x, y, greet)) {
      const r = greetCitizen(cz, nowMs())
      if (!r.ok) {
        showToast('TA 还没准备好聊呢，30 秒后再来~', 2)
        return
      }
      const reward = 5 + cz.level
      game.town.coins += reward
      bumpMetric(game.task, 'greet', 1)
      // 在头像位置撒粒子（取头像中心约位置）
      Particles.spawn(x, y, { count: 16, color: '#ff7ab6', speed: 110, spread: Math.PI * 1.6, life: 0.6 })
      Particles.spawnText(x, y - 14, `+${reward} ¥`, '#ffd54a')
      addBubble(cz, randomQuote(cz))
      persist()
      return
    }
  }
  // 点击模态外层关闭
  const panel = currentModalPanel()
  if (panel && !pointInRect(x, y, panel)) closeModal()
}

function screenToCell(x, y) {
  const g = game.grid
  if (x < g.x || y < g.y || x > g.x + g.w || y > g.y + g.h) return null
  const c = Math.floor((x - g.x) / g.cellSize)
  const r = Math.floor((y - g.y) / g.cellSize)
  if (c < 0 || r < 0 || c >= game.town.cols || r >= game.town.rows) return null
  return { c, r }
}

function cellCenterPx(c, r) {
  const g = game.grid
  return { x: g.x + c * g.cellSize + g.cellSize / 2, y: g.y + r * g.cellSize + g.cellSize / 2 }
}

function updateVisitor(dt) {
  const t = nowMs()
  // 当前没访客 + 时间到了 → 召唤一个
  if (!game.visitor && t >= game.nextVisitorAt) {
    game.visitor = spawnVisitor(game.town, game.time)
    showToast(`${game.visitor.visitorOrigin} 的「${game.visitor.name}」来你镇子串门啦！点击挽留 ❤️`, 4)
    const px = cellCenterPx(game.visitor.col, game.visitor.row)
    Particles.spawn(px.x, px.y, { count: 16, color: '#5ce1ff', speed: 90, spread: Math.PI * 2, life: 0.7 })
  }
  // 访客超时未挽留 → 飘走
  if (game.visitor && isVisitorExpired(game.visitor, t)) {
    showToast(`${game.visitor.name} 没等到回应，回去了…`, 2)
    game.visitor = null
    game.nextVisitorAt = pickNextVisitorAt(t)
  }
  if (game.visitor) {
    updateCitizenWalk(game.visitor, dt, game.town, game.time)
  }
}

// ====== 主循环 ======
function loop(t) {
  const dt = Math.min(0.05, (t - game.lastT) / 1000)
  game.lastT = t
  game.time += dt

  // 收益 tick（每帧）。捕获经过本帧的总收益供任务系统计数 + 升级特效
  const beforeCoins = game.town.coins
  const r = game.town.tick()
  const earnedThisFrame = game.town.coins - beforeCoins
  if (earnedThisFrame > 0) {
    bumpMetric(game.task, 'earnedCoins', earnedThisFrame)
  }
  if (r.levelUps > 0) {
    // 在第一位刚升级的居民头顶弹粒子（简化：随便挑一位）
    const cz = game.town.citizenList().find(c => c.level >= 2)
    if (cz && cz._walk) {
      const g = game.grid
      const px = g.x + cz._walk.cx * g.cellSize
      const py = g.y + cz._walk.cy * g.cellSize - g.cellSize * 0.6
      Particles.spawn(px, py, { count: 18, color: '#ffd54a', speed: 110, spread: Math.PI * 1.6, life: 0.8 })
      Particles.spawnText(px, py - 14, 'LEVEL UP!', '#ffd54a')
    }
  }

  // 居民走动 + 任务进度
  for (const cz of game.town.citizenList()) {
    updateCitizenWalk(cz, dt, game.town, game.time)
  }

  Particles.update(dt)
  updateVisitor(dt)

  // 清理过期 toast / 气泡
  const ts = nowMs()
  if (game.toast && ts > game.toast.until) game.toast = null
  game.bubbles = game.bubbles.filter(b => ts < b.until)

  draw()
  requestAnimationFrame(loop)
}

// ====== 绘制 ======
function draw() {
  const ctx = game.ctx
  drawSky(ctx)
  drawGrid(ctx)
  drawBlocksAndCitizens(ctx)
  drawNightOverlay(ctx)
  Particles.draw(ctx)
  drawHUD(ctx)
  drawTaskWidget(ctx)
  drawActionBar(ctx)
  drawBubbles(ctx)
  drawIntroTip(ctx)
  drawToast(ctx)
  if (game.modal) drawModal(ctx)
}

function drawSky(ctx) {
  // 跟随昼夜变化的天空
  const phase = dayPhase()
  // 颜色：黎明粉橙 → 正午蓝 → 黄昏紫橙 → 夜深蓝
  const palettes = [
    ['#ffb88c', '#f6d365'], // 0.0 黎明
    ['#7fbcff', '#cdeaff'], // 0.25 正午
    ['#ff6e7f', '#bfe9ff'], // 0.5 黄昏
    ['#0a1226', '#1b2a4a']  // 0.75 深夜
  ]
  const idx = Math.floor(phase * 4) % 4
  const next = (idx + 1) % 4
  const tt = (phase * 4) - Math.floor(phase * 4)
  const top = mixColor(palettes[idx][0], palettes[next][0], tt)
  const bot = mixColor(palettes[idx][1], palettes[next][1], tt)
  const g = ctx.createLinearGradient(0, 0, 0, screen.height)
  g.addColorStop(0, top)
  g.addColorStop(1, bot)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, screen.width, screen.height)

  // 夜晚画星星
  if (isNightTime()) {
    ctx.fillStyle = 'rgba(255,255,255,0.85)'
    for (let i = 0; i < 60; i++) {
      const sx = (i * 73) % screen.width
      const sy = ((i * 131) % (screen.height * 0.4))
      const sz = (i % 3) + 1
      ctx.fillRect(sx, sy, sz, sz)
    }
  } else {
    // 白天画几朵云
    ctx.fillStyle = 'rgba(255,255,255,0.6)'
    for (let i = 0; i < 4; i++) {
      const cx = ((i * 137 + game.time * 8) % (screen.width + 100)) - 50
      const cy = 60 + i * 24
      drawCloud(ctx, cx, cy, 28 + i * 6)
    }
  }
}

function drawCloud(ctx, x, y, r) {
  ctx.beginPath()
  ctx.arc(x, y, r * 0.6, 0, Math.PI * 2)
  ctx.arc(x + r * 0.5, y - r * 0.2, r * 0.5, 0, Math.PI * 2)
  ctx.arc(x + r, y, r * 0.55, 0, Math.PI * 2)
  ctx.arc(x + r * 0.5, y + r * 0.2, r * 0.5, 0, Math.PI * 2)
  ctx.fill()
}

function drawGrid(ctx) {
  const g = game.grid
  // 地基
  for (let r = 0; r < game.town.rows; r++) {
    for (let c = 0; c < game.town.cols; c++) {
      drawGrass(ctx, g.x + c * g.cellSize, g.y + r * g.cellSize, g.cellSize)
    }
  }
  // build/demolish 模式下高亮可放/可拆格
  if (game.mode === 'build' || game.mode === 'demolish') {
    for (let r = 0; r < game.town.rows; r++) {
      for (let c = 0; c < game.town.cols; c++) {
        const cell = game.town.cell(c, r)
        const x = g.x + c * g.cellSize, y = g.y + r * g.cellSize
        if (game.mode === 'build' && !cell) {
          ctx.fillStyle = 'rgba(255, 213, 74, ' + (0.10 + Math.sin(game.time * 4) * 0.05) + ')'
          ctx.fillRect(x, y, g.cellSize, g.cellSize)
        } else if (game.mode === 'demolish' && cell) {
          ctx.fillStyle = 'rgba(255, 80, 80, ' + (0.18 + Math.sin(game.time * 4) * 0.06) + ')'
          ctx.fillRect(x, y, g.cellSize, g.cellSize)
        }
      }
    }
    // 网格线
    ctx.strokeStyle = 'rgba(255,255,255,0.25)'
    ctx.lineWidth = 1
    for (let c = 0; c <= game.town.cols; c++) {
      ctx.beginPath()
      ctx.moveTo(g.x + c * g.cellSize, g.y)
      ctx.lineTo(g.x + c * g.cellSize, g.y + g.h)
      ctx.stroke()
    }
    for (let r = 0; r <= game.town.rows; r++) {
      ctx.beginPath()
      ctx.moveTo(g.x, g.y + r * g.cellSize)
      ctx.lineTo(g.x + g.w, g.y + r * g.cellSize)
      ctx.stroke()
    }
  }
}

function drawBlocksAndCitizens(ctx) {
  const g = game.grid
  // 按行从上到下绘制以保证遮挡顺序
  for (let r = 0; r < game.town.rows; r++) {
    for (let c = 0; c < game.town.cols; c++) {
      const cell = game.town.cell(c, r)
      if (!cell) continue
      const x = g.x + c * g.cellSize
      const y = g.y + r * g.cellSize
      drawBlock(ctx, cell.type, x, y, g.cellSize, game.time)
    }
    // 这一行的居民
    for (const cz of game.town.citizenList()) {
      if (cz.row !== r) continue
      const w = cz._walk
      if (!w) continue
      const sx = g.x + w.cx * g.cellSize - g.cellSize * 0.25
      const sy = g.y + w.cy * g.cellSize - g.cellSize * 0.55
      drawCitizenSprite(ctx, cz, sx, sy, g.cellSize / 16, game.time)
      drawMoodBar(ctx, cz, g.x + w.cx * g.cellSize, sy - 6)
    }
    // 串门访客
    if (game.visitor && Math.floor(game.visitor._walk?.cy ?? game.visitor.row) === r) {
      drawVisitor(ctx)
    }
  }
}

function drawNightOverlay(ctx) {
  if (!isNightTime()) return
  ctx.fillStyle = 'rgba(0, 8, 30, 0.35)'
  ctx.fillRect(0, 0, screen.width, screen.height)
  // 路灯光晕
  const g = game.grid
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  for (let r = 0; r < game.town.rows; r++) {
    for (let c = 0; c < game.town.cols; c++) {
      const cell = game.town.cell(c, r)
      if (!cell || cell.type !== 'LAMP') continue
      const cx = g.x + c * g.cellSize + g.cellSize / 2
      const cy = g.y + r * g.cellSize + g.cellSize * 0.25
      const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, g.cellSize * 1.5)
      grad.addColorStop(0, 'rgba(255, 230, 130, 0.55)')
      grad.addColorStop(1, 'rgba(255, 230, 130, 0)')
      ctx.fillStyle = grad
      ctx.beginPath()
      ctx.arc(cx, cy, g.cellSize * 1.5, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  ctx.restore()
}

function drawHUD(ctx) {
  // 顶部胶囊：金币、居民数、天数、收益率
  drawPanel(ctx, 12, 12, screen.width - 24, 70, { fill: 'rgba(15,22,40,0.78)', radius: 18 })
  const town = game.town
  const rate = town.earnRate()
  drawText(ctx, '¥ ' + Math.floor(town.coins), 28, 30, { color: '#ffd54a', size: 24, bold: true })
  drawText(ctx, '+' + rate.toFixed(2) + '/秒', 28, 58, { color: '#fff7c2', size: 14 })

  drawText(ctx, '居民 ' + town.countHouses(), screen.width / 2, 30, { color: '#fff', size: 18, bold: true, align: 'center' })
  drawText(ctx, '第 ' + town.day + ' 天', screen.width / 2, 58, { color: 'rgba(255,255,255,0.7)', size: 13, align: 'center' })

  drawText(ctx, isNightTime() ? '夜晚' : '白天', screen.width - 80, 30, { color: '#fff', size: 18, bold: true, align: 'right' })
  drawText(ctx, '建块 +' + ((Object.values(game.town.inventory).reduce((s, n) => s + n, 0)) | 0), screen.width - 80, 58, { color: 'rgba(255,255,255,0.7)', size: 13, align: 'right' })

  // 分享按钮（圆形）
  const sx = screen.width - 50, sy = 47, sr = 22
  game.buttons.share = { x: sx - sr, y: sy - sr, w: sr * 2, h: sr * 2 }
  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,0.4)'
  ctx.shadowBlur = 6
  ctx.fillStyle = '#5ce1ff'
  ctx.beginPath(); ctx.arc(sx, sy, sr, 0, Math.PI * 2); ctx.fill()
  ctx.restore()
  drawText(ctx, '↗', sx, sy, { color: '#1b2a4a', size: 22, bold: true, align: 'center', baseline: 'middle' })
}

function drawActionBar(ctx) {
  const labelBuild = game.mode === 'build'
    ? (game.selectedBlock ? `建造 [${BLOCK_TYPES[game.selectedBlock].name}]` : '建造')
    : '建造'
  drawButton(ctx, game.buttons.build, labelBuild, {
    fill: game.mode === 'build' ? '#ffe07a' : '#ffd54a',
    fontSize: 18
  })
  drawButton(ctx, game.buttons.demolish, '拆除', {
    fill: game.mode === 'demolish' ? '#ff8b8b' : '#ff6e6e',
    text: '#fff',
    fontSize: 18
  })
  drawButton(ctx, game.buttons.shop, '商店', {
    fill: '#5cb8ff',
    text: '#fff',
    fontSize: 18
  })
}

function drawVisitor(ctx) {
  const v = game.visitor
  if (!v || !v._walk) return
  const g = game.grid
  const sx = g.x + v._walk.cx * g.cellSize - g.cellSize * 0.25
  const sy = g.y + v._walk.cy * g.cellSize - g.cellSize * 0.55
  // 蓝色光环
  const cx = g.x + v._walk.cx * g.cellSize
  const cy = g.y + v._walk.cy * g.cellSize - g.cellSize * 0.15
  const pulse = 0.9 + Math.sin(game.time * 4) * 0.1
  const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, g.cellSize * 0.9 * pulse)
  grad.addColorStop(0, 'rgba(92, 225, 255, 0.6)')
  grad.addColorStop(1, 'rgba(92, 225, 255, 0)')
  ctx.fillStyle = grad
  ctx.beginPath(); ctx.arc(cx, cy, g.cellSize * 0.9 * pulse, 0, Math.PI * 2); ctx.fill()

  drawCitizenSprite(ctx, v, sx, sy, g.cellSize / 16, game.time)

  // 头顶心形
  ctx.fillStyle = '#ff6e9c'
  ctx.font = 'bold 16px sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('❤', cx, sy - 8 + Math.sin(game.time * 5) * 2)

  // 倒计时
  const left = Math.max(0, Math.floor((v.expiresAt - nowMs()) / 1000))
  drawText(ctx, `${left}s`, cx, sy + g.cellSize * 0.95, {
    color: '#fff', size: 11, bold: true, align: 'center', baseline: 'top', shadow: true
  })
}

function drawMoodBar(ctx, cz, cx, cy) {
  const w = 26, h = 4
  const x = cx - w / 2, y = cy
  ctx.fillStyle = 'rgba(0,0,0,0.4)'
  ctx.fillRect(x - 1, y - 1, w + 2, h + 2)
  // 填充：颜色按心情值变化
  const m = cz.mood / 100
  const col = m > 0.7 ? '#5cff8e' : (m > 0.35 ? '#ffd54a' : '#ff6e6e')
  ctx.fillStyle = col
  ctx.fillRect(x, y, w * m, h)
  // 等级小点
  ctx.fillStyle = '#fff'
  ctx.font = 'bold 9px sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'bottom'
  ctx.fillText('Lv.' + cz.level, cx, y - 2)
}

function drawTaskWidget(ctx) {
  // 让任务在 HUD 底下显示一个胶囊
  const t = game.task
  if (!t) return
  const w = screen.width - 24
  const h = 38
  const x = 12
  const y = 12 + 70 + 6
  const radius = 14

  // 背景
  drawPanel(ctx, x, y, w, h, { fill: 'rgba(15,22,40,0.80)', radius, shadow: false })

  // 进度条
  const pct = Math.min(1, t.progress / t.goal)
  ctx.fillStyle = 'rgba(255,213,74,0.25)'
  roundRect(ctx, x, y, w * pct, h, radius)
  ctx.fill()

  drawText(ctx, '今日任务：' + t.text, x + 14, y + h / 2, {
    color: '#fff', size: 13, bold: true, baseline: 'middle'
  })
  const right = `${t.progress | 0}/${t.goal}`
  drawText(ctx, right, x + w - 14, y + h / 2, {
    color: t.progress >= t.goal ? '#5cff8e' : '#ffd54a',
    size: 13, bold: true, align: 'right', baseline: 'middle'
  })

  // 完成时显示"领取"按钮（覆盖在右侧）
  if (t.progress >= t.goal && !t.claimed) {
    const btn = { x: x + w - 70, y: y + 4, w: 60, h: h - 8 }
    drawButton(ctx, btn, '领取', { fill: '#5cff8e', text: '#1b2a4a', fontSize: 13, radius: 12 })
    game._taskClaimBtn = btn
  } else {
    game._taskClaimBtn = null
  }

  if (t.claimed) {
    drawText(ctx, '已领取', x + w - 14, y + h / 2, {
      color: 'rgba(255,255,255,0.6)', size: 13, align: 'right', baseline: 'middle'
    })
  }
}

function drawBubbles(ctx) {
  const g = game.grid
  for (const b of game.bubbles) {
    const cz = game.town.citizens[b.citizenId]
    if (!cz || !cz._walk) continue
    const sx = g.x + cz._walk.cx * g.cellSize
    const sy = g.y + cz._walk.cy * g.cellSize - g.cellSize * 0.7
    drawSpeechBubble(ctx, sx, sy, b.text)
  }
}

function drawSpeechBubble(ctx, x, y, text) {
  ctx.font = '14px sans-serif'
  const w = ctx.measureText(text).width + 18
  const h = 24
  ctx.save()
  ctx.fillStyle = 'rgba(255,255,255,0.95)'
  roundRect(ctx, x - w / 2, y - h, w, h, 8)
  ctx.fill()
  // tail
  ctx.beginPath()
  ctx.moveTo(x - 5, y)
  ctx.lineTo(x + 5, y)
  ctx.lineTo(x, y + 6)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = '#1b2a4a'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, x, y - h / 2)
  ctx.restore()
}

function drawToast(ctx) {
  if (!game.toast) return
  const w = Math.min(screen.width - 60, 320)
  const h = 40
  const x = (screen.width - w) / 2
  const y = screen.height - 200
  drawPanel(ctx, x, y, w, h, { fill: 'rgba(20,30,60,0.95)', radius: 12 })
  drawText(ctx, game.toast.text, screen.width / 2, y + h / 2, {
    color: '#fff', size: 14, align: 'center', baseline: 'middle'
  })
}

function drawIntroTip(ctx) {
  if (!game.showIntroTip) return
  if (nowMs() > game.introTipUntil) { game.showIntroTip = false; return }
  const txt = '👆 点「建造」选方块 → 点空地放置'
  ctx.font = '14px sans-serif'
  const w = ctx.measureText(txt).width + 24
  const x = (screen.width - w) / 2
  const y = game.buttons.build.y - 36
  drawPanel(ctx, x, y, w, 28, { fill: 'rgba(255,213,74,0.95)', radius: 14, shadow: false, stroke: null })
  drawText(ctx, txt, screen.width / 2, y + 14, {
    color: '#1b2a4a', size: 14, bold: true, align: 'center', baseline: 'middle'
  })
}

// ====== 模态绘制 ======
function drawModal(ctx) {
  // 半透明遮罩
  ctx.fillStyle = 'rgba(0,0,0,0.55)'
  ctx.fillRect(0, 0, screen.width, screen.height)

  if (game.modal === 'shop' || game.modal === 'shop_quick') drawShop(ctx)
  else if (game.modal === 'citizen') drawCitizenDetail(ctx)
}

function currentModalPanel() {
  if (game.modal === 'shop' || game.modal === 'shop_quick') return _shopPanel
  if (game.modal === 'citizen') return _citizenPanel
  return null
}
function currentModalCloseBtn() {
  if (game.modal === 'shop' || game.modal === 'shop_quick') return _shopClose
  if (game.modal === 'citizen') return _citizenClose
  return null
}
function currentShopItems() { return _shopItems }
function currentCitizenRefreshBtn() { return _citizenRefresh }
function currentCitizenGreetBtn() { return _citizenGreet }

let _shopPanel = null
let _shopClose = null
let _shopItems = []
let _citizenPanel = null
let _citizenClose = null
let _citizenRefresh = null
let _citizenGreet = null

function drawShop(ctx) {
  const ids = Object.keys(BLOCK_TYPES)
  const cols = 2
  const cardW = (screen.width - 40 - 20 - 12) / cols  // panel padding 20 + gap 12
  const cardH = 132
  const rows = Math.ceil(ids.length / cols)
  const headerH = 84
  const footerPad = 16
  const w = screen.width - 40
  const h = headerH + rows * cardH + (rows - 1) * 10 + footerPad
  const x = 20
  const y = (screen.height - h) / 2
  _shopPanel = { x, y, w, h }
  drawPanel(ctx, x, y, w, h, { fill: 'rgba(15,22,40,0.96)', radius: 20 })

  const title = game.modal === 'shop_quick' ? '选择方块来建造' : '商店：购买方块'
  drawText(ctx, title, x + w / 2, y + 28, { color: '#fff', size: 22, bold: true, align: 'center' })
  drawText(ctx, `当前金币 ¥ ${Math.floor(game.town.coins)}`, x + w / 2, y + 56, { color: '#ffd54a', size: 14, align: 'center' })

  _shopClose = { x: x + w - 40, y: y + 12, w: 28, h: 28 }
  drawText(ctx, '✕', _shopClose.x + 14, _shopClose.y + 14, { color: '#fff', size: 22, align: 'center', baseline: 'middle' })

  _shopItems = []
  ids.forEach((id, i) => {
    const def = BLOCK_TYPES[id]
    const col = i % cols
    const row = Math.floor(i / cols)
    const ix = x + 20 + col * (cardW + 12)
    const iy = y + headerH + row * (cardH + 10)
    drawPanel(ctx, ix, iy, cardW, cardH, { fill: 'rgba(255,255,255,0.06)', radius: 14, shadow: false, stroke: 'rgba(255,255,255,0.12)' })

    drawBlock(ctx, id, ix + 10, iy + 8, 56, game.time)
    drawText(ctx, def.name, ix + 76, iy + 12, { color: '#fff', size: 18, bold: true })
    drawText(ctx, def.desc, ix + 76, iy + 38, { color: 'rgba(255,255,255,0.7)', size: 11 })
    const have = game.town.inventory[id] || 0
    drawText(ctx, `库存 ${have}`, ix + 76, iy + 58, { color: '#9ad', size: 11 })

    const btn = { x: ix + 10, y: iy + cardH - 38, w: cardW - 20, h: 28 }
    const canAfford = game.town.coins >= def.cost
    const label = (game.modal === 'shop_quick') ? `选用 · ¥${def.cost}` : `购买 · ¥${def.cost}`
    drawButton(ctx, btn, label, {
      fill: canAfford ? '#ffd54a' : '#666',
      text: canAfford ? '#1b2a4a' : '#ccc',
      fontSize: 14, radius: 10
    })
    _shopItems.push({ id, btn, rect: { x: ix, y: iy, w: cardW, h: cardH } })
  })
}

function drawCitizenDetail(ctx) {
  const cz = game.town.citizens[game.modalData?.id]
  if (!cz) { closeModal(); return }

  const w = screen.width - 60
  const h = 380
  const x = 30
  const y = (screen.height - h) / 2
  _citizenPanel = { x, y, w, h }
  drawPanel(ctx, x, y, w, h, { fill: 'rgba(15,22,40,0.96)', radius: 20 })

  // 头像
  drawAvatar(ctx, cz, x + 70, y + 96, 100)
  drawText(ctx, cz.name, x + 140, y + 56, { color: '#fff', size: 24, bold: true })
  const p = require_personality_label(cz.personalityId)
  drawText(ctx, p, x + 140, y + 86, { color: '#ffd54a', size: 13 })

  // 等级 + xp 条
  const lvlY = y + 108
  drawText(ctx, `Lv. ${cz.level}`, x + 140, lvlY, { color: '#fff', size: 14, bold: true })
  const xpW = w - 160 - 20
  const xpNeed = xpToNextLevel(cz.level)
  const xpPct = Math.min(1, cz.xp / xpNeed)
  ctx.fillStyle = 'rgba(255,255,255,0.15)'
  roundRect(ctx, x + 140, lvlY + 18, xpW, 8, 4); ctx.fill()
  ctx.fillStyle = '#5cb8ff'
  roundRect(ctx, x + 140, lvlY + 18, xpW * xpPct, 8, 4); ctx.fill()
  drawText(ctx, `${(cz.xp | 0)}/${xpNeed}`, x + 140 + xpW, lvlY + 32, {
    color: 'rgba(255,255,255,0.7)', size: 11, align: 'right'
  })

  // 心情条
  const moodY = lvlY + 52
  drawText(ctx, `心情 ${(cz.mood | 0)}/100`, x + 140, moodY, { color: '#fff', size: 13 })
  const moodPct = cz.mood / 100
  const moodCol = moodPct > 0.7 ? '#5cff8e' : (moodPct > 0.35 ? '#ffd54a' : '#ff6e6e')
  ctx.fillStyle = 'rgba(255,255,255,0.15)'
  roundRect(ctx, x + 140, moodY + 16, xpW, 8, 4); ctx.fill()
  ctx.fillStyle = moodCol
  roundRect(ctx, x + 140, moodY + 16, xpW * moodPct, 8, 4); ctx.fill()

  // 台词框
  const quoteY = y + 220
  drawPanel(ctx, x + 20, quoteY, w - 40, 80, { fill: 'rgba(255,255,255,0.06)', radius: 12, shadow: false })
  const todayQuote = dailyQuote(cz, currentDaySeed())
  wrapText(ctx, '"' + todayQuote + '"', x + 32, quoteY + 18, w - 64, 22, { color: '#fff', size: 15 })

  // 关闭按钮
  _citizenClose = { x: x + w - 40, y: y + 12, w: 28, h: 28 }
  drawText(ctx, '✕', _citizenClose.x + 14, _citizenClose.y + 14, { color: '#fff', size: 22, align: 'center', baseline: 'middle' })

  // 操作按钮：打招呼（主） + 聊聊（次）
  const btnY = y + h - 52
  const btnH = 36
  const greetW = (w - 60) * 0.6
  const refreshW = (w - 60) * 0.4 - 12
  _citizenGreet = { x: x + 20, y: btnY, w: greetW, h: btnH }
  _citizenRefresh = { x: x + 20 + greetW + 12, y: btnY, w: refreshW, h: btnH }

  const cdLeft = Math.max(0, 30 - Math.floor((nowMs() - cz.lastGreetedAt) / 1000))
  const greetLabel = cdLeft > 0 ? `打招呼 (${cdLeft}s)` : '打招呼 +25心情'
  drawButton(ctx, _citizenGreet, greetLabel, {
    fill: cdLeft > 0 ? '#666' : '#ff7ab6', text: '#fff', fontSize: 14, radius: 12, disabled: cdLeft > 0
  })
  drawButton(ctx, _citizenRefresh, '聊聊', { fill: '#5cb8ff', text: '#fff', fontSize: 14, radius: 12 })
}

function require_personality_label(id) {
  const map = { CHILL: '佛系 · 稳收益', HAPPY: '阳光 · 高产爱出门', GRUMPY: '傲娇 · 不爱出门', GENIUS: '聪明 · 超高产', LAZY: '咸鱼 · 摆烂派' }
  return map[id] || ''
}

// ====== 工具：颜色混合、文字换行 ======
function mixColor(a, b, t) {
  const ca = parseHex(a), cb = parseHex(b)
  const r = Math.round(ca[0] * (1 - t) + cb[0] * t)
  const g = Math.round(ca[1] * (1 - t) + cb[1] * t)
  const bl = Math.round(ca[2] * (1 - t) + cb[2] * t)
  return `rgb(${r},${g},${bl})`
}
function parseHex(h) {
  const s = h.replace('#', '')
  return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)]
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight, opts) {
  ctx.fillStyle = opts.color || '#fff'
  ctx.font = `${opts.size || 14}px sans-serif`
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  // 简单按字符换行（中文友好）
  let line = ''
  let yy = y
  for (let i = 0; i < text.length; i++) {
    const test = line + text[i]
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, yy)
      line = text[i]
      yy += lineHeight
    } else {
      line = test
    }
  }
  if (line) ctx.fillText(line, x, yy)
}

// ====== Toast / 气泡 ======
function showToast(text, secs = 2) {
  game.toast = { text, until: nowMs() + secs * 1000 }
}
function addBubble(citizen, text, secs = 3) {
  game.bubbles = game.bubbles.filter(b => b.citizenId !== citizen.id)
  game.bubbles.push({ citizenId: citizen.id, text, until: nowMs() + secs * 1000 })
}

// ====== Go ======
boot()
