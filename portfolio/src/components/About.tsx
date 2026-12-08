import { useReveal } from '../utils/useReveal'

export default function About() {
  const sectionRef = useReveal<HTMLDivElement>()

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

        <div className="photo-stack reveal reveal-delay-2">
          <div className="photo-card photo-current">
            <img 
              src="/photo.jpeg" 
              alt="Ashwin Menon, software engineer from Kochi, India" loading="lazy" decoding="async" 
              style={{ 
                width: '100%', 
                height: '100%', 
                objectFit: 'cover',
                objectPosition: 'center'
              }} 
            />
          </div>
        </div>
      </div>
    </section>
  )
}