import { useId } from "react";

/**
 * The Haha reaction: our own laughing face (squeezed eyes, open mouth, no tears), drawn
 * as an SVG so it looks the same on every phone instead of using the system 😂.
 */
export function HahaIcon({ className }: { className?: string }) {
  // Per-icon id: a shared one would break when the first icon on the page is hidden.
  const face = useId();
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={face} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFE36E" />
          <stop offset="1" stopColor="#FFB92E" />
        </linearGradient>
      </defs>
      <circle cx="16" cy="16" r="15" fill={`url(#${face})`} />
      <g fill="none" stroke="#4A2B12" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M6.8 8.6 12.4 11.4 7 14" />
        <path d="M25.2 8.6 19.6 11.4 25 14" />
      </g>
      <path d="M6.6 17.2h18.8c.6 0 1 .5.9 1.1C25.5 23.6 21.3 27.2 16 27.2S6.5 23.6 5.7 18.3c-.1-.6.3-1.1.9-1.1Z" fill="#4A2B12" />
      <path d="M9.7 24.6C11.3 22.9 13.5 22 16 22s4.7.9 6.3 2.6c-1.7 1.7-3.9 2.6-6.3 2.6s-4.6-.9-6.3-2.6Z" fill="#F4515F" />
    </svg>
  );
}
