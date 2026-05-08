import { screen, rand, randInt } from './utils.js'

export const TYPE_COIN = 'coin'
export const TYPE_GEM = 'gem'
export const TYPE_BOMB = 'bomb'

const TYPES = [
  { type: TYPE_COIN, weight: 70, score: 1, radius: 18 },
  { type: TYPE_GEM,  weight: 18, score: 5, radius: 16 },
  { type: TYPE_BOMB, weight: 12, score: 0, radius: 20 }
]

function pickType() {
  const total = TYPES.reduce((s, t) => s + t.weight, 0)
  let r = rand(0, total)
  for (const t of TYPES) {
    if (r < t.weight) return t
    r -= t.weight
  }
  return TYPES[0]
}

export default class Item {
  constructor(speedScale = 1) {
    const conf = pickType()
    this.type = conf.type
    this.score = conf.score
    this.r = conf.radius
    this.x = rand(this.r, screen.width - this.r)
    this.y = -this.r
    this.vy = rand(180, 280) * speedScale
    this.vx = rand(-30, 30)
    this.rot = 0
    this.vr = rand(-3, 3)
    this.alive = true
  }

  update(dt) {
    this.x += this.vx * dt
    this.y += this.vy * dt
    this.rot += this.vr * dt
    if (this.x < this.r) { this.x = this.r; this.vx *= -1 }
    if (this.x > screen.width - this.r) { this.x = screen.width - this.r; this.vx *= -1 }
    if (this.y - this.r > screen.height) this.alive = false
  }

  bounds() {
    return {
      x: this.x - this.r,
      y: this.y - this.r,
      w: this.r * 2,
      h: this.r * 2
    }
  }

  draw(ctx) {
    ctx.save()
    ctx.translate(this.x, this.y)
    ctx.rotate(this.rot)
    if (this.type === TYPE_COIN) drawCoin(ctx, this.r)
    else if (this.type === TYPE_GEM) drawGem(ctx, this.r)
    else drawBomb(ctx, this.r)
    ctx.restore()
  }
}

function drawCoin(ctx, r) {
  const grad = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.2, 0, 0, r)
  grad.addColorStop(0, '#fff7ad')
  grad.addColorStop(0.5, '#ffd54a')
  grad.addColorStop(1, '#c08a00')
  ctx.fillStyle = grad
  ctx.beginPath()
  ctx.arc(0, 0, r, 0, Math.PI * 2)
  ctx.fill()

  ctx.strokeStyle = '#8a5a00'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.arc(0, 0, r - 3, 0, Math.PI * 2)
  ctx.stroke()

  ctx.fillStyle = '#8a5a00'
  ctx.font = `bold ${Math.floor(r)}px sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('¥', 0, 1)
}

function drawGem(ctx, r) {
  ctx.fillStyle = '#5ce1ff'
  ctx.strokeStyle = '#0c6e8a'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(0, -r)
  ctx.lineTo(r, -r * 0.2)
  ctx.lineTo(r * 0.55, r)
  ctx.lineTo(-r * 0.55, r)
  ctx.lineTo(-r, -r * 0.2)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()

  ctx.fillStyle = 'rgba(255,255,255,0.55)'
  ctx.beginPath()
  ctx.moveTo(-r * 0.3, -r * 0.6)
  ctx.lineTo(r * 0.1, -r * 0.6)
  ctx.lineTo(-r * 0.05, -r * 0.1)
  ctx.closePath()
  ctx.fill()
}

function drawBomb(ctx, r) {
  // body
  ctx.fillStyle = '#1f1f1f'
  ctx.beginPath()
  ctx.arc(0, r * 0.1, r * 0.95, 0, Math.PI * 2)
  ctx.fill()

  // highlight
  ctx.fillStyle = 'rgba(255,255,255,0.25)'
  ctx.beginPath()
  ctx.arc(-r * 0.3, -r * 0.2, r * 0.3, 0, Math.PI * 2)
  ctx.fill()

  // fuse cap
  ctx.fillStyle = '#555'
  ctx.fillRect(-r * 0.18, -r * 0.95, r * 0.36, r * 0.3)

  // fuse
  ctx.strokeStyle = '#aa6a3a'
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.moveTo(0, -r * 0.95)
  ctx.quadraticCurveTo(r * 0.6, -r * 1.4, r * 0.4, -r * 1.6)
  ctx.stroke()

  // spark
  ctx.fillStyle = '#ff9a1f'
  ctx.beginPath()
  ctx.arc(r * 0.42, -r * 1.62, 4, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#fff5ad'
  ctx.beginPath()
  ctx.arc(r * 0.42, -r * 1.62, 2, 0, Math.PI * 2)
  ctx.fill()
}
