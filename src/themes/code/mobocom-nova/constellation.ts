type Point = { x: number; y: number }
type Star = Point & { phase: number; radius: number; dx: number; dy: number; px: number; py: number }

const REACH = 145
const LINK = 116

export function createConstellation(context: CanvasRenderingContext2D) {
  const { canvas } = context
  let width = 0
  let height = 0
  let ratio = 0
  let stars: Star[] = []

  function resize(w: number, h: number) {
    if (w <= 0 || h <= 0) return
    const density = Math.min(window.devicePixelRatio || 1, 1.65, Math.sqrt(2_000_000 / (w * h)))
    if (w === width && h === height && density === ratio) return
    width = w
    height = h
    ratio = density
    canvas.width = Math.max(1, Math.round(w * density))
    canvas.height = Math.max(1, Math.round(h * density))
    context.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0)
    const count = Math.max(26, Math.min(76, Math.round(w * h / 17_000)))
    const columns = Math.max(1, Math.ceil(Math.sqrt(count * w / h)))
    const rows = Math.ceil(count / columns)
    stars = Array.from({ length: count }, (_, index) => {
      const x = ((index % columns) + .18 + Math.random() * .64) * w / columns
      const y = (Math.floor(index / columns) + .18 + Math.random() * .64) * h / rows
      return { x, y, phase: Math.random() * Math.PI * 2, radius: .9 + Math.random() * 1.25, dx: 0, dy: 0, px: x, py: y }
    })
  }

  function paint(time: number, pointer: Point | null, dark: boolean) {
    if (!stars.length) return
    context.clearRect(0, 0, width, height)
    for (const star of stars) {
      const x = star.x + Math.cos(time / 1550 + star.phase) * 7
      const y = star.y + Math.sin(time / 1900 + star.phase) * 8
      let repelX = 0, repelY = 0
      if (pointer) {
        const vx = x - pointer.x
        const vy = y - pointer.y
        const proximity = vx * vx + vy * vy
        if (proximity > 0 && proximity < REACH * REACH) {
          const distance = Math.sqrt(proximity)
          const strength = (1 - distance / REACH) * 43
          repelX = vx / distance * strength
          repelY = vy / distance * strength
        }
      }
      star.dx += (repelX - star.dx) * .17
      star.dy += (repelY - star.dy) * .17
      star.px = x + star.dx
      star.py = y + star.dy
    }

    context.strokeStyle = dark ? '#80d4ff' : '#167ce9'
    context.lineWidth = .85
    for (let index = 0; index < stars.length; index += 1) {
      const star = stars[index]
      for (let next = index + 1; next < stars.length; next += 1) {
        const neighbor = stars[next]
        const dx = star.px - neighbor.px
        const dy = star.py - neighbor.py
        const distance = dx * dx + dy * dy
        if (distance >= LINK * LINK) continue
        context.globalAlpha = (1 - Math.sqrt(distance) / LINK) * (dark ? .44 : .34)
        context.beginPath()
        context.moveTo(star.px, star.py)
        context.lineTo(neighbor.px, neighbor.py)
        context.stroke()
      }
    }
    context.globalAlpha = dark ? .7 : .57
    context.fillStyle = dark ? '#8bd5ff' : '#167ce9'
    context.beginPath()
    for (const star of stars) {
      context.moveTo(star.px + star.radius, star.py)
      context.arc(star.px, star.py, star.radius, 0, Math.PI * 2)
    }
    context.fill()
    context.globalAlpha = 1
    canvas.dataset.novaPainted = ''
  }

  return { resize, paint }
}
