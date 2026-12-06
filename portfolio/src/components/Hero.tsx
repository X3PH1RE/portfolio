import { useEffect, useState } from 'react'

const ROLES = [
  'build software.',
  'train robots.',
  'design systems.',
  'write code.',
  'break things.',
  'fix them later.',
]

export default function Hero() {
  const [typedText, setTypedText] = useState('')
  const [roleIdx, setRoleIdx] = useState(0)
  const [isDeleting, setIsDeleting] = useState(false)
  const [charIdx, setCharIdx] = useState(0)

  useEffect(() => {
    const current = ROLES[roleIdx]
    const speed = isDeleting ? 10 : 22
    const pauseDelay = 600

    if (!isDeleting && charIdx === current.length) {
      const t = setTimeout(() => setIsDeleting(true), pauseDelay)
      return () => clearTimeout(t)
    }
    if (isDeleting && charIdx === 0) {
      setIsDeleting(false)
      setRoleIdx(r => (r + 1) % ROLES.length)
      return
    }

    const t = setTimeout(() => {
      const next = isDeleting ? Math.max(0, charIdx - 2) : Math.min(current.length, charIdx + 2)
      setCharIdx(next)
      setTypedText(current.substring(0, next))
    }, speed)

    return () => clearTimeout(t)
  }, [charIdx, isDeleting, roleIdx])

  return (
    <section id="home" className="section hero">
      <div className="hero-content">
        <h1 className="hero-title reveal visible reveal-delay-1">
          <span className="serif-italic">ashwin's</span> corner<br />
          of the internet.
        </h1>

        <p className="sr-only">Ashwin Menon is a software engineer from Kochi, India, building AI, computer vision, robotics and full-stack products.</p>

        <p className="hero-desc reveal visible reveal-delay-2">
          ashwin likes to <span>{typedText}</span>
        </p>

      </div>
    </section>
  )
}
