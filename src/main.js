import { screen, rectsOverlap, loadBestScore, saveBestScore } from './utils.js'
import Player from './player.js'
import Item, { TYPE_BOMB, TYPE_COIN, TYPE_GEM } from './item.js'

const STATE_MENU = 'menu'
const STATE_PLAY = 'play'
const STATE_OVER = 'over'

class Game {
  constructor() {
    this.canvas = wx.createCanvas()
    this.canvas.width = screen.width
    this.canvas.height = screen.height
    this.ctx = this.canvas.getContext('2d')

    this.player = new Player()
    this.items = []
    this.particles = []

    this.state = STATE_MENU
    this.score = 0
    this.lives = 3
    this.spawnTimer = 0
    this.spawnInterval = 0.9
    this.elapsed = 0
    this.lastTime = 0
    this.bestScore = loadBestScore()
    this.startBtn = null
    this.restartBtn = null

    this.bindInput()
    this.computeButtons()
    this.loop = this.loop.bind(this)
    requestAnimationFrame(this.loop)
  }

  computeButtons() {
    const w = 200, h = 60
    this.startBtn = {
      x: (screen.width - w) / 2,
      y: screen.height / 2 + 40,
      w, h
    }
    this.restartBtn = {
      x: (screen.width - w) / 2,
      y: screen.height / 2 + 80,
      w, h
    }
  }

  bindInput() {
    wx.onTouchStart((e) => this.onTouch(e))
    wx.onTouchMove((e) => this.onTouch(e))
  }

  onTouch(e) {
    const t = e.touches && e.touches[0]
    if (!t) return
    const x = t.clientX
    const y = t.clientY

    if (this.state === STATE_MENU) {
      if (this.hitButton(this.startBtn, x, y)) this.start()
      return
    }
    if (this.state === STATE_OVER) {
      if (this.hitButton(this.restartBtn, x, y)) this.start()
      return
    }
    // playing
    this.player.moveTo(x)
  }

  hitButton(b, x, y) {
    return x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h
  }

  start() {
    this.state = STATE_PLAY
    this.score = 0
    this.lives = 3
    this.items.length = 0
    this.particles.length = 0
    this.spawnTimer = 0
    this.spawnInterval = 0.9
    this.elapsed = 0
    this.player.reset()
  }

  spawnItem() {
    const speedScale = 1 + Math.min(1.5, this.elapsed / 30)
    this.items.push(new Item(speedScale))
  }

  emitParticles(x, y, color, n = 10) {
    for (let i = 0; i < n; i++) {
      const ang = Math.random() * Math.PI * 2
      const speed = 60 + Math.random() * 140
      this.particles.push({
        x, y,
        vx: Math.cos(ang) * speed,
        vy: Math.sin(ang) * speed,
        life: 0.5 + Math.random() * 0.3,
        age: 0,
        color
      })
    }
  }

  update(dt) {
    if (this.state !== STATE_PLAY) return

    this.elapsed += dt
    this.spawnTimer += dt
    const interval = Math.max(0.28, this.spawnInterval - this.elapsed * 0.012)
    while (this.spawnTimer >= interval) {
      this.spawnTimer -= interval
      this.spawnItem()
    }

    this.player.update()

    const pb = this.player.bounds()
    for (const it of this.items) {
      it.update(dt)
      if (!it.alive) continue
      if (rectsOverlap(pb, it.bounds())) {
        it.alive = false
        if (it.type === TYPE_BOMB) {
          this.lives -= 1
          this.emitParticles(it.x, it.y, '#ff4d4d', 18)
          if (this.lives <= 0) this.gameOver()
        } else {
          this.score += it.score
          const color = it.type === TYPE_GEM ? '#5ce1ff' : '#ffd54a'
          this.emitParticles(it.x, it.y, color, it.type === TYPE_GEM ? 16 : 10)
        }
      }
    }
    this.items = this.items.filter(i => i.alive)

    for (const p of this.particles) {
      p.age += dt
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.vy += 320 * dt
    }
    this.particles = this.particles.filter(p => p.age < p.life)
  }

  gameOver() {
    this.state = STATE_OVER
    if (this.score > this.bestScore) {
      this.bestScore = this.score
      saveBestScore(this.bestScore)
    }
  }

  drawBackground(ctx) {
    const g = ctx.createLinearGradient(0, 0, 0, screen.height)
    g.addColorStop(0, '#1b2a4a')
    g.addColorStop(1, '#0a1226')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, screen.width, screen.height)

    // simple stars (deterministic by elapsed time, slow drift)
    ctx.fillStyle = 'rgba(255,255,255,0.7)'
    for (let i = 0; i < 50; i++) {
      const sx = (i * 73) % screen.width
      const sy = ((i * 131 + this.elapsed * 18) % screen.height)
      const sz = (i % 3) + 1
      ctx.fillRect(sx, sy, sz, sz)
    }

    // ground line
    ctx.fillStyle = 'rgba(255,255,255,0.05)'
    ctx.fillRect(0, screen.height - 40, screen.width, 40)
  }

  drawHUD(ctx) {
    ctx.fillStyle = '#fff'
    ctx.font = 'bold 22px sans-serif'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'top'
    ctx.fillText(`分数: ${this.score}`, 20, 24)

    ctx.textAlign = 'right'
    ctx.fillText(`最高: ${this.bestScore}`, screen.width - 20, 24)

    // lives as hearts
    ctx.textAlign = 'left'
    for (let i = 0; i < 3; i++) {
      drawHeart(ctx, 22 + i * 28, 60, 10, i < this.lives ? '#ff4d6d' : 'rgba(255,255,255,0.2)')
    }
  }

  drawParticles(ctx) {
    for (const p of this.particles) {
      const a = 1 - p.age / p.life
      ctx.globalAlpha = a
      ctx.fillStyle = p.color
      ctx.beginPath()
      ctx.arc(p.x, p.y, 3, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.globalAlpha = 1
  }

  drawButton(ctx, b, label) {
    ctx.fillStyle = '#ffd54a'
    roundRect(ctx, b.x, b.y, b.w, b.h, 12)
    ctx.fill()
    ctx.fillStyle = '#1b2a4a'
    ctx.font = 'bold 24px sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(label, b.x + b.w / 2, b.y + b.h / 2)
  }

  drawMenu(ctx) {
    ctx.fillStyle = '#fff'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = 'bold 44px sans-serif'
    ctx.fillText('接金币躲炸弹', screen.width / 2, screen.height / 2 - 80)

    ctx.font = '20px sans-serif'
    ctx.fillStyle = 'rgba(255,255,255,0.85)'
    ctx.fillText('滑动屏幕移动篮子', screen.width / 2, screen.height / 2 - 20)
    ctx.fillText('金币 +1   宝石 +5   炸弹扣血', screen.width / 2, screen.height / 2 + 12)

    this.drawButton(ctx, this.startBtn, '开始游戏')

    ctx.font = '18px sans-serif'
    ctx.fillStyle = 'rgba(255,255,255,0.6)'
    ctx.fillText(`历史最高: ${this.bestScore}`, screen.width / 2, this.startBtn.y + this.startBtn.h + 36)
  }

  drawGameOver(ctx) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)'
    ctx.fillRect(0, 0, screen.width, screen.height)

    ctx.fillStyle = '#fff'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = 'bold 52px sans-serif'
    ctx.fillText('游戏结束', screen.width / 2, screen.height / 2 - 80)

    ctx.font = '26px sans-serif'
    ctx.fillText(`本次得分: ${this.score}`, screen.width / 2, screen.height / 2 - 20)
    ctx.fillStyle = '#ffd54a'
    ctx.fillText(`历史最高: ${this.bestScore}`, screen.width / 2, screen.height / 2 + 16)

    this.drawButton(ctx, this.restartBtn, '再来一局')
  }

  draw() {
    const ctx = this.ctx
    this.drawBackground(ctx)

    if (this.state === STATE_MENU) {
      this.drawMenu(ctx)
      return
    }

    for (const it of this.items) it.draw(ctx)
    this.player.draw(ctx)
    this.drawParticles(ctx)
    this.drawHUD(ctx)

    if (this.state === STATE_OVER) this.drawGameOver(ctx)
  }

  loop(t) {
    if (!this.lastTime) this.lastTime = t
    let dt = (t - this.lastTime) / 1000
    this.lastTime = t
    if (dt > 0.05) dt = 0.05 // clamp big steps
    this.update(dt)
    this.draw()
    requestAnimationFrame(this.loop)
  }
}

function drawHeart(ctx, cx, cy, r, color) {
  ctx.save()
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.moveTo(cx, cy + r * 0.6)
  ctx.bezierCurveTo(cx + r * 1.4, cy - r * 0.4, cx + r * 0.6, cy - r * 1.2, cx, cy - r * 0.2)
  ctx.bezierCurveTo(cx - r * 0.6, cy - r * 1.2, cx - r * 1.4, cy - r * 0.4, cx, cy + r * 0.6)
  ctx.fill()
  ctx.restore()
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

new Game()
