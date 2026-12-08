import { useEffect, useRef } from 'react'

/**
 * Fades in every `.reveal` element inside the returned ref as it scrolls into view.
 * Each element is observed on its own (so tall sections don't wait for a big share of
 * themselves to be visible), with only a tiny stagger between items that appear together.
 */
export function useReveal<T extends HTMLElement>() {
  const ref = useRef<T>(null)

  useEffect(() => {
    const root = ref.current
    if (!root) return

    const io = new IntersectionObserver(
      (entries) => {
        let n = 0
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return
          const el = entry.target as HTMLElement
          el.style.transitionDelay = `${Math.min(n, 4) * 60}ms`
          el.classList.add('visible')
          // the stagger is only for the entrance; don't let it delay later hover transitions
          setTimeout(() => { el.style.transitionDelay = '' }, 900)
          io.unobserve(el)
          n++
        })
      },
      { threshold: 0.05, rootMargin: '0px 0px -6% 0px' }
    )

    root.querySelectorAll('.reveal').forEach((el) => io.observe(el))
    return () => io.disconnect()
  }, [])

  return ref
}
