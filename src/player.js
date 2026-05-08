import { screen, clamp } from './utils.js'

const PLAYER_W = 76
const PLAYER_H = 56

export default class Player {
  constructor() {
    this.w = PLAYER_W
    this.h = PLAYER_H
    this.x = (screen.width - this.w) / 2
    this.y = screen.height - this.h - 60
    this.targetX = this.x
  }

  reset() {
    this.x = (screen.width - this.w) / 2
    this.y = screen.height - this.h - 60
    this.targetX = this.x
  }

  moveTo(touchX) {
    this.targetX = clamp(touchX - this.w / 2, 0, screen.width - this.w)
  }

  update() {
    // smooth follow
    this.x += (this.targetX - this.x) * 0.25
  }

  draw(ctx) {
    const { x, y, w, h } = this
    // basket body (trapezoid)
    ctx.save()
    ctx.fillStyle = '#a0522d'
    ctx.beginPath()
    ctx.moveTo(x + 6, y + 14)
    ctx.lineTo(x + w - 6, y + 14)
    ctx.lineTo(x + w - 14, y + h)
    ctx.lineTo(x + 14, y + h)
    ctx.closePath()
    ctx.fill()

    // rim
    ctx.fillStyle = '#d2691e'
    ctx.fillRect(x, y + 6, w, 12)

    // weave lines
    ctx.strokeStyle = 'rgba(0,0,0,0.25)'
    ctx.lineWidth = 1
    for (let i = 1; i < 6; i++) {
      const lx = x + (w * i) / 6
      ctx.beginPath()
      ctx.moveTo(lx, y + 14)
      ctx.lineTo(lx - 6, y + h)
      ctx.stroke()
    }
    ctx.beginPath()
    ctx.moveTo(x + 8, y + 32)
    ctx.lineTo(x + w - 8, y + 32)
    ctx.stroke()

    ctx.restore()
  }

  bounds() {
    // tighter collision around basket opening
    return {
      x: this.x + 6,
      y: this.y + 4,
      w: this.w - 12,
      h: this.h - 18
    }
  }
}
