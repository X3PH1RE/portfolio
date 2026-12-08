import { useReveal } from '../utils/useReveal'

const experiences = [
  {
    role: 'Founding Software Engineering Consultant',
    company: 'Zensus Inc.',
    period: 'May 2026 – Present',
    points: [
      'Own the full product codebase for a startup runway tracking and financial forecasting platform, shipping features end to end.',
      'Built parts of the financial modeling layer, including an Excel-style interface for P&L and balance sheet projections.',
      'Migrated the entire infrastructure from AWS to Cloudflare and GCP.',
      'Drove go-to-market and positioning for startup customers in the US and UK, identifying prospects through behavioral signals.',
      'Work directly with the founder on product decisions and technical direction.',
    ],
  },
  {
    role: 'Software Engineer',
    company: 'Petaera Technologies',
    period: 'Aug 2026 – Present',
    points: [
      'Led the migration from Supabase to GCP, including Cloud Run services with custom subdomain routing through Cloudflare.',
      'Cut Cloud SQL costs by right-sizing instances and disabling high availability before launch.',
      'Fixed billing issues in the Razorpay integration.',
      'Hardened the CI/CD pipeline for security and cleared the ESLint backlog.',
      'Wrote backend integration docs (Swagger and a short conventions guide) so the team could build against the APIs faster.',
    ],
  },
  {
    role: 'Co-Founder',
    company: 'UrbanVerve',
    period: 'Sep 2023 – Mar 2026',
    points: [
      'Built computer vision tools to ease traffic congestion in Kochi.',
      'Developed pipelines with OpenCV and CNNs to analyze live CCTV feeds.',
      'Piloted the system with the local police on real roads.',
    ],
  },
  {
    role: 'Software Engineering Intern',
    company: 'Techo Project Japan Co.',
    period: 'Jan 2026 – Feb 2026',
    points: [
      'Built a full-stack inventory management system for Matsue City Hospital.',
      'Handled the system architecture, database design and frontend implementation.',
      'The system lets staff track medical supplies in real time.',
    ],
  },
  {
    role: 'Project Trainee',
    company: 'Bhabha Atomic Research Centre',
    period: 'May 2025 – Jul 2025',
    points: [
      'Developed an automated algorithm for detecting and aligning drum caps in heavy water storage.',
      'Tested the approach in simulation using CoppeliaSim.',
      'Processed line-scanner depth data to achieve precise alignment in simulation.',
    ],
  },
  {
    role: 'Software Developer Intern',
    company: 'KIREAP',
    period: 'Aug 2024 – Feb 2025',
    points: [
      'Built an autonomous drone landing system that relies entirely on computer vision.',
      'Optimized AprilTag detection for reliable landings.',
      'Wrote and tested the control logic using ROS 2 and ArduPilot.',
    ],
  },
]

export default function Experience() {
  const sectionRef = useReveal<HTMLDivElement>()

  return (
    <section id="experience" className="section" ref={sectionRef}>
      <div className="section-label reveal">02. EXPERIENCE</div>
      <h2 className="section-title reveal reveal-delay-1">
        My <span className="serif-italic">paper trail.</span>
      </h2>

      <div className="timeline">
        {experiences.map((exp, i) => (
          <div key={i} className={`timeline-item reveal reveal-delay-${Math.min(i + 1, 3)}`}>
            <div className="timeline-dot" />
            <div className="timeline-card window-card">
              <div className="window-header">
                <span className="window-dot"></span>
                <span className="window-dot"></span>
                <span className="window-dot"></span>
              </div>
              <div className="window-body">
                <div className="timeline-header">
                  <div>
                    <div className="timeline-role">{exp.role}</div>
                    <div className="timeline-company">@ {exp.company}</div>
                  </div>
                  <div className="timeline-period">{exp.period}</div>
                </div>
                <ul className="timeline-points">
                  {exp.points.map((pt, j) => (
                    <li key={j}>{pt}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="dashed-line reveal"></div>
    </section>
  )
}
