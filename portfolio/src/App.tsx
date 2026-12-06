import { useEffect, useState } from 'react'
import Cursor from './components/Cursor'
import Nav from './components/Nav'
import Hero from './components/Hero'
import AsciiScene from './components/AsciiScene'
import About from './components/About'
import Experience from './components/Experience'
import Projects from './components/Projects'
import Skills from './components/Skills'
import Leadership from './components/Leadership'
import Contact from './components/Contact'
import Footer from './components/Footer'
import Pokemon from './components/Pokemon'
import DataDashboard from './components/DataDashboard'
import { initAnalytics } from './utils/analytics'
import { Analytics } from "@vercel/analytics/react"
import './index.css'

const KONAMI_CODE = [
  'ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown',
  'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight',
  'KeyB', 'KeyA'
]

export default function App() {
  const [konamiIndex, setKonamiIndex] = useState(0)
  const [showEasterEgg, setShowEasterEgg] = useState(false)
  const isDataRoute = window.location.pathname.startsWith('/data')

  useEffect(() => {
    if (!isDataRoute) {
      initAnalytics()
    }
  }, [isDataRoute])

  useEffect(() => {
    if (isDataRoute) return

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === KONAMI_CODE[konamiIndex]) {
        if (konamiIndex === KONAMI_CODE.length - 1) {
          setShowEasterEgg(true)
          setKonamiIndex(0)
        } else {
          setKonamiIndex(konamiIndex + 1)
        }
      } else {
        setKonamiIndex(0)
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [konamiIndex, isDataRoute])

  if (isDataRoute) {
    return <DataDashboard />
  }

  return (
    <>
      <AsciiScene />
      <Cursor />
      <Nav />
      

      <main>
        <Hero />
        <About />
        <Experience />
        <Projects />
        <Skills />
        <Leadership />
        <Contact />
      </main>
      <Footer />
      <Pokemon />
      <Analytics />

      {showEasterEgg && (
        <div className="konami-overlay" onClick={() => setShowEasterEgg(false)}>
          <div className="konami-content" onClick={e => e.stopPropagation()}>
            <h2>Cheat Code Activated!</h2>
            <p>
              You just unlocked infinite coffee and zero merge conflicts for the rest of the week. ☕✨
            </p>
            <button className="btn btn-primary" onClick={() => setShowEasterEgg(false)}>
              Back to reality
            </button>
          </div>
          {Array.from({ length: 20 }).map((_, i) => (
            <div 
              key={i} 
              className="confetti-piece"
              style={{
                left: `${Math.random() * 100}vw`,
                animationDelay: `${Math.random() * 2}s`,
                background: ['var(--accent)', 'var(--accent-yellow)', 'var(--accent-blue)', 'var(--accent-green)'][Math.floor(Math.random() * 4)],
                borderRadius: Math.random() > 0.5 ? '50%' : '0'
              }}
            />
          ))}
        </div>
      )}
    </>
  )
}

