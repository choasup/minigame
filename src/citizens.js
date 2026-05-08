// 居民生成 + 像素立绘 + 头像

import { hashSeed, seededRandom, pickFrom } from './utils.js'
import { drawPixelArt } from './ui.js'

const FIRST = ['小', '大', '阿', '老', '']
const LAST = ['明', '强', '华', '丽', '芳', '军', '勇', '杰', '丹', '云', '梅', '波', '辉', '宁', '阳', '雪', '欣', '怡', '婷', '宇', '泽', '昊', '俊', '彤', '欣', '萌', '果', '糖', '桃', '团', '团', '宝', '蛋', '糕', '酱', '咪', '球', '豆']
const PERSONALITIES = [
  { id: 'CHILL',   name: '佛系', color: '#8ec5ff', bonus: 1.0,  travelChance: 0.10, desc: '稳稳收益' },
  { id: 'HAPPY',   name: '阳光', color: '#ffd54a', bonus: 1.20, travelChance: 0.30, desc: '高产但爱出门' },
  { id: 'GRUMPY',  name: '傲娇', color: '#ff7ab6', bonus: 0.95, travelChance: 0.05, desc: '不爱出门' },
  { id: 'GENIUS',  name: '聪明', color: '#a78bfa', bonus: 1.40, travelChance: 0.20, desc: '高产高智商' },
  { id: 'LAZY',    name: '咸鱼', color: '#94a3b8', bonus: 0.80, travelChance: 0.02, desc: '产出低但贼粘人' }
]

const HAIR_COLORS = ['#1c1c1c', '#5d3a1a', '#c08a3e', '#e84545', '#a78bfa', '#ff7ab6', '#3aa84a']
const SKIN_COLORS = ['#ffd9b3', '#f1c27d', '#e0ac69', '#c68642']
const SHIRT_COLORS = ['#3a86ff', '#ef476f', '#06d6a0', '#ffd166', '#9d4edd', '#fb5607']

function genName(rng) {
  return pickFrom(FIRST, rng) + pickFrom(LAST, rng) + (rng() < 0.4 ? pickFrom(LAST, rng) : '')
}

export function genCitizen(seedStr) {
  const rng = seededRandom(hashSeed(seedStr || String(Math.random())))
  const personality = pickFrom(PERSONALITIES, rng)
  return {
    id: seedStr,
    name: genName(rng),
    personalityId: personality.id,
    hair: pickFrom(HAIR_COLORS, rng),
    skin: pickFrom(SKIN_COLORS, rng),
    shirt: pickFrom(SHIRT_COLORS, rng),
    eyeStyle: rng() < 0.3 ? 'closed' : 'open',
    level: 1,
    xp: 0,
    mood: 80,               // 心情 0~100
    lastGreetedAt: 0,       // 上次打招呼时间（毫秒）
    bornAt: Date.now(),
    awayUntil: 0,
    visiting: false
  }
}

// 升级所需 xp 曲线
export function xpToNextLevel(level) {
  return 30 + level * 20    // L1->2:50, L2->3:70, ...
}

// 应用经过 dtSec 秒的"被动养成"：xp 增长 + 心情自然回落到稳态 70
// 返回 { leveledUp: number } 升了几级
export function tickCitizen(citizen, dtSec) {
  let leveledUp = 0
  // xp：每秒 +1（性格"聪明"的更快）
  const p = getPersonality(citizen.personalityId)
  const xpRate = p.id === 'GENIUS' ? 1.5 : (p.id === 'LAZY' ? 0.6 : 1.0)
  citizen.xp += dtSec * xpRate
  while (citizen.xp >= xpToNextLevel(citizen.level)) {
    citizen.xp -= xpToNextLevel(citizen.level)
    citizen.level += 1
    leveledUp += 1
  }
  // 心情：缓慢向稳态 70 回落
  const STABLE = 70
  const k = 0.05 * dtSec   // 每秒拉回 5%
  citizen.mood += (STABLE - citizen.mood) * k
  return { leveledUp }
}

// 打招呼。返回 { ok, gained } —— ok=false 时仍在冷却
export function greetCitizen(citizen, nowMs, cooldownSec = 30) {
  if (citizen.lastGreetedAt && nowMs - citizen.lastGreetedAt < cooldownSec * 1000) {
    return { ok: false, gained: 0 }
  }
  const before = citizen.mood
  citizen.mood = Math.min(100, citizen.mood + 25)
  citizen.lastGreetedAt = nowMs
  return { ok: true, gained: citizen.mood - before }
}

export function getPersonality(id) {
  return PERSONALITIES.find(p => p.id === id) || PERSONALITIES[0]
}

// === 像素立绘：8x12，可走两帧 ===
const SPRITE_FRAMES = [
  [
    '..hhhh..',
    '.hhhhhh.',
    '.hsssh..',
    '.bsesssh',
    '.hsssh..',
    '.shhhs..',
    '.tttttt.',
    '.ttsstt.',
    '.tssssst',
    '.ssttssS',
    '..ss.ss.',
    '..PP.PP.'
  ],
  [
    '..hhhh..',
    '.hhhhhh.',
    '.hsssh..',
    '.bsesssh',
    '.hsssh..',
    '.shhhs..',
    '.tttttt.',
    '.ttsstt.',
    '.tssssst',
    '..sttsS.',
    '..s..ss.',
    '..P..PP.'
  ]
]

function spritePalette(c) {
  return {
    '.': null,
    'h': c.hair,
    's': c.skin,
    'e': c.eyeStyle === 'closed' ? c.skin : '#1c1c1c',
    'b': '#1c1c1c',
    't': c.shirt,
    'S': '#3b3b3b',
    'P': '#3b3b3b'
  }
}

export function drawCitizenSprite(ctx, citizen, x, y, scale = 3, time = 0) {
  const frame = Math.floor(time * 3) % 2
  drawPixelArt(ctx, SPRITE_FRAMES[frame], spritePalette(citizen), x, y, scale)
}

// === 头像：14x14，圆形裁剪 ===
const PORTRAIT = [
  '....hhhhhh....',
  '...hhhhhhhh...',
  '..hhhhhhhhhh..',
  '..hhssssssh...',
  '.hhsssssssssh.',
  '.hssssssssssh.',
  '.hsbsessebssh.',
  '.hssssssssssh.',
  '.hssssssssssh.',
  '.hsmmmmmmmssh.',
  '..hssssssssh..',
  '..ttttttttttt.',
  '.tttttttttttt.',
  '.ttttttttttttt'
]

function portraitPalette(c) {
  return {
    '.': null,
    'h': c.hair,
    's': c.skin,
    'b': '#1c1c1c',
    'e': c.eyeStyle === 'closed' ? c.skin : '#1c1c1c',
    'm': c.skin === '#c68642' ? '#7a3d1f' : '#c44',
    't': c.shirt
  }
}

export function drawAvatar(ctx, citizen, cx, cy, size, opts = {}) {
  const { ring = '#ffd54a', bg = '#1b2a4a' } = opts
  ctx.save()
  // 圆形背景
  ctx.fillStyle = bg
  ctx.beginPath()
  ctx.arc(cx, cy, size / 2, 0, Math.PI * 2)
  ctx.fill()
  // 圆形描边
  if (ring) {
    ctx.strokeStyle = ring
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.arc(cx, cy, size / 2, 0, Math.PI * 2)
    ctx.stroke()
  }
  // 裁剪后画像素图
  ctx.beginPath()
  ctx.arc(cx, cy, size / 2 - 2, 0, Math.PI * 2)
  ctx.clip()
  const scale = size / 14
  drawPixelArt(ctx, PORTRAIT, portraitPalette(citizen), cx - size / 2, cy - size / 2, scale)
  ctx.restore()
}

// 居民走动行为：每 N 秒选一个邻近格作为目标，平滑过渡
export function updateCitizenWalk(citizen, dt, town, time) {
  if (!citizen._walk) {
    citizen._walk = {
      cx: citizen.col + 0.5,
      cy: citizen.row + 0.5,
      tx: citizen.col + 0.5,
      ty: citizen.row + 0.5,
      pickAt: 0
    }
  }
  const w = citizen._walk
  if (time >= w.pickAt) {
    // 选目标：在自己 house cell 周围 1.5 格漂移
    const dx = (Math.random() - 0.5) * 2.4
    const dy = (Math.random() - 0.5) * 2.4
    w.tx = citizen.col + 0.5 + dx
    w.ty = citizen.row + 0.5 + dy
    w.pickAt = time + 2 + Math.random() * 3
  }
  const speed = 0.6 // 格/秒
  const dx = w.tx - w.cx, dy = w.ty - w.cy
  const dist = Math.hypot(dx, dy)
  if (dist > 0.01) {
    const step = Math.min(dist, speed * dt)
    w.cx += (dx / dist) * step
    w.cy += (dy / dist) * step
  }
}
