import { useEffect, useRef, useState } from 'react'
import { useReveal } from '../utils/useReveal'

const SLIDES = [
  { src: '/about-seated.jpg', alt: 'Ashwin seated with a microphone at a panel event', pos: '72% center' },
  { src: '/about-graduation.jpg', alt: 'Ashwin at the CUSAT graduation day ceremony', pos: 'center 35%' },
  { src: '/photo.jpeg', alt: 'Ashwin Menon, software engineer from Kochi, India', pos: 'center' },
  { src: '/about-award.jpg', alt: 'Ashwin receiving an award in Japan', pos: '48% center' },
  { src: '/about-talk.jpg', alt: 'Ashwin presenting a project on stage with a microphone', pos: '35% center' },
]

export default function About() {
  const sectionRef = useReveal<HTMLDivElement>()
  // `leaving` = the cards that were in front of the new top card, in stack order; they drop away together
  const [{ slide, leaving, returning, k, dir }, setPos] = useState<{ slide: number; leaving: number[]; returning: number[]; k: number; dir: 'down' | 'left' | 'right' }>({ slide: 0, leaving: [], returning: [], k: 1, dir: 'down' })
  const goTo = (n: number | ((i: number) => number), dir: 'down' | 'left' | 'right' = 'down') =>
    setPos(p => {
      const target = typeof n === 'function' ? n(p.slide) : n
      const k = (target - p.slide + SLIDES.length) % SLIDES.length
      if (k === 0) return p
      return { slide: target, k, dir, returning: [], leaving: Array.from({ length: k }, (_, j) => (p.slide + j) % SLIDES.length) }
    })
  const [paused, setPaused] = useState(false)
  const [spread, setSpread] = useState(false) // the deck starts squared up, then springs out once it scrolls into view
  const [intro, setIntro] = useState(false)
  const stackRef = useRef<HTMLDivElement>(null)
  const justDragged = useRef(false)
  const drag = useRef<{ x: number; y: number; active: boolean } | null>(null)

  // swipe (touch or mouse drag): the front card follows the finger; let go past a threshold and it flies off that way and goes behind
  const frontCard = () => stackRef.current?.querySelector<HTMLElement>('[data-rel="0"]') ?? null
  const onTouchStart = (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    drag.current = { x: e.clientX, y: e.clientY, active: false }
    setPaused(true)
  }
  const onTouchMove = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d) return
    const dx = e.clientX - d.x, dy = e.clientY - d.y
    if (!d.active) {
      if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) {
        d.active = true
        if (e.pointerType === 'mouse') e.currentTarget.setPointerCapture(e.pointerId) // keep tracking if the cursor leaves
      } else return
    }
    const f = frontCard()
    if (!f) return
    f.style.transition = 'none'
    f.style.transform = `translateX(${dx}px) rotate(${-1.5 + dx / 18}deg)`
  }
  const onTouchEnd = (e: React.PointerEvent) => {
    const d = drag.current
    drag.current = null
    setPaused(false)
    if (!d?.active) return
    justDragged.current = true // swallow the click that follows a drag
    setTimeout(() => { justDragged.current = false }, 60)
    const dx = e.clientX - d.x
    const f = frontCard()
    if (f) {
      f.style.transition = ''
      f.style.transitionDelay = '0s'
      f.style.transform = ''
      setTimeout(() => { f.style.transitionDelay = '' }, 800)
    }
    if (e.type === 'pointerup' && Math.abs(dx) > 60) goTo(i => (i + 1) % SLIDES.length, dx < 0 ? 'left' : 'right')
  }

  useEffect(() => {
    const el = stackRef.current
    if (!el) return
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return
      io.disconnect()
      setSpread(true)
      setIntro(true)
    }, { threshold: 0.45 })
    io.observe(el)
    return () => io.disconnect()
  }, [])

  // freeze the heavy ASCII backdrop while the cards are moving so the swap gets the whole frame budget
  const swapping = leaving.length > 0 || intro
  useEffect(() => {
    if (!swapping) return
    document.documentElement.dataset.busy = '1'
    return () => { delete document.documentElement.dataset.busy }
  }, [swapping])

  useEffect(() => {
    if (!leaving.length) return
    // each card heads round to the back the moment it has finished dropping: no waiting at the bottom
    const ids = leaving.map((card, j) => setTimeout(
      () => setPos(p => p.leaving.includes(card)
        ? { ...p, leaving: p.leaving.filter(x => x !== card), returning: [...p.returning, card] }
        : p),
      430 + j * 130,
    ))
    return () => ids.forEach(clearTimeout)
    // keyed on `slide` only: removing cards from `leaving` one by one must not restart these timers
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slide])

  useEffect(() => {
    if (!intro) return
    const id = setTimeout(() => setIntro(false), 1700)
    return () => clearTimeout(id)
  }, [intro])

  useEffect(() => {
    if (!spread || intro || paused || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const id = setTimeout(() => goTo(i => (i + 1) % SLIDES.length), 3600)
    return () => clearTimeout(id)
  }, [slide, paused, spread, intro])

  return (
    <section id="about" className="section" ref={sectionRef}>
      <div className="about-grid">
        <div className="about-text">
          <h2 className="section-title reveal reveal-delay-1" style={{ marginBottom: '24px' }}>
            About <span className="serif-italic">me.</span>
          </h2>
          <p className="reveal reveal-delay-2">
            I'm an IT graduate from CUSAT in Kochi. Most of my work has happened outside the classroom: co-founding a startup, building software for a hospital in Japan, and working on robotics simulation at the Bhabha Atomic Research Centre.
          </p>
          <p className="reveal reveal-delay-3">
            I like the whole process of shipping software, from sketching the architecture to seeing the code run in production. I take ownership of what I build and make sure it solves the problem it was meant to solve.
          </p>
          <p className="reveal reveal-delay-3">
            Right now I'm working on financial forecasting software at Zensus and backend infrastructure at Petaera. Outside work I organize events and build side projects.
          </p>
        </div>

        <div
          ref={stackRef}
          className="photo-stack reveal reveal-delay-2"
          data-intro={intro ? '' : undefined}
          style={{
            '--k': k,
            '--dx': dir === 'left' ? '-135%' : dir === 'right' ? '135%' : '-4%',
            '--dy': dir === 'down' ? '118%' : '6%',
            '--rot': dir === 'left' ? '-14deg' : dir === 'right' ? '14deg' : '-6deg',
          } as React.CSSProperties}
          onPointerDown={onTouchStart}
          onPointerMove={onTouchMove}
          onPointerUp={onTouchEnd}
          onPointerCancel={onTouchEnd}
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
        >
          {SLIDES.map((p, i) => {
            const rel = (i - slide + SLIDES.length) % SLIDES.length // 0 = front of the stack
            const order = leaving.indexOf(i)
            return (
              <div
                key={p.src}
                className={`photo-card stack-card${order >= 0 ? ' dropped' : returning.includes(i) ? ' returning' : ''}`}
                data-rel={spread ? Math.min(rel, 4) : 'c'}
                style={{ '--i': order } as React.CSSProperties}
                aria-hidden={rel !== 0}
                onClick={rel > 0 ? () => { if (!justDragged.current) goTo(i) } : undefined}
                onKeyDown={rel > 0 ? e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); goTo(i) } } : undefined}
                role={rel > 0 ? 'button' : undefined}
                tabIndex={rel > 0 && rel < 4 ? 0 : undefined}
              >
                <img
                  src={p.src}
                  alt={p.alt}
                  decoding="async"
                  draggable={false}
                  style={{ objectPosition: p.pos }}
                />
              </div>
            )
          })}
          <div className="slide-dots" role="tablist" aria-label="Photo slideshow">
            {SLIDES.map((p, i) => (
              <button
                key={p.src}
                type="button"
                role="tab"
                aria-selected={i === slide}
                aria-label={`Show photo ${i + 1}`}
                className={i === slide ? 'active' : ''}
                onClick={() => goTo(i)}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}