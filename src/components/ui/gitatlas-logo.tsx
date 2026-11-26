import type { SVGProps } from 'react';

interface GitAtlasLogoProps extends SVGProps<SVGSVGElement> {
  size?: number;
}

/**
 * Official GitAtlas brand mark (Concept 1: Graph-Paper Branch).
 * Homage to Learn Git Branching's iconic 3-node branching silhouette,
 * crafted in Looseleaf's graph-paper, espresso-ink, and risograph palette.
 */
export function GitAtlasLogo({ size = 32, className, ...props }: GitAtlasLogoProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      width={size}
      height={size}
      role="img"
      aria-label="GitAtlas"
      className={className}
      {...props}
    >
      <defs>
        <clipPath id="ga-brand-tile-clip">
          <rect x="4" y="4" width="56" height="56" rx="13" />
        </clipPath>
      </defs>

      {/* Subtle risograph paper shadow */}
      <rect x="6.5" y="6.5" width="55" height="55" rx="13" fill="#2a2420" fillOpacity="0.16" />

      {/* Looseleaf graph paper sheet */}
      <g clipPath="url(#ga-brand-tile-clip)">
        <rect x="4" y="4" width="56" height="56" fill="#f4f7ef" />
        <g stroke="#8fb0d4" strokeWidth="1" strokeOpacity="0.45">
          <line x1="16" y1="4" x2="16" y2="60" />
          <line x1="28" y1="4" x2="28" y2="60" />
          <line x1="40" y1="4" x2="40" y2="60" />
          <line x1="52" y1="4" x2="52" y2="60" />
          <line x1="4" y1="16" x2="60" y2="16" />
          <line x1="4" y1="28" x2="60" y2="28" />
          <line x1="4" y1="40" x2="60" y2="40" />
          <line x1="4" y1="52" x2="60" y2="52" />
        </g>
        <line x1="12.5" y1="4" x2="12.5" y2="60" stroke="#d9776a" strokeWidth="1.2" strokeOpacity="0.42" />
      </g>

      {/* Hand-inked tile border */}
      <rect x="4" y="4" width="56" height="56" rx="13" fill="none" stroke="#2a2420" strokeWidth="3" />

      {/* Highlighter halo behind HEAD node */}
      <circle cx="32" cy="19.5" r="12" fill="#f8dc4c" fillOpacity="0.48" />

      {/* Symmetric 3-node Git branching curves */}
      <g fill="none" stroke="#2a2420" strokeWidth="4.4" strokeLinecap="round" strokeLinejoin="round">
        <path d="M 32 27 C 32 36.5, 19.5 32.5, 19.5 44" />
        <path d="M 32 27 C 32 36.5, 44.5 32.5, 44.5 44" />
      </g>

      {/* Commit nodes with risograph offset tint */}
      <g>
        <circle cx="20.8" cy="46.2" r="8" fill="#df6b3c" fillOpacity="0.3" />
        <circle cx="19.5" cy="45" r="8" fill="#df6b3c" stroke="#2a2420" strokeWidth="3.1" />

        <circle cx="45.8" cy="46.2" r="8" fill="#f8dc4c" fillOpacity="0.42" />
        <circle cx="44.5" cy="45" r="8" fill="#f8dc4c" stroke="#2a2420" strokeWidth="3.1" />

        <circle cx="33.3" cy="20.7" r="8.4" fill="#df6b3c" fillOpacity="0.32" />
        <circle cx="32" cy="19.5" r="8.4" fill="#df6b3c" stroke="#2a2420" strokeWidth="3.2" />
        <circle cx="32" cy="19.5" r="2.5" fill="#fbf8f1" />
      </g>
    </svg>
  );
}
