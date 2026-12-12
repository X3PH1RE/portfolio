import { useEffect, useRef, useState } from 'react'

/* ============================================================
   A calm lakeside scene rendered as coloured ASCII.
   Sky, sun/moon, stars, aurora, clouds and rain follow the
   visitor's local clock. Debug: ?hour=18.5&weather=rain|snow|clear|cloudy
   ============================================================ */

// extra characters used only for hand-placed ASCII art (boats), never chosen by brightness
const ART = '\\-='
const RAMP = ` .'\`^",:;Il!i><~+_?][}{1)(|/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$`
const GLYPHS = RAMP + ART
const HZ = 0.6 // horizon line (0 = top, 1 = bottom)

type V3 = [number, number, number]

/* ---------- maths helpers ---------- */
const clamp = (x: number, a = 0, b = 1) => (x < a ? a : x > b ? b : x)
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}
const fract = (x: number) => x - Math.floor(x)
const hash2 = (x: number, y: number) => fract(Math.sin(x * 127.1 + y * 311.7) * 43758.5453)
function vnoise(x: number, y: number) {
  const ix = Math.floor(x), iy = Math.floor(y)
  const fx = x - ix, fy = y - iy
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy)
  const a = hash2(ix, iy), b = hash2(ix + 1, iy)
  const c = hash2(ix, iy + 1), d = hash2(ix + 1, iy + 1)
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy
}
function fbm(x: number, y: number, oct = 4) {
  let s = 0, amp = 0.5
  for (let i = 0; i < oct; i++) {
    s += vnoise(x, y) * amp
    x = x * 2.03 + 11.7
    y = y * 2.03 + 3.1
    amp *= 0.5
  }
  return s
}
const mix = (a: number, b: number, t: number) => a + (b - a) * t

/* ---------- sky palettes by hour ---------- */
const KEYS: { h: number; top: V3; mid: V3; hor: V3 }[] = [
  { h: 0, top: [5, 8, 26], mid: [10, 14, 40], hor: [20, 28, 62] },
  { h: 4.5, top: [10, 14, 42], mid: [24, 26, 72], hor: [44, 46, 100] },
  { h: 5.4, top: [30, 36, 96], mid: [100, 72, 136], hor: [236, 132, 122] },
  { h: 6.1, top: [72, 98, 172], mid: [220, 132, 152], hor: [255, 178, 96] },
  { h: 7.2, top: [98, 152, 216], mid: [196, 204, 232], hor: [255, 208, 152] },
  { h: 9, top: [84, 152, 222], mid: [152, 202, 238], hor: [214, 232, 242] },
  { h: 12, top: [48, 122, 212], mid: [104, 172, 232], hor: [168, 214, 242] },
  { h: 16, top: [66, 128, 206], mid: [130, 176, 222], hor: [206, 224, 232] },
  { h: 17.4, top: [72, 104, 186], mid: [214, 172, 192], hor: [255, 202, 122] },
  { h: 18.3, top: [58, 62, 144], mid: [226, 106, 140], hor: [255, 152, 72] },
  { h: 19, top: [40, 34, 112], mid: [184, 72, 132], hor: [250, 112, 92] },
  { h: 19.8, top: [22, 24, 78], mid: [112, 58, 120], hor: [222, 98, 112] },
  { h: 20.8, top: [12, 16, 56], mid: [42, 42, 106], hor: [98, 72, 130] },
  { h: 21.8, top: [7, 10, 32], mid: [16, 22, 60], hor: [34, 42, 88] },
  { h: 24, top: [5, 8, 26], mid: [10, 14, 40], hor: [20, 28, 62] },
]

function palette(h: number, top: V3, mid: V3, hor: V3) {
  let i = 0
  while (i < KEYS.length - 2 && h > KEYS[i + 1].h) i++
  const a = KEYS[i], b = KEYS[i + 1]
  const t = smooth(0, 1, clamp((h - a.h) / (b.h - a.h)))
  for (let k = 0; k < 3; k++) {
    top[k] = mix(a.top[k], b.top[k], t)
    mid[k] = mix(a.mid[k], b.mid[k], t)
    hor[k] = mix(a.hor[k], b.hor[k], t)
  }
}

/* ---------- environment (recomputed each frame) ---------- */
interface Env {
  t: number; ar: number
  day: number; night: number
  cloud: number; rain: number; snow: number; wet: number
  sx: number; sy: number; sunAmt: number
  mx: number; my: number; moonAmt: number
  top: V3; mid: V3; hor: V3
  tw: number; glow: number
  f: number; hc: number
}

function makeEnv(): Env {
  return {
    t: 0, ar: 1.6, day: 1, night: 0, cloud: 0.3, rain: 0, snow: 0, wet: 0,
    sx: 0.5, sy: 0.2, sunAmt: 1, mx: 0.5, my: 0.2, moonAmt: 0,
    top: [0, 0, 0], mid: [0, 0, 0], hor: [0, 0, 0], tw: 0, glow: 0, f: 1, hc: 0.8,
  }
}

interface Wx { cloud: number; rain: number; snow: number }

function weatherAt(now: number, override: string | null): Wx {
  if (override === 'clear') return { cloud: 0.05, rain: 0, snow: 0 }
  if (override === 'cloudy') return { cloud: 0.7, rain: 0, snow: 0 }
  if (override === 'rain') return { cloud: 0.92, rain: 1, snow: 0 }
  if (override === 'snow') return { cloud: 0.9, rain: 0, snow: 1 }
  const hr = Math.floor(now / 3600000)
  const f = smooth(0, 1, (now / 3600000) - hr)
  const hh = (i: number) => fract(Math.sin(i * 12.9898 + 78.233) * 43758.5453)
  const c = mix(hh(hr), hh(hr + 1), f)
  const rain = smooth(0.85, 0.97, c)
  return { cloud: clamp(0.08 + 0.7 * c + rain * 0.2), rain, snow: 0 }
}

function updateEnv(e: Env, h: number, t: number, ar: number, wx: Wx) {
  e.t = t; e.ar = ar; e.cloud = wx.cloud; e.rain = wx.rain; e.snow = wx.snow
  e.wet = Math.max(wx.rain, wx.snow * 0.85)
  e.f = clamp(ar / 1.5, 0.55, 1)
  e.hc = mix(0.74, 0.8, clamp((ar - 0.5) / 1.0))
  palette(h, e.top, e.mid, e.hor)

  const f = (h - 6) / 12.5
  const elev = Math.sin(Math.PI * f)
  const sunVisible = f > -0.12 && f < 1.12
  e.sunAmt = sunVisible ? smooth(-0.1, 0.06, elev) : 0
  // the sun rises and sets into the same valley between the ridges, on opposite shoulders
  e.sx = 0.47 + 0.22 * clamp(f, -0.1, 1.1)
  e.sy = HZ - elev * 0.4
  // twilight strength (golden hour, sunset/sunrise and the afterglow) and how much the horizon glows
  const eg = f > -0.3 && f < 1.3 ? Math.sin(Math.PI * f) : -1
  e.tw = Math.exp(-((eg / 0.2) ** 2))
  e.glow = smooth(-0.4, -0.02, eg)

  const hh = h < 12 ? h + 24 : h
  const g = (hh - 18.5) / 11.5
  const mel = Math.sin(Math.PI * g)
  e.moonAmt = g > -0.05 && g < 1.05 ? smooth(-0.05, 0.1, mel) : 0
  e.mx = 0.69 - 0.24 * clamp(g, 0, 1)
  e.my = HZ - mel * 0.38

  e.day = smooth(-0.14, 0.3, elev)
  e.night = 1 - e.day
}

/* ---------- terrain ---------- */
const ridge = (e: Env, k: number, X: number) => {
  const base = [0.1, 0.055, 0.02][k]
  const amp = [0.12, 0.09, 0.06][k]
  const fr = [2.2, 3.1, 4.4][k]
  const valley = Math.exp(-(((X - 0.58) * e.ar / 0.2) ** 2)) * [0.15, 0.1, 0.05][k]
  return HZ - base - amp * fbm(X * fr + k * 9.3 + 2, k * 4.1, 3) + valley + 0.01 * e.wet
}

const shoreY = (e: Env, X: number) => {
  // wide, flat-topped headland (width measured in height units so it keeps its shape on any screen)
  const u = Math.abs(X - e.hc) * e.ar / (0.34 * e.f)
  const b = Math.exp(-u * u * u)
  const l = Math.exp(-(((X - 0.02) * e.ar / 0.16) ** 2))
  return 0.97 - 0.31 * b - 0.09 * l - 0.015 * vnoise(X * 22, 3)
}

// pines: [offset from the cabin in height-units, height]
const TREES: [number, number][] = [
  [-0.3, 0.1], [-0.22, 0.14], [-0.16, 0.2], [0.12, 0.17], [0.17, 0.25], [0.23, 0.2], [0.29, 0.15],
]

/* ---------- sky + mountains ---------- */
function sky(e: Env, X: number, Y: number, o: V3) {
  // three-stop gradient: zenith -> mid band -> horizon
  const k = clamp(Y / HZ)
  const ka = smooth(0, 0.6, k)
  const kb = Math.pow(smooth(0.4, 1, k), 1.25)
  let r = mix(mix(e.top[0], e.mid[0], ka), e.hor[0], kb)
  let g = mix(mix(e.top[1], e.mid[1], ka), e.hor[1], kb)
  let b = mix(mix(e.top[2], e.mid[2], ka), e.hor[2], kb)

  // warm glow around the sun (also while it is just below the horizon)
  if (e.glow > 0.001) {
    const dx = (X - e.sx) * e.ar, dy = Y - e.sy
    const d2 = dx * dx + dy * dy
    // wide horizontal band hugging the horizon + round bloom
    const band = Math.exp(-(dx * dx / 0.2 + (Y - HZ) * (Y - HZ) / 0.006)) * e.tw * e.glow * 0.5
    const bloom = Math.exp(-d2 / 0.045) * e.glow * (0.28 + 0.45 * e.tw)
    // blend toward a warm target (rather than adding light) so bright horizons never clip to yellow
    const gs = clamp((band + bloom) * 1.15)
    r = mix(r, 255, gs); g = mix(g, mix(215, 118, e.tw), gs); b = mix(b, mix(160, 96, e.tw), gs)
    // crepuscular rays fanning out of the sun
    if (e.tw > 0.08) {
      const ang = Math.atan2(dy, dx)
      const ray = Math.pow(0.5 + 0.5 * Math.sin(ang * 16 + Math.sin(ang * 5 + e.t * 0.05) * 2 + e.t * 0.03), 3)
      const ra = ray * e.tw * e.glow * Math.exp(-Math.sqrt(d2) / 0.55) * 0.2 * smooth(HZ + 0.02, HZ - 0.08, Y)
      r += 255 * ra; g += 170 * ra; b += 110 * ra
    }
  }
  // the sun disc
  if (e.sunAmt > 0.001) {
    const dx = (X - e.sx) * e.ar, dy = Y - e.sy
    const dd = Math.sqrt(dx * dx + dy * dy)
    const warm = e.tw // reddish when low
    const disc = e.sunAmt * smooth(0.05, 0.04, dd)
    r = mix(r, 255, disc); g = mix(g, 245 - 105 * warm, disc); b = mix(b, 214 - 140 * warm, disc)
  }
  // moon
  if (e.moonAmt > 0.001) {
    const dx = (X - e.mx) * e.ar, dy = Y - e.my
    const d2 = dx * dx + dy * dy
    const gl = e.moonAmt * Math.exp(-d2 / 0.02) * 0.28 * (1 - e.cloud * 0.6)
    r += 140 * gl; g += 160 * gl; b += 220 * gl
    const dd = Math.sqrt(d2)
    const disc = e.moonAmt * smooth(0.036, 0.029, dd)
    // soft craters
    const cr = 0.88 + 0.12 * vnoise(dx * 90, dy * 90)
    r = mix(r, 236 * cr, disc); g = mix(g, 238 * cr, disc); b = mix(b, 250 * cr, disc)
  }

  const nightClear = e.night * (1 - e.cloud * 0.85) * (1 - e.wet)
  if (nightClear > 0.05 && Y < HZ) {
    // stars
    const cx = Math.floor(X * 480), cy = Math.floor(Y * 200)
    const s = hash2(cx, cy)
    if (s > 0.962) {
      const tw = 0.55 + 0.45 * Math.sin(e.t * (1 + s * 3) + s * 60)
      const a = nightClear * tw * smooth(HZ, HZ * 0.5, Y) * ((s - 0.962) / 0.038 * 0.6 + 0.4)
      r += 230 * a; g += 235 * a; b += 255 * a
    }
    // aurora
    const yc = 0.2 + 0.07 * Math.sin(X * 5 + e.t * 0.08) + 0.04 * Math.sin(X * 11 - e.t * 0.05)
    const band = Math.exp(-(((Y - yc) / 0.075) ** 2))
    const curtain = 0.5 + 0.5 * Math.sin(X * 22 + e.t * 0.25 + Math.sin(X * 4 + e.t * 0.1) * 2.5)
    const ray = 0.55 + 0.45 * vnoise(X * 60 + e.t * 0.1, Y * 3)
    const a = band * curtain * ray * nightClear * 0.95 * smooth(HZ * 0.9, HZ * 0.5, Y)
    const pk = smooth(yc - 0.05, yc + 0.12, Y) // green low, violet high
    r += mix(40, 150, 1 - pk) * a; g += mix(255, 70, 1 - pk) * a; b += mix(160, 220, 1 - pk) * a
  }

  // high wispy cirrus: catches the first and last light even on clear days
  if (Y < HZ * 0.9 && e.cloud < 0.6 && e.wet < 0.2) {
    const cn = fbm(X * e.ar * 0.7 + e.t * 0.004, Y * 20, 3)
    const cd = smooth(0.52, 0.8, cn) * 0.55 * (1 - e.cloud * 1.4) * smooth(HZ * 0.9, HZ * 0.35, Y) * (0.25 + 0.75 * e.tw + 0.3 * e.day)
    if (cd > 0.01) {
      const gr = mix(235, 255, e.tw), gg = mix(238, 168, e.tw), gb = mix(250, 130, e.tw)
      const nl = 1 - e.night * 0.85
      r = mix(r, gr * nl + 30 * (1 - nl), cd); g = mix(g, gg * nl + 34 * (1 - nl), cd); b = mix(b, gb * nl + 60 * (1 - nl), cd)
    }
  }

  // clouds
  if (e.cloud > 0.05 && Y < HZ * 0.97) {
    const drift = e.t * 0.006
    const nx = X * e.ar * 1.9 + drift, ny = Y * 5.4
    const n = fbm(nx, ny, 4)
    const th = 0.74 - 0.42 * e.cloud
    const dens = smooth(th, th + 0.17, n) * smooth(HZ, HZ * 0.72, Y) * smooth(0, 0.07, Y)
    if (dens > 0.01) {
      const n2 = fbm(nx + 0.05, ny + 0.12, 3)
      const lit = clamp(0.5 + (n - n2) * 9)
      const dl = e.day
      const tw = e.tw
      // lit side picks up the horizon colour, shadow side the sky colour
      let lr = mix(130, mix(255, e.hor[0], 0.35), dl)
      let lg = mix(140, mix(255, e.hor[1], 0.35), dl)
      let lb = mix(185, mix(255, e.hor[2], 0.35), dl)
      let sr = mix(34, e.top[0] * 0.8 + 40, dl), sg = mix(40, e.top[1] * 0.8 + 40, dl), sb = mix(70, e.top[2] * 0.8 + 50, dl)
      // twilight: undersides glow gold and rose, shadows go violet
      const dxs = (X - e.sx) * e.ar
      const near = Math.exp(-(dxs * dxs) / 0.35) * smooth(0, HZ, Y) // brighter toward the sun
      // lit undersides blend the horizon colour with the rose of the mid band
      const gr = Math.min(255, mix(e.hor[0], e.mid[0] + 40, 0.45) * 1.08 + 24)
      const gg = Math.min(255, mix(e.hor[1], e.mid[1] + 20, 0.45) * 1.0 + 16)
      const gb = Math.min(255, mix(e.hor[2], e.mid[2] + 30, 0.45) * 1.05 + 20)
      lr = mix(lr, mix(gr, 255, near * 0.3), tw * 0.9)
      lg = mix(lg, mix(gg, 170, near * 0.3), tw * 0.9)
      lb = mix(lb, mix(gb, 140, near * 0.3), tw * 0.9)
      sr = mix(sr, e.mid[0] * 0.55 + 22, tw * 0.8)
      sg = mix(sg, e.mid[1] * 0.45 + 12, tw * 0.8)
      sb = mix(sb, e.mid[2] * 0.7 + 40, tw * 0.8)
      const grey = e.wet * 0.7
      let cr = mix(sr, lr, lit), cg = mix(sg, lg, lit), cb = mix(sb, lb, lit)
      cr = mix(cr, 70 + 60 * dl, grey); cg = mix(cg, 78 + 62 * dl, grey); cb = mix(cb, 96 + 60 * dl, grey)
      const a = dens * (0.6 + 0.4 * e.cloud)
      r = mix(r, cr, a); g = mix(g, cg, a); b = mix(b, cb, a)
    }
  }

  // rain darkens the whole sky a little
  if (e.wet > 0) {
    const m = e.wet * 0.35
    r = mix(r, 70 + 50 * e.day, m); g = mix(g, 80 + 55 * e.day, m); b = mix(b, 100 + 50 * e.day, m)
  }

  // mountain ridges, far -> near
  for (let m = 0; m < 3; m++) {
    const rY = ridge(e, m, X)
    if (Y > rY) {
      const depth = (Y - rY) / 0.25
      const haze = clamp([0.42, 0.2, 0.0][m] * (1 + e.tw * 0.7))
      const dl = e.day
      const dr = mix(10 + m * 3, 52 - m * 14, dl), dg = mix(14 + m * 3, 62 - m * 6, dl), db = mix(36 + m * 4, 112 - m * 14, dl)
      let mr = mix(dr, e.hor[0], haze * (0.55 + 0.45 * dl))
      let mg = mix(dg, e.hor[1], haze * (0.55 + 0.45 * dl))
      let mb = mix(db, e.hor[2], haze * (0.55 + 0.45 * dl))
      // layers turn violet and rose at twilight (atmospheric perspective)
      const vt = e.tw * [0.5, 0.35, 0.12][m]
      mr = mix(mr, e.mid[0] * 0.7 + 30, vt); mg = mix(mg, e.mid[1] * 0.5 + 16, vt); mb = mix(mb, e.mid[2] * 0.8 + 40, vt)
      // rim light on the ridge crest, strongest when the sun is low
      const rim = smooth(0.025, 0, Y - rY) * (0.35 * e.sunAmt + 0.5 * e.tw * e.glow)
      mr += 255 * rim * 0.55; mg += 190 * rim * 0.4; mb += 130 * rim * 0.25
      // snow-ish highlight on the far peaks
      if (m === 0) {
        const sn = smooth(0.035, 0.0, Y - rY) * (0.4 + 0.6 * e.day)
        mr = mix(mr, 235, sn * 0.5); mg = mix(mg, 238, sn * 0.5); mb = mix(mb, 250, sn * 0.5)
      }
      if (e.snow > 0) {
        const sn = e.snow * smooth(0.1, 0.0, Y - rY) * 0.55
        mr = mix(mr, 225, sn); mg = mix(mg, 232, sn); mb = mix(mb, 246, sn)
      }
      // mist pooling toward the base
      const mist = smooth(HZ - 0.07, HZ, Y) * (0.5 - m * 0.2)
      mr = mix(mr, e.hor[0] * (0.7 + 0.3 * e.day), mist)
      mg = mix(mg, e.hor[1] * (0.7 + 0.3 * e.day), mist)
      mb = mix(mb, e.hor[2] * (0.7 + 0.3 * e.day), mist)
      const sh = 1 - 0.25 * clamp(depth)
      r = mr * sh; g = mg * sh; b = mb * sh
    }
  }
  o[0] = r; o[1] = g; o[2] = b
}

/* ---------- pines & cabin ---------- */
function props(e: Env, X: number, Y: number, o: V3): boolean {
  // cabin
  const sy0 = shoreY(e, e.hc)
  const cdx = (X - e.hc) * e.ar
  const cy = sy0 + 0.002
  if (Math.abs(cdx) < 0.06 && Y > cy - 0.075 && Y < cy + 0.002) {
    const wallTop = cy - 0.036
    if (Y > wallTop && Math.abs(cdx) < 0.036) {
      const dl = e.day
      let r = mix(92, 150, dl), g = mix(68, 100, dl), b = mix(62, 66, dl)
      r *= 0.7 + 0.3 * vnoise(Y * 200, 1); g *= 0.7 + 0.3 * vnoise(Y * 200, 1); b *= 0.7 + 0.3 * vnoise(Y * 200, 1)
      // window
      const wx = cdx - 0.012, wy = Y - (cy - 0.02)
      if (Math.abs(wx) < 0.009 && Math.abs(wy) < 0.008) {
        const glow = 0.45 + 0.55 * e.night
        r = mix(r, 255, glow); g = mix(g, 196, glow); b = mix(b, 100, glow)
      }
      // lamplight washing over the walls around the window
      const halo = Math.exp(-((wx * wx + wy * wy) / 0.0011)) * (0.25 + 0.6 * e.night)
      r += 150 * halo; g += 96 * halo; b += 40 * halo
      o[0] = r; o[1] = g; o[2] = b
      return true
    }
    // roof
    const roofH = (wallTop - (cy - 0.07))
    const rt = (Y - (cy - 0.07)) / roofH
    if (rt >= 0 && rt <= 1 && Math.abs(cdx) < 0.016 + 0.034 * rt + 0.004) {
      const dl = e.day
      o[0] = mix(64, 88, dl); o[1] = mix(46, 52, dl); o[2] = mix(76, 56, dl)
      // moonlit edge along the eaves
      const eave = smooth(0.22, 0, rt) * e.night * 0.5
      o[0] += 70 * eave; o[1] += 80 * eave; o[2] += 110 * eave
      if (e.snow > 0) {
        const lv = 130 + 115 * dl
        o[0] = mix(o[0], lv, e.snow * 0.85); o[1] = mix(o[1], lv + 5, e.snow * 0.85); o[2] = mix(o[2], lv + 15, e.snow * 0.85)
      }
      return true
    }
  }
  // chimney smoke
  const sdy = (cy - 0.075) - Y
  if (sdy > 0 && sdy < 0.3) {
    const cxs = e.hc + 0.012 + Math.sin(sdy * 14 - e.t * 0.6) * 0.003 * (1 + sdy * 20) + sdy * 0.05
    const w = 0.004 + sdy * 0.06
    const dens = Math.exp(-((((X - cxs) * e.ar) / w) ** 2)) * (1 - sdy / 0.3) * (0.5 + 0.5 * vnoise(sdy * 25 - e.t * 0.5, X * 40))
    if (dens > 0.18) {
      // handled in the caller as a blend (flag via negative return not needed: tint o)
      o[0] = -dens
    }
  }
  // pines
  for (let i = 0; i < TREES.length; i++) {
    const tx = e.hc + TREES[i][0] * e.f / e.ar, th = TREES[i][1]
    const base = shoreY(e, tx) + 0.012
    const yy = (base - Y) / th
    if (yy > 0 && yy < 1) {
      const hw = th * 0.2 * (1 - yy) * (0.72 + 0.28 * fract(yy * 5.5)) + 0.002
      if (Math.abs(X - tx) * e.ar < hw) {
        const dl = e.day
        const rimL = Math.max(0, (X - tx) * e.ar > 0 ? 0 : 0.5) * e.sunAmt
        o[0] = mix(5, 18, dl) + e.hor[0] * 0.05 * dl + 40 * rimL * 0.2
        o[1] = mix(14, 46, dl) + e.hor[1] * 0.05 * dl + 40 * rimL * 0.3
        o[2] = mix(20, 42, dl) + e.hor[2] * 0.04 * dl
        if (e.snow > 0) {
          const sn = e.snow * (0.3 + 0.35 * fract(yy * 5.5)) * (0.5 + 0.5 * vnoise(X * 120, Y * 80))
          const lv = 120 + 120 * dl
          o[0] = mix(o[0], lv, sn); o[1] = mix(o[1], lv + 6, sn); o[2] = mix(o[2], lv + 18, sn)
        }
        return true
      }
    }
  }
  return false
}

/* ---------- full scene ---------- */
function scene(e: Env, X: number, Y: number, o: V3, w: number) {
  // props sit above everything
  o[0] = 0
  if (props(e, X, Y, o)) return
  const smoke = o[0] < 0 ? -o[0] : 0

  const shore = shoreY(e, X)
  if (Y > shore) {
    // land
    const dl = e.day
    const n = vnoise(X * 140, Y * 90)
    let r = mix(7, 34, dl) * (0.8 + 0.4 * n)
    let g = mix(15, 66, dl) * (0.8 + 0.4 * n)
    let b = mix(18, 52, dl) * (0.8 + 0.4 * n)
    const edge = smooth(0.03, 0, Y - shore)
    r += e.hor[0] * 0.28 * edge * dl; g += e.hor[1] * 0.28 * edge * dl; b += e.hor[2] * 0.2 * edge * dl
    if (e.snow > 0) {
      const lv = 95 + 140 * dl
      const k = e.snow * 0.62 * (0.75 + 0.25 * n)
      r = mix(r, lv, k); g = mix(g, lv + 6, k); b = mix(b, lv + 20, k)
    }
    // window light spilling on the ground
    const wd = ((X - (e.hc + 0.012)) * e.ar) ** 2 + (Y - (shoreY(e, e.hc) - 0.02)) ** 2
    const spill = Math.exp(-wd / 0.004) * (0.3 + 0.7 * e.night) * 0.5
    r += 255 * spill; g += 180 * spill; b += 90 * spill
    // lower land fades to deep shadow
    const sh = 1 - 0.55 * smooth(shore, 1, Y)
    o[0] = r * sh; o[1] = g * sh; o[2] = b * sh
  } else if (Y > HZ) {
    // water: mirrored sky with ripples
    const dy = Y - HZ
    const rip = Math.sin(dy * 260 + X * 36 + e.t * 1.4 + Math.sin(X * 55 + e.t * 0.7) * 1.6)
    const Xr = X + rip * 0.0012 * (1 + dy * 18)
    const Yr = HZ - dy * 0.85 + rip * 0.0016
    sky(e, Xr, Yr, o)
    const dl = e.day
    const tr = mix(10, 20, dl), tg = mix(40, 110, dl), tb = mix(64, 140, dl)
    const deep = smooth(0, 0.4, dy)
    let r = mix(o[0], tr, 0.18 + 0.3 * deep)
    let g = mix(o[1], tg, 0.18 + 0.3 * deep)
    let b = mix(o[2], tb, 0.18 + 0.3 * deep)
    const sh = 1 + 0.1 * rip * smooth(0, 0.15, dy)
    r *= sh; g *= sh; b *= sh
    // glitter under whichever light is up
    const lx = e.sunAmt > e.moonAmt ? e.sx : e.mx
    const la = Math.max(e.sunAmt, e.moonAmt * 0.8) * (1 - e.cloud * 0.6)
    if (la > 0.05) {
      const spread = 0.04 + 0.25 * dy
      const beam = Math.exp(-((((X - lx) * e.ar) / spread) ** 2)) * la
      const sp = hash2(Math.floor(X * 360 + 7), Math.floor(Y * 200 + Math.floor(e.t * 2.2)))
      if (sp > 0.78) {
        const k = beam * (sp - 0.78) * 4.5
        const warm = e.sunAmt > e.moonAmt
        r += (warm ? 255 : 190) * k; g += (warm ? 225 : 210) * k; b += (warm ? 170 : 255) * k
      }
      r += (e.sunAmt > e.moonAmt ? 90 : 40) * beam * 0.25
      g += (e.sunAmt > e.moonAmt ? 70 : 50) * beam * 0.25
      b += (e.sunAmt > e.moonAmt ? 40 : 70) * beam * 0.25
    }
    o[0] = r; o[1] = g; o[2] = b
  } else {
    sky(e, X, Y, o)
  }

  // chimney smoke
  if (smoke > 0) {
    const a = clamp(smoke * 0.9)
    const lvl = 90 + 120 * e.day
    o[0] = mix(o[0], lvl, a); o[1] = mix(o[1], lvl, a); o[2] = mix(o[2], lvl + 10, a)
  }

  // snowflakes: two drifting layers for depth
  if (e.snow > 0.02) {
    for (let L = 0; L < 2; L++) {
      const sc = L === 0 ? 1 : 1.7
      const fx = Math.floor(w * sc * X + Math.sin(e.t * 0.45 + Y * 7 + L * 2) * 1.6)
      const fy = Math.floor(Y * 150 * sc - e.t * (L === 0 ? 7 : 4))
      const hsh = hash2(fx + L * 31, fy)
      if (hsh > 1 - 0.035 * e.snow) {
        const a = (L === 0 ? 0.95 : 0.6) * e.snow
        o[0] = mix(o[0], 245, a); o[1] = mix(o[1], 248, a); o[2] = mix(o[2], 255, a)
      }
    }
    const m = e.snow * 0.1
    o[0] = mix(o[0], o[0] * 0.85, m); o[1] = mix(o[1], o[1] * 0.9, m)
  }

  // rain streaks
  if (e.rain > 0.02) {
    const cx = Math.floor(w * X)
    const col = hash2(cx, 7.7)
    const ph = fract(Y * 1.3 * 2 - e.t * (1.6 + col * 0.8) + col * 9) // minus: streaks fall (Y grows downward)
    if (ph < 0.09 * e.rain && col > 0.55) {
      const a = 0.35 * e.rain
      o[0] = mix(o[0], 190, a); o[1] = mix(o[1], 205, a); o[2] = mix(o[2], 225, a)
    }
    // overall cool dimming
    const m = e.rain * 0.18
    o[0] = mix(o[0], o[0] * 0.8, m); o[1] = mix(o[1], o[1] * 0.85, m); o[2] = mix(o[2], o[2] * 0.95, m)
  }
}

/* ---------- time labels ---------- */
function phaseName(h: number) {
  if (h < 4.5 || h >= 21.5) return 'night'
  if (h < 5.8) return 'before dawn'
  if (h < 7.4) return 'sunrise'
  if (h < 11) return 'morning'
  if (h < 15) return 'midday'
  if (h < 17.4) return 'afternoon'
  if (h < 19.2) return 'golden hour'
  return 'dusk'
}
function weatherName(cloud: number, rain: number, snow: number) {
  if (snow > 0.3) return 'snow'
  if (rain > 0.3) return 'rain'
  if (cloud > 0.6) return 'overcast'
  if (cloud > 0.3) return 'drifting clouds'
  return 'clear'
}


/* ============================================================
   Component
   ============================================================ */
export default function AsciiScene() {
  const wrapRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const dimRef = useRef<HTMLDivElement>(null)
  const capRef = useRef<HTMLDivElement>(null)
  const [caption, setCaption] = useState('')
  // dev-only time controller (null hour = live clock)
  const dbg = useRef<{ hour: number | null; weather: string | null; playing: boolean }>({ hour: null, weather: null, playing: false })
  const [ui, setUi] = useState({ hour: 12, live: true, playing: false, weather: 'auto' })
  const update = (patch: Partial<typeof ui>) => {
    const n = { ...ui, ...patch }
    setUi(n)
    dbg.current.hour = n.live ? null : n.hour
    dbg.current.playing = n.playing && !n.live
    dbg.current.weather = n.weather === 'auto' ? null : n.weather
  }

  useEffect(() => {
    const wrap = wrapRef.current!
    const canvas = canvasRef.current!
    const dim = dimRef.current!
    const cap = capRef.current!
    const ctx = canvas.getContext('2d')!
    const params = new URLSearchParams(window.location.search)
    const hourOverride = params.get('hour')
    const weatherOverride = params.get('weather')
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    const low = document.createElement('canvas')
    const lctx = low.getContext('2d')!
    const mask = document.createElement('canvas')
    const mctx = mask.getContext('2d')!
    const atlas = document.createElement('canvas')

    const env = makeEnv()
    const o: V3 = [0, 0, 0]
    let W = 0, H = 0, gw = 8, gh = 14
    let img: ImageData
    let ovr = new Uint8Array(0) // per-cell forced glyph (index+1 into GLYPHS), 0 = choose by brightness
    const glyphAt = (cx: number, cy: number, ch: string) => {
      if (cx < 0 || cy < 0 || cx >= W || cy >= H) return
      ovr[cy * W + cx] = GLYPHS.indexOf(ch) + 1
    }
    let raf = 0
    let visible = true
    let last = 0
    let real: Wx | null = null
    const wx: Wx = { ...weatherAt(Date.now(), weatherOverride) }
    let lastUi = 0
    const start = performance.now()

    const setup = () => {
      const rect = wrap.getBoundingClientRect()
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      let cw = rect.width < 640 ? 4 : 5
      // keep the cell count (and so the per-frame cost) bounded on big or high-res screens
      while ((rect.width / cw) * (rect.height / Math.round(cw * 1.8)) > 18000) cw++
      const ch = Math.round(cw * 1.8)
      gw = Math.round(cw * dpr)
      gh = Math.round(ch * dpr)
      W = Math.ceil(rect.width / cw)
      H = Math.ceil(rect.height / ch)
      canvas.width = mask.width = W * gw
      canvas.height = mask.height = H * gh
      low.width = W
      low.height = H
      img = lctx.createImageData(W, H)
      ovr = new Uint8Array(W * H)
      // glyph atlas (white glyphs)
      atlas.width = GLYPHS.length * gw
      atlas.height = gh
      const a = atlas.getContext('2d')!
      a.clearRect(0, 0, atlas.width, atlas.height)
      a.fillStyle = '#fff'
      a.font = `${Math.round(gh * 0.9)}px "Space Mono", ui-monospace, Menlo, Consolas, monospace`
      a.textAlign = 'center'
      a.textBaseline = 'middle'
      for (let i = 1; i < GLYPHS.length; i++) a.fillText(GLYPHS[i], i * gw + gw / 2, gh / 2 + gh * 0.04)
    }

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame)
      // ease the dim toward its scroll target every frame (independent of the render cap)
      if (!cssDriven && Math.abs(target - cur) > 0.0005) {
        cur += (target - cur) * 0.12
        const k = cur * cur * (3 - 2 * cur)
        dim.style.opacity = (0.12 + 0.6 * k).toFixed(4)
        cap.style.opacity = (1 - k).toFixed(4)
      }
      if (!visible || document.documentElement.dataset.busy) return // paused while something else animates (e.g. the photo cards)
      const scrolling = now - lastScroll < 160
      const farDown = window.scrollY > window.innerHeight * 1.2 // dimmed backdrop: fewer redraws
      const minDt = reduced ? 1000 : scrolling || farDown ? 66 : 40
      if (now - last < minDt) return
      const dt = Math.min(0.2, (now - last) / 1000)
      last = now

      const t = (now - start) / 1000
      const d = new Date()
      const D = dbg.current
      if (D.playing && D.hour !== null) {
        D.hour = (D.hour + 0.4 * dt) % 24 // 24h in about 60s
        if (now - lastUi > 120) { lastUi = now; setUi(u => ({ ...u, hour: D.hour! })) }
      }
      const h = D.hour !== null
        ? D.hour
        : hourOverride !== null && !isNaN(+hourOverride)
          ? ((+hourOverride % 24) + 24) % 24
          : d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600
      const ov = D.weather ?? weatherOverride
      const tgt = ov ? weatherAt(Date.now(), ov) : real ?? weatherAt(Date.now(), null)
      const k = Math.min(1, dt * 0.5)
      wx.cloud += (tgt.cloud - wx.cloud) * k
      wx.rain += (tgt.rain - wx.rain) * k
      wx.snow += (tgt.snow - wx.snow) * k
      const ar = (W * gw) / (H * gh)
      updateEnv(env, h, t, ar, wx)

      const data = img.data
      ovr.fill(0)
      let p = 0
      for (let y = 0; y < H; y++) {
        const Y = (y + 0.5) / H
        for (let x = 0; x < W; x++) {
          const X = (x + 0.5) / W
          scene(env, X, Y, o, W)
          // scrim on the left so the headline stays readable, soft top fade for the nav
          const scrim = (1 - 0.3 * smooth(0.65, 0.05, X) - 0.2 * smooth(0.12, 0, Y)) * 1.35
          data[p++] = o[0] * scrim
          data[p++] = o[1] * scrim
          data[p++] = o[2] * scrim
          data[p++] = 255
        }
      }

      const put = (cx: number, cy: number, r: number, g: number, b: number, a = 1) => {
        if (cx < 0 || cy < 0 || cx >= W || cy >= H) return
        const i = (cy * W + cx) * 4
        data[i] = mix(data[i], r, a); data[i + 1] = mix(data[i + 1], g, a); data[i + 2] = mix(data[i + 2], b, a)
      }

      // ---- boats: sail slowly across the open water, turn around, fade out with distance ----
      {
        const range = Math.max(0.3, env.hc - 0.36 * env.f / env.ar - 0.04) - 0.05
        const boats = [
          { P: 330, ph: 0.35, lane: 0.075, sc: 2 },
          { P: 520, ph: 0.8, lane: 0.032, sc: 1 },
        ]
        boats.forEach((bt, bi) => {
          const cyc = t / bt.P + bt.ph
          const c = Math.floor(cyc), u = cyc - c
          const dir = c % 2 === 0 ? 1 : -1
          const x = 0.05 + range * (dir > 0 ? u : 1 - u)
          const alpha = smooth(0, 0.1, u) * smooth(1, 0.9, u)
          if (alpha < 0.03) return
          const bob = Math.sin(t * 0.8 + bi * 2) * 0.5
          const bx = Math.round(x * W)
          const by = Math.round((HZ + bt.lane) * H + bob)
          const S = bt.sc
          const Sx = Math.round(S * 1.8)
          const L = clamp(0.62 + 0.38 * env.day + 0.3 * env.tw) // never fully dark: moonlight and the lantern keep it readable
          const warm = env.tw * 0.5
          const hull: V3 = [(88 + 60 * warm) * L + 14, (56 + 20 * warm) * L + 10, 40 * L + 12]
          const sail: V3 = [(245 * L + 20) + 10 * warm - 18 * env.night, (236 - 34 * warm) * L + 20 - 6 * env.night, (220 - 70 * warm) * L + 30 + 26 * env.night] // cool moonlit white at night
          const pb = (lx: number, ly: number, col: V3, a2 = 1, ch = '') => {
            for (let i = 0; i < Sx; i++) for (let j = 0; j < S; j++) {
              put(bx + lx * Sx + i, by + ly * S + j, col[0], col[1], col[2], a2 * alpha)
              if (ch && alpha > 0.3) glyphAt(bx + lx * Sx + i, by + ly * S + j, ch)
            }
          }
          for (let i = -2; i <= 2; i++) pb(i, 0, hull, 1, '#')
          for (let r = 1; r <= 3; r++) pb(0, -r, [150 * L + 20, 150 * L + 20, 160 * L + 20], 1, '|')
          // main sail trails behind the mast, jib leads in front
          for (let r = 1; r <= 3; r++) for (let i = 1; i <= 4 - r; i++) pb(-dir * i, -r, sail, 1, '@')
          for (let r = 1; r <= 2; r++) for (let i = 1; i <= 3 - r; i++) pb(dir * i, -r, [sail[0] * 0.88, sail[1] * 0.88, sail[2] * 0.92], 1, '8')
          // reflection and a gentle wake behind the stern
          for (let i = -2; i <= 2; i++) pb(i, 1, hull, 0.28, '~')
          for (let k = 3; k <= 7; k++) {
            const wa = 0.28 - k * 0.035
            put(bx - dir * k * Sx, by + S + 1, 230, 240, 255, wa * alpha * (0.6 + 0.4 * Math.sin(t * 2 + k)))
          }
          // lantern at the masthead after dark, with a shimmering reflection
          const lamp = clamp(env.night * 1.3 - 0.1)
          if (lamp > 0.05) {
            pb(0, -4, [255, 214, 130], lamp, '*')
            // soft halo around the lantern, and a warm wash on the nearest sail
            put(bx - 1, by - 4 * S, 255, 190, 110, lamp * 0.4 * alpha)
            put(bx + Sx + 1, by - 4 * S, 255, 190, 110, lamp * 0.4 * alpha)
            put(bx + Math.floor(Sx / 2), by - 4 * S - 1, 255, 190, 110, lamp * 0.4 * alpha)
            put(bx + Math.floor(Sx / 2), by - 3 * S, 255, 190, 110, lamp * 0.35 * alpha)
            for (let k = 2; k <= 5; k++) {
              const fl = 0.5 + 0.5 * Math.sin(t * 3 + k * 1.7 + bi)
              put(bx + Math.round(Math.sin(t + k) * 0.6 * Sx), by + k * S, 255, 200, 120, lamp * 0.45 * fl / k * alpha)
            }
          }
        })
      }

      // ---- birds: loose V-flocks that flap and glide, more active around dawn and dusk ----
      {
        const act = clamp(0.35 * env.day + 0.85 * env.tw) * clamp(1 - 1.4 * env.wet) * (1 - env.night * 0.9)
        // groups: [threshold, speed (screen/s), altitude, size, count, direction]
        const flocks = [
          { th: 0.12, v: 0.011, y0: 0.2, sz: 1, n: 5, dir: 1, ph: 0.15 },
          { th: 0.3, v: 0.008, y0: 0.31, sz: 1, n: 3, dir: -1, ph: 0.6 },
          { th: 0.5, v: 0.014, y0: 0.13, sz: 2, n: 1, dir: 1, ph: 0.85 },
          { th: 0.7, v: 0.009, y0: 0.26, sz: 2, n: 2, dir: -1, ph: 0.4 },
        ]
        flocks.forEach((fl, fi) => {
          const vis = smooth(fl.th, fl.th + 0.2, act)
          if (vis < 0.03) return
          const p = fract(fl.ph + t * fl.v)
          const gx = fl.dir > 0 ? -0.08 + 1.16 * p : 1.08 - 1.16 * p
          const gy = fl.y0 + 0.018 * Math.sin(t * 0.25 + fi * 2) + 0.03 * (p - 0.5)
          const edge = smooth(0, 0.06, p) * smooth(1, 0.94, p)
          const col: V3 = [mix(46, 20, env.tw), mix(54, 12, env.tw), mix(74, 28, env.tw)]
          for (let k = 0; k < fl.n; k++) {
            const side = k % 2 === 0 ? -1 : 1
            const rank = Math.ceil(k / 2)
            const bx = Math.round(gx * W - fl.dir * rank * 4 * fl.sz + Math.sin(t * 0.7 + k * 3) * 0.6)
            const by = Math.round(gy * H + side * rank * 1.6 + Math.sin(t * 0.9 + k * 2 + fi) * 0.7)
            // flap in bursts, then glide with wings level
            const burst = fract(t * 0.14 + fi * 0.31 + k * 0.03) < 0.62
            const wv = burst ? Math.sin(t * (7 + fi * 0.6) + k * 0.9) : 0.15
            const wy = wv > 0.35 ? -1 : wv < -0.35 ? 1 : 0
            const a2 = 0.9 * vis * edge
            put(bx, by, col[0], col[1], col[2], a2)
            put(bx - 1, by + (fl.sz === 1 ? wy : 0), col[0], col[1], col[2], a2)
            put(bx + 1, by + (fl.sz === 1 ? wy : 0), col[0], col[1], col[2], a2)
            if (fl.sz === 2) {
              put(bx - 2, by + wy, col[0], col[1], col[2], a2)
              put(bx + 2, by + wy, col[0], col[1], col[2], a2)
            }
          }
        })
      }

      // fireflies at night / dusk
      if (env.night > 0.4 && env.wet < 0.5) {
        for (let i = 0; i < 18; i++) {
          const fx = 0.6 + 0.4 * fract(i * 0.381) + 0.015 * Math.sin(t * 0.4 + i * 3)
          const fy = 0.5 + 0.22 * fract(i * 0.737) + 0.02 * Math.sin(t * 0.33 + i * 1.7)
          const bl = Math.max(0, Math.sin(t * 0.9 + i * 5.1))
          put(Math.round(fx * W), Math.round(fy * H), 255, 232, 130, bl * env.night * 0.95)
        }
      }

      lctx.putImageData(img, 0, 0)

      // glyph mask
      mctx.globalCompositeOperation = 'source-over'
      mctx.clearRect(0, 0, mask.width, mask.height)
      const L = RAMP.length - 1
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const i = (y * W + x) * 4
          const lum = (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) / 255
          const idx = Math.max(0, Math.min(L, Math.floor(Math.pow(lum, 0.95) * (L + 1) + (hash2(x, y) - 0.5) * 5)))
          const forced = ovr[y * W + x]
          const gi = forced ? forced - 1 : idx
          if (gi > 0) mctx.drawImage(atlas, gi * gw, 0, gw, gh, x * gw, y * gh, gw, gh)
        }
      }
      // colour the glyphs
      mctx.globalCompositeOperation = 'source-in'
      mctx.imageSmoothingEnabled = false
      mctx.drawImage(low, 0, 0, W, H, 0, 0, W * gw, H * gh)

      // compose: dim soft backdrop + coloured glyphs
      ctx.imageSmoothingEnabled = true
      ctx.globalCompositeOperation = 'source-over'
      ctx.drawImage(low, 0, 0, W, H, 0, 0, canvas.width, canvas.height)
      ctx.fillStyle = 'rgba(4, 7, 14, 0.6)'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(mask, 0, 0)

      if (Math.floor(t) % 5 === 0) {
        const hh = Math.floor(h), mm = Math.floor((h - hh) * 60)
        const txt = `${phaseName(h)} · ${weatherName(wx.cloud, wx.rain, wx.snow)} · ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`
        setCaption(c => (c === txt ? c : txt))
      }
    }

    // Modern browsers dim via a CSS scroll-driven animation (compositor thread, always smooth).
    // Others fall back to easing in JS.
    const cssDriven = typeof CSS !== 'undefined' && CSS.supports('animation-timeline: scroll()')
    let target = 0, cur = 0, lastScroll = 0
    const onScroll = () => {
      lastScroll = performance.now()
      target = clamp(window.scrollY / (window.innerHeight * 0.9))
    }
    onScroll()
    cur = target
    window.addEventListener('scroll', onScroll, { passive: true })

    // Real weather for the visitor's approximate location (server resolves IP -> city -> Open-Meteo).
    // Falls back to the simulated weather if the backend is unreachable.
    const apiBase = ((import.meta.env.VITE_API_BASE_URL as string | undefined) || '').replace(/\/$/, '')
    const ctrl = new AbortController()
    const killer = setTimeout(() => ctrl.abort(), 5000)
    fetch(`${apiBase}/api/weather`, { signal: ctrl.signal })
      .then(r => (r.status === 200 ? r.json() : null))
      .then(j => {
        if (j && typeof j.cloud === 'number') real = { cloud: j.cloud, rain: j.rain || 0, snow: j.snow || 0 }
      })
      .catch(() => {})
      .finally(() => clearTimeout(killer))

    setup()
    raf = requestAnimationFrame(frame)
    // mobile URL-bar show/hide changes only the height slightly: ignore that, debounce real resizes
    let lastRW = wrap.clientWidth, lastRH = wrap.clientHeight, resizeTimer = 0
    const ro = new ResizeObserver(() => {
      const w = wrap.clientWidth, h = wrap.clientHeight
      if (w === lastRW && Math.abs(h - lastRH) / Math.max(1, lastRH) < 0.2) return
      clearTimeout(resizeTimer)
      resizeTimer = window.setTimeout(() => { lastRW = w; lastRH = h; setup() }, 150)
    })
    ro.observe(wrap)
    const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting })
    io.observe(wrap)
    return () => { ctrl.abort(); clearTimeout(resizeTimer); cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); window.removeEventListener('scroll', onScroll) }
  }, [])

  const hh = Math.floor(ui.hour), mm = Math.floor((ui.hour - hh) * 60)
  return (
    <>
      <div className="ascii-scene" ref={wrapRef} aria-hidden="true">
        <canvas ref={canvasRef} />
        <div className="ascii-dim" ref={dimRef} />
        <div className="ascii-caption" ref={capRef}>{caption}</div>
      </div>
      {import.meta.env.DEV && (
        <div className="ascii-debug">
          <div className="ascii-debug-row">
            <button onClick={() => update({ live: !ui.live, playing: false })}>{ui.live ? 'live clock' : 'go live'}</button>
            <button disabled={ui.live} onClick={() => update({ playing: !ui.playing })}>{ui.playing ? 'pause' : '▶ time-lapse'}</button>
            <select value={ui.weather} onChange={e => update({ weather: e.target.value })}>
              <option value="auto">weather: auto</option>
              <option value="clear">clear</option>
              <option value="cloudy">cloudy</option>
              <option value="rain">rain</option>
              <option value="snow">snow</option>
            </select>
          </div>
          <div className="ascii-debug-row">
            <input
              type="range" min={0} max={24} step={0.05}
              value={ui.hour}
              onChange={e => update({ hour: +e.target.value, live: false, playing: false })}
            />
            <span>{ui.live ? 'live' : `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`}</span>
          </div>
        </div>
      )}
    </>
  )
}
