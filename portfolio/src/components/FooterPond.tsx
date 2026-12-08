import { useEffect, useRef } from 'react'

/* ============================================================
   A top-down koi pond rendered as coloured ASCII.
   Every cell is shaded per-pixel (water caustics, ripples, rocks,
   lily pads, koi with soft shadows), then mapped to a glyph by
   brightness. Tap the water to scatter food; the koi swim to it.
   ============================================================ */

type RGB = [number, number, number]
interface Fish { rel: number; x: number; y: number; ang: number; speed: number; phase: number; seed: number; kind: number; len: number; pts: number[]; q: number[]; bbox: [number, number, number, number] }
interface Pellet { x: number; y: number; t0: number }
interface Ripple { x: number; y: number; t0: number; amp: number }

const RAMP = " .'`,:;~-+=*xzXO0#%&@"
const CALM = " .,:;~-=+*" // gentle glyphs for open water
const ROCK = "-=+*#%@" // chunky glyphs for stones
const clamp = (x: number, a = 0, b = 1) => (x < a ? a : x > b ? b : x)
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }
const mixc = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
const fr = (x: number) => x - Math.floor(x)
const hash = (x: number, y: number) => fr(Math.sin(x * 127.1 + y * 311.7) * 43758.5453)
function vnoise(x: number, y: number) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy)
  const a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1)
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy
}
const wrapPI = (a: number) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a }

const WHITE: RGB = [240, 234, 222], ORANGE: RGB = [238, 118, 52], RED: RGB = [206, 58, 44], BLACK: RGB = [34, 34, 40], GOLD: RGB = [232, 176, 66]
const KINDS: { base: RGB; patch: RGB; black: boolean }[] = [
  { base: WHITE, patch: RED, black: false },
  { base: ORANGE, patch: WHITE, black: false },
  { base: WHITE, patch: RED, black: true },
  { base: GOLD, patch: WHITE, black: false },
  { base: WHITE, patch: ORANGE, black: false },
  { base: ORANGE, patch: RED, black: true },
]
const N = 11 // spine segments in the body
const M = N + 4 // plus three tail-fin points

// pads: [x, y] in pond-normalised units, radius px at 400px height, flower
const PADS: [number, number, number, boolean][] = [
  [-0.62, -0.26, 30, true], [-0.52, 0.34, 21, false], [0.08, -0.52, 25, false],
  [0.62, 0.16, 32, true], [0.72, -0.36, 19, false], [-0.12, 0.56, 24, true],
]

export default function FooterPond() {
  const wrapRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const feedRef = useRef<(x?: number, y?: number) => void>(() => {})

  useEffect(() => {
    const wrap = wrapRef.current!, canvas = canvasRef.current!
    const ctx = canvas.getContext('2d')!
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const mono = getComputedStyle(document.documentElement).getPropertyValue('--font-mono').trim() || 'monospace'

    let W = 0, H = 0, cols = 0, rows = 0, cw = 5, ch = 9
    let cx = 0, cy = 0, ea = 1, eb = 1, scale = 1
    let fish: Fish[] = []
    const pellets: Pellet[] = []
    const ripples: Ripple[] = []
    let nextRain = 2
    const colorCache = new Map<number, string>()

    const layout = () => {
      const old = { cx, cy, ea, eb, n: fish.length }
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      W = wrap.clientWidth; H = wrap.clientHeight
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      const font = clamp(Math.sqrt((W * H) / 10700), 8, 13)
      ctx.font = `${font}px ${mono}`
      ctx.textBaseline = 'top'
      cw = ctx.measureText('M').width; ch = font * 1.12
      cols = Math.ceil(W / cw); rows = Math.ceil(H / ch)
      scale = clamp(H / 400, 0.8, 2.3)
      // stone centres sit within 13% of the nominal radius, plus the size of the outermost stones; keep all of it inside the canvas
      ea = Math.min(W * 0.42, (W / 2 - 11.5 * scale - 2) / 1.13)
      eb = Math.min(H * 0.38, ea * 1.85)
      cx = W / 2; cy = W < 700 ? H * 0.5 : H * 0.56 // the rim extends ~18% past these, so keep it inside the canvas
      const count = W < 600 ? 4 : 6
      if (old.n === count && old.ea > 1) {
        // keep the koi where they were (relative to the pond) instead of re-seeding on every resize
        const sx = ea / old.ea, sy = eb / old.eb
        const len = clamp(Math.min(W * 0.24, H * 0.3), 54, 210)
        for (const f of fish) {
          for (let k = 0; k < f.pts.length; k += 2) { f.pts[k] = cx + (f.pts[k] - old.cx) * sx; f.pts[k + 1] = cy + (f.pts[k + 1] - old.cy) * sy }
          f.x = f.pts[0]; f.y = f.pts[1]
          f.len = len * f.rel
        }
        pellets.length = 0; ripples.length = 0
        return
      }
      const len = clamp(Math.min(W * 0.24, H * 0.3), 54, 210)
      fish = Array.from({ length: count }, (_, i) => {
        const ang = hash(i, 4) * Math.PI * 2
        const rr = 0.2 + hash(i, 9) * 0.5
        const x = cx + Math.cos(ang) * ea * rr, y = cy + Math.sin(ang) * eb * rr
        const rel = 0.78 + hash(i, 1) * 0.4
        const f: Fish = { rel, x, y, ang: hash(i, 2) * 6.28, speed: 24, phase: hash(i, 8) * 6, seed: i * 3.7 + 1, kind: i % KINDS.length, len: len * rel, pts: [], q: new Array(M * 2).fill(0), bbox: [0, 0, 0, 0] }
        const L = f.len / N
        for (let k = 0; k <= N; k++) f.pts.push(x - Math.cos(f.ang) * L * k, y - Math.sin(f.ang) * L * k)
        return f
      })
    }
    layout()
    const ro = new ResizeObserver(layout)
    ro.observe(wrap)

    const pondDn = (px: number, py: number) => {
      const dx = (px - cx) / ea, dy = (py - cy) / eb
      const a = Math.atan2(dy, dx)
      return Math.hypot(dx, dy) / (1 + 0.05 * Math.sin(3 * a + 1) + 0.035 * Math.sin(5 * a + 2))
    }

    const halfWidth = (f: Fish, i: number) => {
      const wmax = f.len * 0.125
      if (i > N) return wmax * [0.5, 0.95, 0.7][i - N - 1] * 1.15
      const s = i / N
      const p = s < 0.28 ? 0.55 + 0.45 * Math.sin((s / 0.28) * Math.PI / 2) : 1 - 0.74 * smooth(0.4, 1, s)
      return wmax * p
    }

    const update = (f: Fish, t: number, dt: number) => {
      // steering: gentle wander, stay in the pond, avoid neighbours, chase food
      let vx = Math.cos(f.ang), vy = Math.sin(f.ang)
      const wob = Math.sin(t * 0.35 + f.seed) * 0.6 + Math.sin(t * 0.9 + f.seed * 2) * 0.25
      vx += -Math.sin(f.ang) * wob; vy += Math.cos(f.ang) * wob
      const dn = pondDn(f.x, f.y)
      if (dn > 0.7) {
        const k = Math.pow(clamp((dn - 0.7) / 0.25), 1.5) * 4
        const dx = cx - f.x, dy = cy - f.y, l = Math.hypot(dx, dy) || 1
        vx += (dx / l) * k; vy += (dy / l) * k
      }
      for (const o of fish) {
        if (o === f) continue
        const dx = f.x - o.x, dy = f.y - o.y, d = Math.hypot(dx, dy)
        if (d < f.len * 0.9 && d > 0.01) { const k = (1 - d / (f.len * 0.9)) * 2.2; vx += (dx / d) * k; vy += (dy / d) * k }
      }
      let chasing = false
      let best = 1e9, bp: Pellet | null = null
      for (const p of pellets) { const d = Math.hypot(p.x - f.x, p.y - f.y); if (d < best) { best = d; bp = p } }
      if (bp && best < 460) {
        chasing = true
        vx += ((bp.x - f.x) / best) * 3.2; vy += ((bp.y - f.y) / best) * 3.2
        if (best < f.len * 0.16) { pellets.splice(pellets.indexOf(bp), 1); ripples.push({ x: bp.x, y: bp.y, t0: t, amp: 0.55 }) }
      }
      const da = wrapPI(Math.atan2(vy, vx) - f.ang)
      const tr = chasing ? 2.4 : 1.1
      f.ang += clamp(da, -tr * dt, tr * dt)
      const target = (chasing ? 62 : 22 + 10 * hash(f.seed, 1)) * (f.len / 80)
      f.speed += (target - f.speed) * Math.min(1, dt * 1.2)
      f.x += Math.cos(f.ang) * f.speed * dt; f.y += Math.sin(f.ang) * f.speed * dt
      f.phase += dt * (2.6 + f.speed * 0.05)

      // rope-follow spine
      const L = f.len / N
      f.pts[0] = f.x; f.pts[1] = f.y
      for (let k = 1; k <= N; k++) {
        const px = f.pts[(k - 1) * 2], py = f.pts[(k - 1) * 2 + 1]
        let dx = f.pts[k * 2] - px, dy = f.pts[k * 2 + 1] - py
        const l = Math.hypot(dx, dy) || 1
        dx = (dx / l) * L; dy = (dy / l) * L
        f.pts[k * 2] = px + dx; f.pts[k * 2 + 1] = py + dy
      }
      // swimming undulation applied at render time, plus the tail fin
      const amp = f.len * 0.075 * (0.55 + clamp(f.speed / 60))
      const tail: number[] = []
      for (let i = 0; i < M; i++) {
        const a = Math.min(i, N)
        const pi = Math.max(0, a - 1), ni = Math.min(N, a + 1)
        let tx = f.pts[pi * 2] - f.pts[ni * 2], ty = f.pts[pi * 2 + 1] - f.pts[ni * 2 + 1]
        const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl
        let bx: number, by: number
        if (i <= N) { bx = f.pts[i * 2]; by = f.pts[i * 2 + 1] } else {
          const k = i - N
          bx = f.pts[N * 2] - tx * L * 0.95 * k; by = f.pts[N * 2 + 1] - ty * L * 0.95 * k
        }
        const w = Math.sin(f.phase - i * 0.62) * amp * Math.pow(i / N, 1.25)
        tail.push(bx - ty * w, by + tx * w)
      }
      f.q = tail
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9
      const pad = f.len * 0.4
      for (let i = 0; i < M; i++) { x0 = Math.min(x0, tail[i * 2]); x1 = Math.max(x1, tail[i * 2]); y0 = Math.min(y0, tail[i * 2 + 1]); y1 = Math.max(y1, tail[i * 2 + 1]) }
      f.bbox = [x0 - pad, y0 - pad, x1 + pad, y1 + pad]
    }

    // out: [r, g, b, lum, a]
    const out = [0, 0, 0, 0, 0, 0] // r, g, b, lum, alpha, solid(1) or open water(0)
    const fishAt = (f: Fish, px: number, py: number): boolean => {
      const bb = f.bbox
      if (px < bb[0] || px > bb[2] || py < bb[1] || py > bb[3]) return false
      const q = f.q
      let bestR = 9, bestS = 0, bestLat = 0, bestI = 0
      for (let i = 0; i < M - 1; i++) {
        const ax = q[i * 2], ay = q[i * 2 + 1], bx = q[i * 2 + 2], by = q[i * 2 + 3]
        const sx = bx - ax, sy = by - ay, sl = sx * sx + sy * sy || 1
        const u = clamp(((px - ax) * sx + (py - ay) * sy) / sl)
        const dx = px - (ax + sx * u), dy = py - (ay + sy * u)
        const d = Math.hypot(dx, dy)
        const w = halfWidth(f, i) * (1 - u) + halfWidth(f, i + 1) * u
        const rr = d / (w || 1)
        if (rr < bestR) { bestR = rr; bestS = (i + u) / N; bestLat = (dx * -sy + dy * sx) / (Math.sqrt(sl) * (w || 1)); bestI = i }
      }
      // pectoral fins
      let fin = false
      for (const side of [-1, 1]) {
        const i = 3
        const ax = q[i * 2], ay = q[i * 2 + 1], bx = q[i * 2 + 2], by = q[i * 2 + 3]
        const tx = ax - bx, ty = ay - by, tl = Math.hypot(tx, ty) || 1
        const nx = (-ty / tl) * side, ny = (tx / tl) * side
        const hw = halfWidth(f, i)
        const flap = 0.5 + 0.3 * Math.sin(f.phase * 1.3 + side)
        const fcx = ax + nx * (hw + f.len * 0.03) - (tx / tl) * f.len * 0.05, fcy = ay + ny * (hw + f.len * 0.03) - (ty / tl) * f.len * 0.05
        const rx = f.len * 0.1, ry = f.len * 0.04
        const ca = Math.atan2(ty, tx) + side * flap, c = Math.cos(ca), s = Math.sin(ca)
        const lx = (px - fcx) * c + (py - fcy) * s, ly = -(px - fcx) * s + (py - fcy) * c
        if ((lx * lx) / (rx * rx) + (ly * ly) / (ry * ry) < 1) fin = true
      }
      const body = bestR < 1.0
      if (!body && !fin) return false
      const K = KINDS[f.kind]
      const isFin = bestI >= N - 0 && body
      let col: RGB = K.base
      const s = bestS, lat = bestLat
      if (vnoise(s * 5.5 + f.seed, lat * 1.3 + f.seed * 2) > 0.56) col = K.patch
      if (s < 0.1 && f.kind % 2 === 0) col = K.patch
      if (K.black && vnoise(s * 8 + f.seed * 3, lat * 2 + 4) > 0.74) col = BLACK
      let lum = 0.5 + 0.38 * (col === BLACK ? -0.55 : col === WHITE ? 0.9 : col === RED ? 0.05 : 0.3)
      if (body) lum *= 0.82 + 0.28 * (1 - Math.abs(lat)) * (1 - Math.abs(lat) * 0.2) // rounded back catches the light
      lum += 0.05 * Math.sin(s * 40 + f.seed) // faint scale texture
      if (isFin || (!body && fin)) { col = mixc(col, WHITE, 0.45); lum = 0.5 }
      const edge = body ? smooth(1.0, 0.82, bestR) : 0.6
      out[0] = col[0]; out[1] = col[1]; out[2] = col[2]; out[3] = clamp(lum); out[4] = edge * (isFin || !body ? 0.7 : 1)
      return true
    }

    const shade = (px: number, py: number, t: number): boolean => {
      const dn = pondDn(px, py)
      if (dn > 1.18) return false

      // ---- rocks around the rim ----
      if (dn > 0.95) {
        const G = 16 * scale
        const gx = Math.floor(px / G), gy = Math.floor(py / G)
        for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
          const hx = gx + ox, hy = gy + oy
          const rcx = (hx + 0.5 + (hash(hx, hy) - 0.5) * 0.55) * G, rcy = (hy + 0.5 + (hash(hy, hx + 3) - 0.5) * 0.55) * G
          const rr = (7.5 + hash(hx + 5, hy) * 4) * scale
          const d = Math.hypot(px - rcx, py - rcy)
          if (d < rr && pondDn(rcx, rcy) > 0.98 && pondDn(rcx, rcy) < 1.13) {
            const nx = (px - rcx) / rr, ny = (py - rcy) / rr
            const h = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny))
            const light = clamp(0.5 + (-0.55 * nx - 0.65 * ny) * 0.6 + h * 0.25)
            const mossy = hash(hx * 3, hy * 5) > 0.55
            const base: RGB = mossy ? [104, 140, 96] : [162, 150, 138]
            out[0] = base[0]; out[1] = base[1]; out[2] = base[2]
            out[3] = clamp(0.3 + 0.5 * light + (vnoise(px * 0.4, py * 0.4) - 0.5) * 0.18); out[4] = 1; out[5] = 2
            return true
          }
        }
        if (dn > 1.0) {
          out[0] = 40; out[1] = 62; out[2] = 52; out[3] = 0.1 + 0.05 * vnoise(px * 0.3, py * 0.3); out[4] = smooth(1.17, 1.06, dn) * 0.9; out[5] = 0
          return true
        }
      }

      // ---- water: depth tint, drifting caustics, ripples ----
      const depth = smooth(1, 0.35, dn)
      let solid = 0
      let col: RGB = mixc([84, 168, 176], [30, 92, 128], depth)
      let lum = 0.34 + 0.06 * depth
      const c1 = Math.sin(px * 0.05 + Math.sin(py * 0.03 + t * 0.5) * 2 + t * 0.45) * Math.sin(py * 0.06 - t * 0.35 + Math.sin(px * 0.021) * 2)
      const caustic = Math.pow(1 - Math.abs(c1), 7)
      const sheen = vnoise(px * 0.02 + t * 0.05, py * 0.03) // slow mottling of the pond floor
      lum += caustic * 0.3 * (0.5 + depth * 0.5) + (sheen - 0.5) * 0.1
      col = mixc(col, [150, 214, 222], caustic * 0.5)
      for (const r of ripples) {
        const age = t - r.t0
        if (age > 3.2) continue
        const d = Math.hypot(px - r.x, py - r.y), rad = age * 52
        if (Math.abs(d - rad) > 14) continue
        const ring = Math.exp(-Math.pow((d - rad) / 4.5, 2)) + 0.5 * Math.exp(-Math.pow((d - rad * 0.62) / 4, 2))
        lum += 0.34 * ring * r.amp * (1 - age / 3.2)
      }

      // koi: soft shadow first, then the fish
      for (const f of fish) {
        if (fishAt(f, px - 9 * scale, py - 13 * scale)) { lum *= 1 - 0.42 * out[4]; col = mixc(col, [8, 24, 34], 0.4 * out[4]) }
      }
      for (const f of fish) {
        if (fishAt(f, px, py)) {
          const a = out[4]
          col = mixc(col, [out[0], out[1], out[2]], a)
          lum = lum * (1 - a) + out[3] * a
          if (a > 0.5) solid = 1
        }
      }

      // lily pads and flowers float above the fish
      PADS.forEach(([nx, ny, rad, flower], k) => {
        const bob = Math.sin(t * 0.4 + k * 1.7) * 1.4
        const pxc = cx + nx * ea * 0.93 + Math.sin(t * 0.13 + k) * 2, pyc = cy + ny * eb * 0.93 + bob
        const R = rad * scale
        const dx = px - pxc, dy = py - pyc
        if (Math.abs(dx) > R + 8 || Math.abs(dy) > R + 8) return
        const d = Math.hypot(dx, dy)
        const rot = k * 1.3
        const a = Math.atan2(dy, dx)
        // soft shadow on the water
        const ds = Math.hypot(dx - 5 * scale, dy - 7 * scale)
        if (ds < R && d >= R) lum *= 0.78
        if (d < R && Math.abs(wrapPI(a - rot)) > 0.2) {
          const v = Math.abs(Math.sin((a - rot) * 7))
          const vein = v > 0.94 && d > R * 0.12 ? 0.12 : 0
          const light = 0.34 + 0.18 * (1 - d / R) + 0.1 * vnoise(dx * 0.3 + k, dy * 0.3) + vein - 0.12 * smooth(0.82, 1, d / R)
          col = mixc([54, 120, 66], [118, 176, 96], clamp(0.35 + (1 - d / R) * 0.5 + vein))
          lum = clamp(light); solid = 1
          if (flower && d < R * 0.42) {
            const fa = (a - rot * 2 + t * 0.03)
            const petal = 0.62 + 0.38 * Math.abs(Math.cos(fa * 4))
            const fr2 = d / (R * 0.4)
            if (fr2 < petal) {
              col = mixc([252, 196, 214], [244, 120, 168], clamp(fr2 * 0.9))
              lum = clamp(0.62 + 0.3 * (1 - fr2))
              if (fr2 < 0.2) { col = [250, 214, 96]; lum = 0.78 }
            }
          }
        }
      })

      // food pellets
      for (const p of pellets) {
        const d = Math.hypot(px - p.x, py - p.y)
        if (d < 4.2) { col = [236, 200, 140]; lum = 0.9; solid = 1 }
      }

      out[0] = col[0]; out[1] = col[1]; out[2] = col[2]; out[3] = clamp(lum); out[4] = 1; out[5] = solid
      return true
    }

    const draw = (t: number, dt: number) => {
      // idle raindrops on the surface
      if (t > nextRain) {
        nextRain = t + 2.5 + Math.random() * 4
        const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * 0.8
        ripples.push({ x: cx + Math.cos(a) * ea * r, y: cy + Math.sin(a) * eb * r, t0: t, amp: 0.45 })
      }
      for (let i = ripples.length - 1; i >= 0; i--) if (t - ripples[i].t0 > 3.2) ripples.splice(i, 1)
      for (let i = pellets.length - 1; i >= 0; i--) if (t - pellets[i].t0 > 14) pellets.splice(i, 1)
      for (const f of fish) update(f, t, dt)

      ctx.clearRect(0, 0, W, H)
      let lastKey = -1
      for (let r = 0; r < rows; r++) {
        const py = (r + 0.5) * ch
        for (let c = 0; c < cols; c++) {
          const px = (c + 0.5) * cw
          if (!shade(px, py, t)) continue
          const lum = out[3], a = out[4]
          const ramp = out[5] === 1 ? RAMP : out[5] === 2 ? ROCK : CALM
          let idx = out[5] === 1 ? Math.floor(Math.pow(lum, 0.92) * (ramp.length - 1)) : out[5] === 2 ? Math.floor(clamp((lum - 0.25) / 0.6) * (ramp.length - 1)) : Math.floor(clamp((lum - 0.22) / 0.5) * (ramp.length - 1))
          if (idx < 1) idx = 1
          const k = 0.62 + 0.62 * lum
          const rr = Math.min(255, out[0] * k) & 0xf8, gg = Math.min(255, out[1] * k) & 0xf8, bb = Math.min(255, out[2] * k) & 0xf8
          const key = ((rr << 16) | (gg << 8) | bb) * 8 + Math.round(a * 7)
          if (key !== lastKey) {
            let s = colorCache.get(key)
            if (!s) { s = `rgba(${rr},${gg},${bb},${(Math.round(a * 7) / 7).toFixed(2)})`; colorCache.set(key, s) }
            ctx.fillStyle = s; lastKey = key
          }
          ctx.fillText(ramp[idx], c * cw, r * ch)
        }
      }
    }

    feedRef.current = (x?: number, y?: number) => {
      const t = performance.now() / 1000
      let px = x, py = y
      if (px === undefined || py === undefined) {
        const a = Math.random() * Math.PI * 2, r = 0.2 + Math.random() * 0.5
        px = cx + Math.cos(a) * ea * r; py = cy + Math.sin(a) * eb * r
      }
      if (pondDn(px, py) > 0.92) return
      for (let k = 0; k < 4; k++) pellets.push({ x: px + (Math.random() - 0.5) * 26, y: py + (Math.random() - 0.5) * 18, t0: t })
      if (pellets.length > 28) pellets.splice(0, pellets.length - 28)
      ripples.push({ x: px, y: py, t0: t, amp: 0.9 })
    }

    const onPointer = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect()
      feedRef.current(e.clientX - rect.left, e.clientY - rect.top)
    }
    canvas.addEventListener('pointerdown', onPointer)

    let raf = 0, visible = false, last = 0, clock = 0
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop)
      if (!visible) return
      if (now - last < (reduced ? 120 : 40)) return
      const dt = Math.min(0.08, (now - last) / 1000) * (reduced ? 0.3 : 1); last = now
      clock += dt
      draw(clock, dt)
    }
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) last = performance.now() }, { threshold: 0 })
    io.observe(wrap)
    raf = requestAnimationFrame(loop)

    return () => {
      cancelAnimationFrame(raf); io.disconnect(); ro.disconnect()
      canvas.removeEventListener('pointerdown', onPointer)
    }
  }, [])

  return (
    <div className="pond">
      <div
        className="pond-stage"
        ref={wrapRef}
        role="button"
        tabIndex={0}
        aria-label="A small koi pond. Press to drop some food in the water and the fish will swim to it."
        onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); feedRef.current() } }}
      >
        <canvas ref={canvasRef} />
        <span className="pond-hint">tap the water to feed the fish</span>
      </div>
    </div>
  )
}
