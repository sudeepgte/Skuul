export function LogoMark() {
  return (
    <svg width="34" height="34" viewBox="0 0 36 36" fill="none" aria-hidden="true">
      <rect width="36" height="36" rx="11" fill="#7138D5" />
      <path d="M18 9L6 15L18 21L30 15L18 9Z" fill="#FFE9A9" />
      <path d="M10.5 18.2V23.2C10.5 23.2 13.5 26 18 26C22.5 26 25.5 23.2 25.5 23.2V18.2L18 22L10.5 18.2Z" fill="#FFFFFF" />
      <path d="M28 16.5V23.5" stroke="#FFE9A9" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

export function AccentStrokes() {
  return (
    <svg className="sk-accent-strokes" width="44" height="38" viewBox="0 0 44 38" fill="none" aria-hidden="true">
      <path d="M8 28L12 10" stroke="#F4C84C" strokeWidth="4" strokeLinecap="round" />
      <path d="M22 30L32 14" stroke="#F4C84C" strokeWidth="4" strokeLinecap="round" />
      <path d="M30 34L40 28" stroke="#F4C84C" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}

export function BlueArcDeco() {
  return (
    <svg className="sk-deco-blue-arc" viewBox="0 0 110 110" fill="none" aria-hidden="true">
      <path d="M16 90C12 48 40 16 86 14" stroke="#7EB6FF" strokeWidth="10" strokeLinecap="round" opacity="0.65" />
    </svg>
  );
}

export function ArrowRightIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path d="M4.5 10H15.5M15.5 10L11 5.5M15.5 10L11 14.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function SearchIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <circle cx="9" cy="9" r="5.5" stroke="currentColor" strokeWidth="2" />
      <path d="M13.5 13.5L17 17" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function MenuIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path d="M3 5.5H17M3 10H17M3 14.5H17" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function PlayIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M5 3.5L12.5 8L5 12.5V3.5Z" fill="currentColor" />
    </svg>
  );
}

export function SparkleIcon({ color = '#7138D5' }: { color?: string }) {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M8 1L9.6 6.4L15 8L9.6 9.6L8 15L6.4 9.6L1 8L6.4 6.4L8 1Z" fill={color} />
    </svg>
  );
}

export function BookIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H12v17H6.5A2.5 2.5 0 0 0 4 22V5.5Z" stroke="#B7791F" strokeWidth="2" strokeLinejoin="round" />
      <path d="M20 5.5A2.5 2.5 0 0 0 17.5 3H12v17h5.5a2.5 2.5 0 0 1 2.5 2V5.5Z" stroke="#B7791F" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
}

export function TrophyIcon({ color = '#7138D5' }: { color?: string }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M7 4h10v5a5 5 0 0 1-10 0V4Z" stroke={color} strokeWidth="2" />
      <path d="M7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3M12 14v5M8 19h8" stroke={color} strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function PassportIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="3" y="5" width="18" height="14" rx="3" stroke="#C53B6B" strokeWidth="2" />
      <circle cx="9" cy="11" r="2.2" stroke="#C53B6B" strokeWidth="1.8" />
      <path d="M13.5 10h4.5M13.5 13.5h3.5" stroke="#C53B6B" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function PeopleIcon({ color = '#2F6FDB' }: { color?: string }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="9" cy="8" r="3" stroke={color} strokeWidth="2" />
      <path d="M3.5 18.5a5.5 5.5 0 0 1 11 0" stroke={color} strokeWidth="2" strokeLinecap="round" />
      <circle cx="17" cy="9" r="2.3" stroke={color} strokeWidth="1.8" />
      <path d="M16 14.2a4.5 4.5 0 0 1 4.5 4.3" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function SchoolIcon({ color = '#C53B6B' }: { color?: string }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M3 10L12 4l9 6v10H3V10Z" stroke={color} strokeWidth="2" strokeLinejoin="round" />
      <path d="M9 20v-5h6v5" stroke={color} strokeWidth="2" />
    </svg>
  );
}

export function GradCapIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 4L2 9l10 5 10-5-10-5Z" stroke="#B7791F" strokeWidth="2" strokeLinejoin="round" />
      <path d="M6 11v5c0 1.7 2.7 3 6 3s6-1.3 6-3v-5" stroke="#B7791F" strokeWidth="2" />
    </svg>
  );
}

export function UserTeacherIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="8" r="3.5" stroke="#7138D5" strokeWidth="2" />
      <path d="M5 19.5a7 7 0 0 1 14 0" stroke="#7138D5" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function BooksIllustration() {
  return (
    <svg width="108" height="76" viewBox="0 0 108 76" fill="none" aria-hidden="true">
      <rect x="10" y="46" width="84" height="18" rx="6" fill="#F4C84C" />
      <rect x="18" y="49" width="68" height="12" rx="3" fill="#FFF7DA" />
      <rect x="20" y="26" width="70" height="18" rx="6" fill="#7138D5" />
      <rect x="28" y="29" width="52" height="12" rx="3" fill="#EAE0FC" />
      <rect x="14" y="8" width="60" height="16" rx="5" fill="#FF9EB5" />
      <rect x="22" y="11" width="44" height="10" rx="3" fill="#FFF1F5" />
    </svg>
  );
}

export function TrophyIllustration() {
  return (
    <svg width="96" height="82" viewBox="0 0 96 82" fill="none" aria-hidden="true">
      <circle cx="52" cy="40" r="34" fill="#D5C2F9" />
      <path d="M34 18h36v18c0 10-8 18-18 18s-18-8-18-18V18Z" fill="#7138D5" />
      <path d="M34 24h-9v6c0 6 4 11 10 11M70 24h9v6c0 6-4 11-10 11" stroke="#7138D5" strokeWidth="4" strokeLinecap="round" />
      <rect x="46" y="54" width="12" height="11" fill="#F4C84C" />
      <rect x="34" y="64" width="36" height="10" rx="5" fill="#191426" />
      <path d="M52 27l2.2 4.6 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5-3.6-3.5 5-.7L52 27Z" fill="#FFE9A9" />
    </svg>
  );
}

export function PassportIllustration() {
  return (
    <svg width="104" height="80" viewBox="0 0 104 80" fill="none" aria-hidden="true">
      <circle cx="62" cy="40" r="32" fill="#F3BDD0" opacity="0.6" />
      <rect x="14" y="16" width="68" height="48" rx="10" fill="#FFFFFF" stroke="#E78EAD" strokeWidth="2.5" />
      <circle cx="34" cy="36" r="9" fill="#F9DDE6" />
      <rect x="48" y="28" width="24" height="5" rx="2.5" fill="#191426" />
      <rect x="48" y="38" width="18" height="4" rx="2" fill="#B8A9C9" />
      <rect x="24" y="50" width="48" height="5" rx="2.5" fill="#EAE0FC" />
      <circle cx="80" cy="20" r="13" fill="#F4C84C" />
      <path d="M80 13l1.9 4 4.4.6-3.2 3.1.8 4.3-3.9-2-3.9 2 .8-4.3-3.2-3.1 4.4-.6L80 13Z" fill="#191426" />
    </svg>
  );
}

export function BubblesIllustration() {
  return (
    <svg width="104" height="80" viewBox="0 0 104 80" fill="none" aria-hidden="true">
      <rect x="34" y="12" width="58" height="36" rx="16" fill="#7138D5" />
      <circle cx="52" cy="30" r="4" fill="#FFFFFF" />
      <circle cx="64" cy="30" r="4" fill="#FFFFFF" />
      <circle cx="76" cy="30" r="4" fill="#FFFFFF" />
      <rect x="10" y="32" width="56" height="36" rx="16" fill="#FFFFFF" stroke="#7EB6FF" strokeWidth="2.5" />
      <rect x="22" y="45" width="32" height="4.5" rx="2.2" fill="#7EB6FF" />
      <rect x="22" y="53" width="20" height="4.5" rx="2.2" fill="#DCEAFF" />
    </svg>
  );
}

export function RocketIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 2c3.5 2.5 5 6.5 5 11l-5 4-5-4c0-4.5 1.5-8.5 5-11Z" stroke="#7138D5" strokeWidth="2" strokeLinejoin="round" />
      <circle cx="12" cy="10" r="1.8" fill="#7138D5" />
      <path d="M9 17l-2 4M15 17l2 4" stroke="#7138D5" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function CameraIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="3" y="7" width="18" height="13" rx="3" stroke="#2F6FDB" strokeWidth="2" />
      <path d="M8 7l1.5-3h5L16 7" stroke="#2F6FDB" strokeWidth="2" strokeLinejoin="round" />
      <circle cx="12" cy="13.5" r="3" stroke="#2F6FDB" strokeWidth="2" />
    </svg>
  );
}

export function MountainIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M3 19L10 6l5 8 3-4 4 9H3Z" stroke="#C53B6B" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
}

export function StarIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 3l2.7 5.6 6.2.9-4.5 4.4 1.1 6.2L12 17.2l-5.5 2.9 1.1-6.2L3.1 9.5l6.2-.9L12 3Z" stroke="#D97706" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
}
