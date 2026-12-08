import { useReveal } from '../utils/useReveal'

const skillGroups = [
  {
    title: 'AI & LLMs',
    skills: ['Claude API', 'Gemini API', 'LLM Integration', 'RAG', 'LangChain', 'Text-to-Speech', 'Cursor', 'Claude Code'],
  },
  {
    title: 'Languages',
    skills: ['Python', 'C++', 'C', 'TypeScript', 'SQL'],
  },
  {
    title: 'Web',
    skills: ['React', 'Next.js', 'Vite', 'Django', 'FastAPI', 'NestJS', 'PostgreSQL', 'MongoDB', 'Supabase', 'Google OAuth', 'Razorpay', 'Swagger / OpenAPI'],
  },
  {
    title: 'Infrastructure',
    skills: ['GCP', 'Cloud Run', 'Cloud SQL', 'AWS', 'Cloudflare', 'Docker', 'GitHub Actions', 'Git', 'Linux', 'Sentry', 'PostHog', 'Microsoft Clarity'],
  },
  {
    title: 'Computer Vision & ML',
    skills: ['OpenCV', 'CNNs', 'NumPy', 'Machine Learning'],
  },
  {
    title: 'Robotics',
    skills: ['ROS 2', 'ArduPilot', 'CoppeliaSim'],
  },
]

export default function Skills() {
  const sectionRef = useReveal<HTMLDivElement>()

  return (
    <section id="skills" className="section" ref={sectionRef}>
      <div className="section-label reveal">04. SKILLS</div>
      <h2 className="section-title reveal reveal-delay-1">
        Tools of the <span className="serif-italic">trade.</span>
      </h2>

      <div className="skills-grid">
        {skillGroups.map((group, i) => (
          <div key={group.title} className={`skill-group window-card reveal reveal-delay-${i + 1}`}>
            <div className="skill-group-title">{group.title}</div>
            <div className="skill-list">
              {group.skills.map(skill => (
                <span key={skill} className="skill-item">{skill}</span>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="dashed-line reveal"></div>
    </section>
  )
}
