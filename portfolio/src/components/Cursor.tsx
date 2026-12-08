import { useEffect, useRef } from 'react'

const HOVER_SELECTOR = 'a, button, input, textarea, select, [role="button"]'

export default function Cursor() {
  const dotRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const dot = dotRef.current
    if (!dot) return

    let shown = false

    // Follow the pointer directly (no easing, no rAF loop) via a GPU transform, so the dot
    // never adds latency of its own and doesn't trigger layout.
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return
      dot.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0) translate(-50%, -50%)`
      if (!shown) {
        shown = true
        dot.style.opacity = '1'
      }
    }

    // Delegated hover handling also covers elements rendered after mount.
    const onOver = (e: MouseEvent) => {
      dot.classList.toggle('hovering', !!(e.target as Element | null)?.closest?.(HOVER_SELECTOR))
    }
    const onLeaveWindow = () => { dot.style.opacity = '0'; shown = false }

    window.addEventListener('pointermove', onMove, { passive: true })
    document.addEventListener('mouseover', onOver, { passive: true })
    document.documentElement.addEventListener('mouseleave', onLeaveWindow)

    return () => {
      window.removeEventListener('pointermove', onMove)
      document.removeEventListener('mouseover', onOver)
      document.documentElement.removeEventListener('mouseleave', onLeaveWindow)
    }
  }, [])

  return <div className="cursor-dot" ref={dotRef} />
}
