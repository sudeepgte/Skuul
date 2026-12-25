import activitiesLabImg from '../../assets/landing/skl-activities-lab.jpg';
import {
  CalendarOutline,
  CompassOutline,
  TrophyOutline,
  UsersOutline,
} from '../LandingIcons';

const ACTIVITY_PILLARS = [
  {
    icon: <TrophyOutline />,
    title: 'Competitions',
    desc: 'Discover published individual and team competitions, track registration deadlines, receive teacher recommendations, and view organiser-published results.',
  },
  {
    icon: <CalendarOutline />,
    title: 'School & Inter-School Events',
    desc: 'Host and join school-only or inter-school events with clean registrations, venue schedules, and attendance records.',
  },
  {
    icon: <UsersOutline />,
    title: 'Clubs & Communities',
    desc: 'Teacher-coordinated clubs with structured memberships, scheduled workshops, member attendance, and shared club projects.',
  },
  {
    icon: <CompassOutline />,
    title: 'Challenges & Collaboration',
    desc: 'Team-based preparation, problem-solving formats, and collaborative activities that build confidence beyond routine exams.',
  },
];

export function ActivitiesSection() {
  return (
    <section className="skl-section skl-surface-blue">
      <div className="skl-container">
        <div className="skl-section-head skl-reveal">
          <div className="skl-eyebrow">
            <span className="skl-dot" />
            <span>Competitions, Clubs &amp; Events</span>
          </div>
          <h2 className="skl-h2">
            Discover. <span className="skl-accent">Participate.</span> Achieve.
          </h2>
          <p className="skl-lead">
            Give students clear pathways to explore interests, join school teams, and build real
            experiences alongside their academic coursework.
          </p>
        </div>

        <div className="skl-activities-grid">
          <div className="skl-activities-photo skl-reveal skl-reveal-delay-1">
            <img
              src={activitiesLabImg}
              alt="Students collaborating on a robotics prototype inside a modern innovation lab"
              loading="lazy"
            />
            <div className="skl-activities-overlay">
              <div
                style={{
                  fontSize: '0.72rem',
                  fontWeight: 800,
                  letterSpacing: '0.1em',
                  textTransform: 'uppercase',
                  color: '#DA7B93',
                }}
              >
                Active Campus Life
              </div>
              <div style={{ fontSize: '1.28rem', fontWeight: 800, marginTop: 4 }}>
                Where curiosity meets real teamwork
              </div>
            </div>
          </div>

          <div className="skl-activities-list skl-reveal skl-reveal-delay-2">
            {ACTIVITY_PILLARS.map((pillar) => (
              <div key={pillar.title} className="skl-activity-strip">
                <div
                  style={{
                    width: 42,
                    height: 42,
                    borderRadius: 12,
                    background: 'rgba(55, 110, 111, 0.28)',
                    border: '1px solid rgba(76, 143, 144, 0.45)',
                    color: '#B8E4E4',
                    display: 'grid',
                    placeItems: 'center',
                    flexShrink: 0,
                  }}
                >
                  {pillar.icon}
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.06rem', fontWeight: 700 }}>
                    {pillar.title}
                  </h3>
                  <p
                    style={{
                      margin: '5px 0 0',
                      fontSize: '0.88rem',
                      color: '#C2D3D6',
                      lineHeight: 1.55,
                    }}
                  >
                    {pillar.desc}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
