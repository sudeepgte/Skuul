export type LandingRegisterRole = 'USER' | 'TEACHER' | 'SCHOOL_ADMIN';

export const NAV_ITEMS = [
  { id: 'home', label: 'Home', href: '#home' },
  { id: 'about', label: 'About', href: '#about' },
  { id: 'ecosystem', label: 'Ecosystem', href: '#ecosystem' },
  { id: 'experiences', label: 'Experiences', href: '#experiences' },
  { id: 'schools', label: 'For Schools', href: '#schools' },
] as const;

export const OLD_VS_NEW = {
  traditional: [
    'Academics, clubs, and events scattered across disconnected tools and spreadsheets',
    'Student talents outside exams rarely documented or visible to mentors',
    'School announcements, learning materials, and competition updates lost in separate threads',
    'Achievements collected informally without structured school verification',
  ],
  skiilskuul: [
    'One shared digital campus connecting students, teachers, and school administrators',
    'Structured Talent Passport uniting skills, projects, participation, and verified achievements',
    'Class-targeted announcements, learning content, assignments, and quizzes in one hub',
    'Verifiable records backed by role-based approval and shared school workflows',
  ],
};

export interface EcosystemRoleData {
  id: 'student' | 'teacher' | 'school-admin' | 'super-admin';
  label: string;
  tagline: string;
  tone: 'burgundy' | 'blue' | 'teal' | 'deep';
  description: string;
  capabilities: string[];
  previewBar: string;
  previewStats: { label: string; value: string }[];
  registerRole?: LandingRegisterRole;
  ctaLabel?: string;
  accessNote?: string;
}

export const ECOSYSTEM_ROLES: EcosystemRoleData[] = [
  {
    id: 'student',
    label: 'Student',
    tagline: 'Learn, discover & grow',
    tone: 'burgundy',
    description:
      'A dedicated personal campus where students study, collaborate with peers, join clubs, compete, and turn everyday effort into a verified Talent Passport.',
    capabilities: [
      'Learning Hub with assignments & quizzes',
      'School-safe Social Feed & Messages',
      'Communities & club participation',
      'Competition Arena & team entries',
      'Structured Talent Passport portfolio',
      'Verified achievements & certificates',
      'Events discovery & registration',
      'Special interactive experiences',
    ],
    previewBar: 'Student Portal · Connected Campus',
    previewStats: [
      { label: 'Modules', value: '13 Spaces' },
      { label: 'Privacy', value: 'School-Safe' },
      { label: 'Portfolio', value: 'Talent Passport' },
    ],
    registerRole: 'USER',
    ctaLabel: 'Register as Student',
  },
  {
    id: 'teacher',
    label: 'Teacher',
    tagline: 'Guide, mentor & evaluate',
    tone: 'blue',
    description:
      'A focused academic and mentoring workspace scoped strictly to approved classes, assigned subjects, and coordinated clubs.',
    capabilities: [
      'My Classes & assigned student rosters',
      'Privacy-safe Student Profiles & notes',
      'Classroom announcements to assigned groups',
      'Learning content & study material uploads',
      'Assignments, submissions & mark release',
      'Quiz Manager with objective auto-scoring',
      'Club activities & attendance tracking',
      'Achievement review & competition support',
    ],
    previewBar: 'Teacher Workspace · Role-Scoped Access',
    previewStats: [
      { label: 'Modules', value: '13 Spaces' },
      { label: 'Workflow', value: 'Shared DB' },
      { label: 'Verification', value: 'School-Level' },
    ],
    registerRole: 'TEACHER',
    ctaLabel: 'Register as Teacher',
  },
  {
    id: 'school-admin',
    label: 'School Admin',
    tagline: 'Lead, approve & coordinate',
    tone: 'teal',
    description:
      'A unified operational hub to verify staff and students, assign classes and club coordinators, oversee events, and track school-wide reports.',
    capabilities: [
      'Teacher & student approval workflows',
      'Class, section & subject assignments',
      'Bulk onboarding & invitations',
      'Clubs & coordinator management',
      'School & inter-school event hosting',
      'Competition participation & teams',
      'Targeted announcements & consent records',
      'Live reports with CSV, XLSX & PDF export',
    ],
    previewBar: 'School Admin Console · Verified Institution',
    previewStats: [
      { label: 'Modules', value: '13 Spaces' },
      { label: 'Reports', value: '8 Live Exports' },
      { label: 'Governance', value: 'Audit Logged' },
    ],
    registerRole: 'SCHOOL_ADMIN',
    ctaLabel: 'Register Your School',
  },
  {
    id: 'super-admin',
    label: 'Super Admin',
    tagline: 'Govern the platform',
    tone: 'deep',
    description:
      'Platform-level oversight dedicated to school onboarding verification, institutional lifecycle status, and sensitive school profile change requests.',
    capabilities: [
      'School registration review & approval',
      'Institutional status management',
      'School profile change request reviews',
      'Cross-platform governance controls',
    ],
    previewBar: 'Platform Governance · Restricted Access',
    previewStats: [
      { label: 'Access', value: 'Platform-Only' },
      { label: 'Verification', value: 'School Approval' },
      { label: 'Security', value: 'RBAC Guarded' },
    ],
    accessNote: 'Platform administration accounts are provisioned internally and never open to public registration.',
  },
];

export interface StudentDimension {
  id: string;
  label: string;
  category: string;
  title: string;
  description: string;
  highlights: string[];
}

export const STUDENT_DIMENSIONS: StudentDimension[] = [
  {
    id: 'learning-hub',
    label: 'Learning Hub',
    category: 'Academics',
    title: 'Assignments, study resources and quizzes in one place',
    description:
      'Access teacher-published notes, links, assignments, and structured quizzes scoped to your exact class and section.',
    highlights: [
      'Study guides, PDF notes, slides & external references',
      'Clear deadlines with submission status tracking',
      'Multi-format quizzes with server-enforced attempt limits',
      'Released marks and teacher feedback when published',
    ],
  },
  {
    id: 'social-feed',
    label: 'Social Feed',
    category: 'Community',
    title: 'A purposeful, school-centered feed built for learners',
    description:
      'Share updates, celebrate milestones, follow peers, save posts, and keep conversations respectful with built-in content reporting.',
    highlights: [
      'School, Following, Saved & For You feed scopes',
      'Likes, comments, saves & peer follows',
      'Content reporting for safe community moderation',
      'Author-owned editing and post management',
    ],
  },
  {
    id: 'communities',
    label: 'Communities',
    category: 'Belonging',
    title: 'Join school clubs that match your curiosity',
    description:
      'Discover active clubs coordinated by teachers, check class eligibility, request membership, and follow upcoming club sessions.',
    highlights: [
      'Open and approval-based club memberships',
      'Teacher-led session schedules and locations',
      'Class eligibility and capacity validation',
      'Club participation linked to school records',
    ],
  },
  {
    id: 'competition-arena',
    label: 'Competition Arena',
    category: 'Challenge',
    title: 'Step into competitions with real preparation support',
    description:
      'Browse published competitions, join or form teams, receive teacher recommendations, and view official organiser-published results.',
    highlights: [
      'Individual and team-based competition discovery',
      'Registration deadlines and clear eligibility rules',
      'Teacher recommendations with supporting notes',
      'Read-only official results and certificates',
    ],
  },
  {
    id: 'talent-passport',
    label: 'Talent Passport',
    category: 'Identity',
    title: 'A living portfolio of everything you build and earn',
    description:
      'Bring together your interests, skills, shared projects, verified achievements, and competition certificates in one structured identity.',
    highlights: [
      'Self-declared and verified skills clearly distinguished',
      'Personal project showcase with privacy visibility controls',
      'Evidence-backed achievement verification history',
      'Official competition certificates linked directly',
    ],
  },
  {
    id: 'events',
    label: 'Events',
    category: 'Campus Life',
    title: 'Never miss what is happening at school',
    description:
      'Explore school-only and inter-school events, view schedules and venues, and register cleanly with capacity tracking.',
    highlights: [
      'School and inter-school event discovery',
      'Registration confirmation & deadline enforcement',
      'Attendance tracked on shared school event records',
      'Direct visibility from Student Home',
    ],
  },
  {
    id: 'leaderboard',
    label: 'Leaderboard',
    category: 'Momentum',
    title: 'Server-derived points that reward real participation',
    description:
      'Track transparent school, overall, and monthly standings derived strictly from auditable point transactions.',
    highlights: [
      'School, Overall & Monthly leaderboard views',
      'Linked to verified achievements and participation',
      'Full personal point transaction history',
      'No fabricated or client-editable scores',
    ],
  },
  {
    id: 'clubs',
    label: 'Clubs',
    category: 'Hands-on',
    title: 'Turn interests into collaborative club projects',
    description:
      'Coordinate with club members, attend teacher-scheduled workshops, and build projects that strengthen your Talent Passport.',
    highlights: [
      'Structured club membership states',
      'Recorded attendance by assigned coordinators',
      'Upcoming club activity reminders',
      'Connected to student community spaces',
    ],
  },
  {
    id: 'achievements',
    label: 'Achievements',
    category: 'Recognition',
    title: 'Evidence-backed milestones reviewed by trusted staff',
    description:
      'Submit academic, sports, cultural, club, project, or competition milestones with supporting files for authorised review.',
    highlights: [
      'School-level verification by authorised reviewers',
      'External organiser records locked from edits',
      'Full review and remarks history preserved',
      'Verified items appear automatically in Talent Passport',
    ],
  },
  {
    id: 'special-experiences',
    label: 'Special Experiences',
    category: 'Beyond Class',
    title: 'Four distinctive formats for creative and critical thinking',
    description:
      'Move past routine worksheets into mystery challenges, career exploration, open-ended problem solving, and global decision arenas.',
    highlights: [
      'Classmate Mystery Challenge',
      'Future Me Simulator',
      'The Impossible Classroom',
      'What If? Global Decision Arena',
    ],
  },
];

export const LEARNING_STEPS = [
  {
    num: '01',
    title: 'Curated Learning Resources',
    description: 'Teachers share class-specific notes, documents, presentations, videos, and reference links directly to the Learning Hub.',
  },
  {
    num: '02',
    title: 'Structured Assignments',
    description: 'Clear instructions, deadlines, maximum marks, and submission formats keep students and teachers aligned.',
  },
  {
    num: '03',
    title: 'Interactive Quizzes',
    description: 'Multiple choice, multiple select, true/false, and written response quizzes with server-enforced attempts and release rules.',
  },
  {
    num: '04',
    title: 'Teacher Guidance & Evaluation',
    description: 'Submissions are reviewed with marks, written feedback, resubmission options, and preserved evaluation history.',
  },
  {
    num: '05',
    title: 'Transparent Student Progress',
    description: 'Progress views aggregate real assignment completion, quiz scores, projects, and club attendance with documented formulas.',
  },
  {
    num: '06',
    title: 'Verified Achievement Recognition',
    description: 'Student milestones undergo authorised school-level review before appearing permanently inside the Talent Passport.',
  },
];

export const PASSPORT_SECTIONS = {
  skills: {
    label: 'Skills',
    rows: [
      { title: 'Scientific Reasoning', meta: 'Student Skill Profile', badge: 'Self-Declared' },
      { title: 'Robotics Prototyping', meta: 'Club Participation Link', badge: 'School Verified' },
      { title: 'Technical Presentation', meta: 'Project Showcase', badge: 'Self-Declared' },
    ],
  },
  achievements: {
    label: 'Achievements',
    rows: [
      { title: 'Academic Milestone', meta: 'Evidence Uploaded · School Review', badge: 'Verified' },
      { title: 'Cultural Event Award', meta: 'School Event Record', badge: 'Verified' },
      { title: 'External Certificate', meta: 'Organiser Controlled', badge: 'Locked' },
    ],
  },
  participation: {
    label: 'Participation',
    rows: [
      { title: 'Science & STEM Club', meta: 'Approved Member · Attendance Logged', badge: 'Active' },
      { title: 'Competition Arena Team', meta: 'Registered Team Entry', badge: 'Confirmed' },
      { title: 'Inter-School Event', meta: 'School Event Registration', badge: 'Enrolled' },
    ],
  },
  recognition: {
    label: 'Recognition',
    rows: [
      { title: 'Competition Certificate', meta: 'Published by Organiser', badge: 'Official' },
      { title: 'Teacher Progress Note', meta: 'Guidance Observation', badge: 'Mentored' },
      { title: 'Verification History', meta: 'Timestamped Reviewer Remarks', badge: 'Audited' },
    ],
  },
} as const;

export const SPECIAL_EXPERIENCES = [
  {
    id: 'mystery',
    index: '01',
    key: 'CLASSMATE_MYSTERY',
    title: 'Classmate Mystery Challenge',
    focus: 'Teamwork · Observation · Logic',
    summary:
      'Designed around collaboration, careful observation, logical thinking, and clue solving — encouraging students to work together beyond standard textbook prompts.',
    traits: ['Collaborative clue-based reasoning', 'Individual or team participation', 'Structured submission workflow'],
  },
  {
    id: 'future-me',
    index: '02',
    key: 'FUTURE_ME_SIMULATOR',
    title: 'Future Me Simulator',
    focus: 'Exploration · Pathways · Skills',
    summary:
      'Helps students explore realistic career scenarios, examine the skills connected to different fields, and think thoughtfully about future pathways.',
    traits: ['Scenario-driven career exploration', 'Reflection on personal strengths', 'Guided response submissions'],
  },
  {
    id: 'impossible',
    index: '03',
    key: 'IMPOSSIBLE_CLASSROOM',
    title: 'The Impossible Classroom',
    focus: 'Creativity · Design · Problem Solving',
    summary:
      'Challenges learners to approach open-ended, real-world problems with imagination, structured reasoning, and original solutions.',
    traits: ['Open-ended creative prompts', 'Real-world problem framing', 'Rubric-aware evaluation support'],
  },
  {
    id: 'what-if',
    index: '04',
    key: 'WHAT_IF_ARENA',
    title: 'What If? Global Decision Arena',
    focus: 'Critical Thinking · Judgment · Reasoning',
    summary:
      'Invites students to evaluate complex hypothetical decisions, weigh trade-offs, and articulate reasoned arguments with clarity.',
    traits: ['Decision-making scenarios', 'Structured argument defense', 'Optional timed challenge support'],
  },
] as const;

export const WHY_ITEMS = [
  {
    num: '01',
    title: 'Learning Beyond Academics',
    description: 'Classrooms sit alongside clubs, projects, competitions, and interactive experiences inside one cohesive student journey.',
  },
  {
    num: '02',
    title: 'Structured Talent Visibility',
    description: 'Interests, projects, verified achievements, and certificates live in a single Talent Passport instead of disappearing each term.',
  },
  {
    num: '03',
    title: 'Purposeful Collaboration',
    description: 'School-scoped communities, clubs, team competitions, and safe peer messaging foster teamwork within clear boundaries.',
  },
  {
    num: '04',
    title: 'Active Participation',
    description: 'From club workshops to inter-school events, every opportunity is discoverable, actionable, and connected to school records.',
  },
  {
    num: '05',
    title: 'Trusted Recognition',
    description: 'School-level verification and organiser-locked records keep achievement histories credible and auditable.',
  },
  {
    num: '06',
    title: 'Connected School Operations',
    description: 'Administrators, teachers, and students share one source of truth — reducing duplicate entry and keeping roles aligned.',
  },
];
