// Brand-neutral line icons for social platforms (drawn here, no external icon font).
const P = {
  instagram: <><rect x="3.5" y="3.5" width="17" height="17" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.2" cy="6.8" r=".8" fill="currentColor" /></>,
  facebook: <path d="M14 8.5V7c0-.8.5-1.3 1.3-1.3H17V3h-2.4C12.3 3 11 4.5 11 6.8v1.7H8.5v2.8H11V21h3v-9.7h2.6l.4-2.8z" />,
  youtube: <><rect x="2.5" y="5.5" width="19" height="13" rx="4" /><path d="M10 9.2v5.6l4.8-2.8z" fill="currentColor" /></>,
  pinterest: <><circle cx="12" cy="12" r="9" /><path d="M10.6 20.5l1.7-7M12 9.5c2.8-1 5 1 4 3.6-.7 1.9-3 2.4-4.3 1.2" /></>,
  x: <path d="M4 4l16 16M20 4L4 20" />,
  threads: <path d="M16.5 11.2c-.4-2.4-2-3.7-4.3-3.7-2.6 0-4.5 1.9-4.5 4.7s1.8 4.8 4.6 4.8c2.2 0 3.7-1.1 3.7-2.9 0-1.6-1.3-2.5-3.2-2.5-1.7 0-2.6.8-2.6 1.8 0 .9.8 1.5 1.9 1.5 2.4 0 3.7-2 3.7-4.6C15.8 6.9 14 4 12 4 7.6 4 5 7.5 5 12s2.6 8 7 8c3 0 5.2-1.4 6.2-3.6" />,
  linkedin: <><rect x="3.5" y="3.5" width="17" height="17" rx="3" /><path d="M8 10.5V16M8 7.8v.1M11.5 16v-5.5M11.5 13c0-1.6 1-2.6 2.3-2.6s2.2.9 2.2 2.6V16" /></>,
  whatsapp: <><path d="M4 20l1.2-3.6A8 8 0 1 1 8 19z" /><path d="M9.2 8.6c.3 2.8 3.3 5.6 6 6l1-1.4-1.7-.9-.9.8c-1.1-.4-2.3-1.6-2.7-2.7l.8-.9-.9-1.7z" /></>,
  tiktok: <path d="M14 3v11.5a3.5 3.5 0 1 1-3.5-3.5M14 3c.4 2.4 2 4 4.5 4.2" />,
  email: <><rect x="3" y="5.5" width="18" height="13" rx="2" /><path d="M3.5 6.5L12 13l8.5-6.5" /></>,
};

export const SOCIAL_PLATFORMS = [
  ['instagram', 'Instagram'], ['facebook', 'Facebook'], ['youtube', 'YouTube'], ['pinterest', 'Pinterest'], ['x', 'X (Twitter)'],
  ['threads', 'Threads'], ['linkedin', 'LinkedIn'], ['whatsapp', 'WhatsApp'], ['tiktok', 'TikTok'], ['email', 'Email'],
];

export default function SocialIcon({ platform, size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {P[platform] || <circle cx="12" cy="12" r="8" />}
    </svg>
  );
}
