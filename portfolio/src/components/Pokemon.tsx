import { useEffect, useRef, useState } from 'react'

const POKEMONS = [
  { name: 'Pikachu', id: 25 },
  { name: 'Charmander', id: 4 },
  { name: 'Squirtle', id: 7 },
  { name: 'Bulbasaur', id: 1 },
  { name: 'Eevee', id: 133 },
]

const SIZE = 60 // pokemon box, px
const BALL = 30 // poke ball, px (a 15x15 pixel sprite at 2px per pixel)

type Phase = 'free' | 'busy' | 'caught'
type Mode = 'walk' | 'idle' | 'dodge'

const sleep = (ms: number) => new Promise<void>(res => setTimeout(res, ms))
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const clampN = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x))


// ---- the Poké Ball as pixel art, generated once ----
interface Px { x: number; y: number; c: string }
const INK = '#1c1c22'
function buildBall() {
  const top: Px[] = [], bot: Px[] = [], mid: Px[] = []
  const N = 15, C = 7
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const dx = x - C, dy = y - C, d = Math.hypot(dx, dy)
      if (d > 7.4) continue
      const db = d // distance from the centre, also used for the button
      if (db <= 1.6) { mid.push({ x, y, c: '#ffffff' }); continue }
      if (db <= 2.6) { mid.push({ x, y, c: INK }); continue }
      if (y === C) { mid.push({ x, y, c: INK }); continue }
      if (d > 6.3) { (y < C ? top : bot).push({ x, y, c: INK }); continue }
      const s = dx + dy
      if (y < C) top.push({ x, y, c: s < -6 ? '#ff8a7e' : s > 5 ? '#b3201f' : '#e5393a' })
      else bot.push({ x, y, c: s < -6 ? '#ffffff' : s > 5 ? '#bdbdc8' : '#efeff4' })
    }
  }
  return { top, bot, mid }
}
const BALL_PX = buildBall()

function PixelLayer({ cls, px }: { cls: string; px: Px[] }) {
  return (
    <svg className={cls} viewBox="0 0 15 15" shapeRendering="crispEdges" aria-hidden="true">
      {px.map(p => <rect key={`${p.x}-${p.y}`} x={p.x} y={p.y} width={1} height={1} fill={p.c} />)}
    </svg>
  )
}

// ---- the red light as pixel art: a 25x25 starburst with long cardinal rays and short diagonal ones ----
function buildRay(): Px[] {
  const out: Px[] = [], N = 25, C = 12
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const dx = x - C, dy = y - C, d = Math.hypot(dx, dy)
      const adx = Math.abs(dx), ady = Math.abs(dy)
      let c = ''
      if (d <= 2.4) c = '#ffffff'
      else if (d <= 4.3) c = '#ffc2c2'
      else if ((adx === 0 || ady === 0) && d <= 12) c = d > 9 ? '#ff9a9a' : '#ff3b3b'
      else if (Math.abs(adx - ady) === 0 && d <= 9) c = d > 6.5 ? '#ff9a9a' : '#ff3b3b'
      else if ((adx <= 1 || ady <= 1) && d <= 7 && d > 4.3) c = '#ff5a5a'
      else if (d <= 8 && ((x * 7 + y * 13) % 11 === 0)) c = '#ffd0d0' // a few loose sparks
      if (c) out.push({ x, y, c })
    }
  }
  return out
}
const RAY_PX = buildRay()

function PixelRay() {
  return (
    <svg viewBox="0 0 25 25" shapeRendering="crispEdges" aria-hidden="true">
      {RAY_PX.map(p => <rect key={`${p.x}-${p.y}`} x={p.x} y={p.y} width={1} height={1} fill={p.c} />)}
    </svg>
  )
}

export default function Pokemon() {
  const [pokemon] = useState(() => POKEMONS[Math.floor(Math.random() * POKEMONS.length)])
  const [atFooter, setAtFooter] = useState(false)
  const [phase, setPhase] = useState<Phase>('free')

  const containerRef = useRef<HTMLDivElement>(null)
  const imgRef = useRef<HTMLImageElement>(null)
  const jumpRef = useRef<HTMLDivElement>(null)
  const ballRef = useRef<HTMLButtonElement>(null)
  const bodyRef = useRef<HTMLSpanElement>(null)
  const rayRef = useRef<HTMLDivElement>(null)

  const phaseRef = useRef<Phase>('free')
  const alive = useRef(true)
  const pos = useRef(0)
  const dir = useRef(1)
  const mode = useRef<Mode>('walk')
  const nextT = useRef(0)
  const speed = useRef(0.4)
  const dodgeUntil = useRef(0)
  const dodgeDir = useRef(1)
  const dodgeCool = useRef(0)
  const wasInside = useRef(false)
  const lastTime = useRef(0)
  const mouse = useRef({ x: 0, y: 0, seen: false })
  const failures = useRef(0)
  const ballX = useRef(0)

  const go = (p: Phase) => { phaseRef.current = p; setPhase(p) }
  const groundY = () => window.innerHeight - BALL / 2 - 2

  const placeBall = (x: number, y: number, rot?: number) => {
    const b = ballRef.current
    if (!b) return
    b.style.transform = `translate(${x - BALL / 2}px, ${y - BALL / 2}px)`
    if (rot !== undefined && bodyRef.current) bodyRef.current.style.transform = `rotate(${rot}deg)`
  }

  const animate = (ms: number, fn: (t: number) => void) => new Promise<void>(res => {
    const t0 = performance.now()
    const step = (now: number) => {
      const t = clampN((now - t0) / ms, 0, 1)
      fn(t)
      if (t < 1 && alive.current) requestAnimationFrame(step)
      else res()
    }
    requestAnimationFrame(step)
  })

  // the red light of the real show: a starburst that blooms around (x, y)
  const flashRay = (x: number, y: number) => {
    const r = rayRef.current
    if (!r) return
    r.style.transform = `translate(${x}px, ${y}px)`
    r.classList.remove('go')
    void r.offsetWidth
    r.classList.add('go')
  }

  // gravity, bounces and a roll: resolves with where the ball finally comes to rest
  const dropBall = (x0: number, y0: number, spin: number) => new Promise<number>(res => {
    let x = x0, y = y0
    let vx = (Math.random() - 0.5) * 260, vy = -(60 + Math.random() * 180)
    let rot = spin
    const G = 2600
    const t0 = performance.now()
    let last = t0
    const step = (now: number) => {
      const dt = Math.min(0.032, (now - last) / 1000); last = now
      const gy = groundY()
      vy += G * dt; y += vy * dt; x += vx * dt
      rot += (vx * dt / (BALL / 2)) * 57.3
      if (x < BALL / 2) { x = BALL / 2; vx = Math.abs(vx) * 0.5 }
      if (x > window.innerWidth - BALL / 2) { x = window.innerWidth - BALL / 2; vx = -Math.abs(vx) * 0.5 }
      let onGround = false
      if (y >= gy) {
        y = gy
        if (Math.abs(vy) > 140) { vy = -vy * (0.4 + Math.random() * 0.12); vx *= 0.8 }
        else { vy = 0; onGround = true; vx *= Math.pow(0.015, dt) } // rolling friction
      }
      placeBall(x, y, rot)
      if ((onGround && Math.abs(vx) < 6) || now - t0 > 2600 || !alive.current) { placeBall(x, gy, 0); res(x) }
      else requestAnimationFrame(step)
    }
    requestAnimationFrame(step)
  })

  // one rock of the ball on the ground, pivoting around its contact point
  const rock = (x: number, gy: number, amp: number, ms: number, sign: number) =>
    animate(ms, t => {
      const r = sign * amp * Math.sin(t * Math.PI * 2) * (1 - 0.25 * t)
      placeBall(x + (r * Math.PI / 180) * (BALL / 2), gy, r)
    })

  const setPokemonVisible = (v: boolean) => {
    if (containerRef.current) containerRef.current.style.visibility = v ? 'visible' : 'hidden'
  }

  // release from the ball at x: red light, then the pokemon grows back to full size
  const emerge = async (x: number) => {
    const ball = ballRef.current, body = bodyRef.current, wrap = jumpRef.current, cont = containerRef.current
    if (!ball || !body || !wrap || !cont) return
    body.classList.remove('caught', 'sparkle')
    body.classList.add('open')
    flashRay(x, groundY() - 14)
    pos.current = clampN(x - SIZE / 2, 0, window.innerWidth - 80)
    cont.style.transform = `translate(${pos.current}px, 0px)`
    wrap.classList.add('absorbed', 'red')
    setPokemonVisible(true)
    await sleep(120)
    wrap.classList.remove('absorbed')
    await sleep(420)
    wrap.classList.remove('red')
    body.classList.remove('open')
    ball.style.display = 'none'
    mode.current = 'idle'
    nextT.current = performance.now() + 1600
  }

  const throwBall = async () => {
    if (phaseRef.current !== 'free') return
    go('busy')
    const ball = ballRef.current, body = bodyRef.current, wrap = jumpRef.current
    if (!ball || !body || !wrap) { go('free'); return }

    const px = pos.current + SIZE / 2
    const py = window.innerHeight - SIZE * 0.55
    ball.style.display = 'block'
    body.classList.remove('open', 'shake', 'caught', 'sparkle')

    // 1. the throw: launched from a random spot near the bottom, a varying arc, flight time and spin
    const fromSide = Math.random()
    const sx = fromSide < 0.25 ? -20 : fromSide > 0.75 ? window.innerWidth + 20 : window.innerWidth * (0.25 + Math.random() * 0.5)
    const sy = fromSide < 0.25 || fromSide > 0.75 ? window.innerHeight * (0.7 + Math.random() * 0.25) : window.innerHeight + 20
    const flight = 560 + Math.random() * 320
    const apex = 110 + Math.random() * 150
    const spin = (Math.random() < 0.5 ? -1 : 1) * (480 + Math.random() * 640)
    await animate(flight, t => placeBall(lerp(sx, px, t), lerp(sy, py - 8, t) - 4 * apex * t * (1 - t), t * spin))

    // 2. the ball pops open and the red light draws the pokemon in
    body.classList.add('open')
    flashRay(px, py)
    wrap.classList.add('red')
    await sleep(160)
    wrap.classList.add('absorbed')
    await sleep(560)
    setPokemonVisible(false)
    body.classList.remove('open')

    // 3. the ball drops with real gravity: it bounces a few times, then rolls to a stop
    const finalX = await dropBall(px, py - 8, spin)
    const gy = groundY()
    ballX.current = finalX

    // 4. the ball rocks on the ground, a different number of times and by a different amount each time
    const success = Math.random() < Math.min(0.95, 0.3 + failures.current * 0.2)
    const shakes = success ? 3 : 1 + Math.floor(Math.random() * 3)
    let sign = Math.random() < 0.5 ? -1 : 1
    for (let i = 0; i < shakes; i++) {
      await sleep(380 + Math.random() * 480)
      await rock(finalX, gy, 16 + Math.random() * 16, 540 + Math.random() * 200, sign)
      sign = Math.random() < 0.7 ? -sign : sign
    }
    await sleep(300 + Math.random() * 300)

    if (success) {
      failures.current = 0
      await animate(180, t => placeBall(finalX, gy - Math.sin(t * Math.PI) * 4, 0)) // the little "click"
      body.classList.add('sparkle', 'caught')
      go('caught')
    } else {
      // it strains once more, then bursts open and the pokemon comes back out
      failures.current += 1
      await rock(finalX, gy, 30 + Math.random() * 8, 460, sign)
      await animate(140, t => placeBall(finalX, gy - Math.sin(t * Math.PI) * 10, 0))
      await emerge(finalX)
      go('free')
    }
  }

  const openBall = async () => {
    if (phaseRef.current !== 'caught') return
    go('busy')
    await emerge(ballX.current)
    go('free')
  }

  useEffect(() => {
    alive.current = true
    pos.current = Math.random() * (window.innerWidth - 100)
    nextT.current = performance.now() + 1000
    return () => { alive.current = false }
  }, [])

  // tuck away while the visitor is at the footer pond
  useEffect(() => {
    const footer = document.querySelector('.footer')
    if (!footer) return
    const io = new IntersectionObserver(([e]) => setAtFooter(e.intersectionRatio > 0.12), { threshold: [0, 0.12, 0.3] })
    io.observe(footer)
    return () => io.disconnect()
  }, [])

  // a resting ball follows the bottom edge when the window changes size
  useEffect(() => {
    const onResize = () => {
      if (phaseRef.current === 'caught') {
        ballX.current = clampN(ballX.current, BALL, window.innerWidth - BALL)
        placeBall(ballX.current, groundY(), 0)
      }
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  useEffect(() => {
    // only devices with a real mouse get the "shy" behaviour; phones keep everything else
    const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      mouse.current.x = e.clientX; mouse.current.y = e.clientY; mouse.current.seen = true
    }
    if (fine) window.addEventListener('pointermove', onMove, { passive: true })

    let raf = 0
    const tick = (time: number) => {
      const cont = containerRef.current, img = imgRef.current
      if (cont && img && phaseRef.current === 'free') {
        // when the cursor comes close, it sometimes slips away (rolled once per approach, not every frame)
        if (fine && mouse.current.seen) {
          const cx = pos.current + SIZE / 2, cy = window.innerHeight - SIZE / 2
          const inside = Math.hypot(mouse.current.x - cx, mouse.current.y - cy) < 150
          if (inside && !wasInside.current && mode.current !== 'dodge' && time > dodgeCool.current && Math.random() < 0.5) {
            let d = mouse.current.x < cx ? 1 : -1
            if ((d === 1 && pos.current > window.innerWidth - 260) || (d === -1 && pos.current < 180)) d = -d
            mode.current = 'dodge'; dodgeDir.current = d; dir.current = d
            dodgeUntil.current = time + 1100
            dodgeCool.current = time + 3000 // after a dodge, give the visitor a fair chance
            const j = jumpRef.current
            if (j) { j.classList.remove('reacting'); void j.offsetWidth; j.classList.add('reacting') }
          }
          wasInside.current = inside
        }
        const frameDt = Math.min(0.05, (time - lastTime.current) / 1000 || 0.016)
        lastTime.current = time

        if (mode.current === 'dodge') {
          pos.current = clampN(pos.current + 150 * frameDt * dodgeDir.current, 0, window.innerWidth - 80)
          if (time > dodgeUntil.current) { mode.current = 'idle'; nextT.current = time + 1500 }
          cont.style.transform = `translate(${pos.current}px, 0px)`
        } else {
          if (time > nextT.current) {
            if (mode.current === 'walk') {
              mode.current = 'idle'
              nextT.current = time + 3000 + Math.random() * 4000
              if (Math.random() > 0.7) dir.current *= -1
            } else {
              mode.current = 'walk'
              nextT.current = time + 4000 + Math.random() * 5000
              speed.current = 0.2 + Math.random() * 0.4
              if (Math.random() > 0.6) dir.current *= -1
            }
          }
          if (mode.current === 'walk') {
            pos.current += speed.current * dir.current
            if (pos.current >= window.innerWidth - 80) { dir.current = -1; pos.current = window.innerWidth - 80 }
            else if (pos.current <= 0) { dir.current = 1; pos.current = 0 }
            cont.style.transform = `translate(${pos.current}px, ${Math.sin(time * 0.005) * 1.5}px)`
          } else {
            cont.style.transform = `translate(${pos.current}px, 0px)`
          }
        }
        // sprites face left by default
        img.style.transform = `scaleX(${dir.current === 1 ? -1 : 1})`
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => { cancelAnimationFrame(raf); window.removeEventListener('pointermove', onMove) }
  }, [])

  // Using PokeAPI's Generation V animated sprites
  const spriteUrl = `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/versions/generation-v/black-white/animated/${pokemon.id}.gif`
  const hide = atFooter ? ' footer-hidden' : ''

  return (
    <>
      <div
        ref={containerRef}
        onClick={throwBall}
        className={`pokemon-container${hide}`}
        role="button"
        aria-label={`Throw a Poké Ball at ${pokemon.name}`}
      >
        <div ref={jumpRef} className="pokemon-jump-wrapper">
          <img ref={imgRef} src={spriteUrl} alt={pokemon.name} className="pokemon-sprite" draggable={false} />
        </div>
      </div>

      <button
        ref={ballRef}
        type="button"
        onClick={openBall}
        className={`pokeball${phase === 'caught' ? ' clickable' : ''}${hide}`}
        aria-label={`Poké Ball with ${pokemon.name} inside. Press to let it out.`}
        tabIndex={phase === 'caught' ? 0 : -1}
      >
        <span ref={bodyRef} className="pb-body">
          <PixelLayer cls="pb-bot" px={BALL_PX.bot} />
          <PixelLayer cls="pb-top" px={BALL_PX.top} />
          <PixelLayer cls="pb-mid" px={BALL_PX.mid} />
          <i /><i /><i /><i /><i /><i />
        </span>
      </button>

      <div ref={rayRef} className="pokemon-ray" aria-hidden="true"><PixelRay /></div>
    </>
  )
}
