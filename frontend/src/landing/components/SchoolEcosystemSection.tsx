import { CheckMark } from '../LandingIcons';

const SCHOOL_WORKFLOW_NODES = [
  {
    role: 'School Admin',
    title: 'Organises & Verifies',
    points: [
      'Approves teacher & student accounts',
      'Assigns classes, sections & subjects',
      'Creates clubs & assigns coordinators',
      'Monitors school-wide learning & reports',
    ],
  },
  {
    role: 'Teacher',
    title: 'Guides & Evaluates',
    points: [
      'Shares notes, assignments & quizzes',
      'Publishes classroom announcements',
      'Evaluates work & releases feedback',
      'Coordinates clubs & verifies achievements',
    ],
  },
  {
    role: 'Student',
    title: 'Learns & Participates',
    points: [
      'Consumes materials & submits work',
      'Joins clubs, events & competitions',
      'Tracks progress & released feedback',
      'Builds a verified Talent Passport',
    ],
  },
];

const SHARED_RECORDS = [
  'Class & Subject Assignments',
  'Learning Activities & Submissions',
  'Quizzes & Attempts',
  'School Announcements',
  'Clubs & Attendance',
  'Events & Competitions',
  'Verified Achievements',
  'Audit Logs & Notifications',
];

export function SchoolEcosystemSection() {
  return (
    <section id="schools" className="skl-section skl-surface-blue">
      <div className="skl-container">
        <div className="skl-section-head skl-section-head-center skl-reveal">
          <div className="skl-eyebrow">
            <span className="skl-dot" />
            <span>For Schools</span>
          </div>
          <h2 className="skl-h2">
            A More Connected <span className="skl-accent">School Community.</span>
          </h2>
          <p className="skl-lead">
            School administrators assign responsibilities, teachers guide daily learning and
            mentoring, and students participate — all working on the same shared, permission-scoped
            records.
          </p>
        </div>

        <div className="skl-flow-row skl-reveal">
          {SCHOOL_WORKFLOW_NODES.map((node) => (
            <article key={node.role} className="skl-flow-node">
              <span className="skl-flow-node-badge">{node.role}</span>
              <h3 className="skl-h3">{node.title}</h3>
              <ul className="skl-compare-list" style={{ marginTop: 4 }}>
                {node.points.map((pt) => (
                  <li key={pt} style={{ fontSize: '0.89rem', color: '#D6E4E6' }}>
                    <span style={{ color: '#DA7B93', marginTop: 2, flexShrink: 0 }}>
                      <CheckMark size={15} />
                    </span>
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>

        <div className="skl-flow-shared skl-reveal skl-reveal-delay-1">
          <span
            style={{
              fontSize: '0.74rem',
              fontWeight: 800,
              textTransform: 'uppercase',
              letterSpacing: '0.09em',
              color: '#E695A9',
              marginRight: 6,
            }}
          >
            Shared Core Records:
          </span>
          {SHARED_RECORDS.map((item) => (
            <span key={item} className="skl-flow-pill">
              {item}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
