import React, { useId } from 'react';
import type { AcademyProgramView } from '../data/programCatalog';

interface ProgramEmblemProps {
  programId: AcademyProgramView;
  size?: number;
  className?: string;
  variant?: 'badge' | 'glyph';
}

const SQUIRCLE_PATH =
  'M18 2.5 H46 C55.8 2.5 61.5 8.2 61.5 18 V46 C61.5 55.8 55.8 61.5 46 61.5 H18 C8.2 61.5 2.5 55.8 2.5 46 V18 C2.5 8.2 8.2 2.5 18 2.5 Z';

const INNER_RIM_PATH =
  'M18.5 4 H45.5 C54.5 4 60 9.5 60 18.5 V45.5 C60 54.5 54.5 60 45.5 60 H18.5 C9.5 60 4 54.5 4 45.5 V18.5 C4 9.5 9.5 4 18.5 4 Z';

export const ProgramEmblem: React.FC<ProgramEmblemProps> = ({
  programId,
  size = 52,
  className = '',
  variant = 'badge',
}) => {
  const uid = useId().replace(/:/g, '');
  const bgGradId = `${uid}-bg`;
  const goldGradId = `${uid}-gold`;
  const glossGradId = `${uid}-gloss`;
  const clipId = `${uid}-clip`;

  const renderPaletteAndBackground = () => {
    const palettes: Record<
      AcademyProgramView,
      { from: string; via: string; to: string; accent: string }
    > = {
      mushaf: { from: '#C88D1E', via: '#9F6B0B', to: '#694204', accent: '#FDE68A' },
      tajweed: { from: '#0D5BFF', via: '#0041D9', to: '#001E7A', accent: '#93C5FD' },
      reading: { from: '#10B981', via: '#058C61', to: '#065A40', accent: '#A7F3D0' },
      books: { from: '#0EA5C6', via: '#087F9B', to: '#0B4F66', accent: '#BAE6FD' },
      whiteboard: { from: '#8B5CF6', via: '#6D28D9', to: '#43148E', accent: '#DDD6FE' },
      games: { from: '#06B6D4', via: '#0891B2', to: '#0D5C75', accent: '#A5F3FC' },
      students: { from: '#D94B5A', via: '#B4233C', to: '#7A1124', accent: '#FECDD3' },
      schedule: { from: '#6366F1', via: '#4338CA', to: '#282080', accent: '#C7D2FE' },
      reports: { from: '#14B8A6', via: '#0D8A7E', to: '#0D554F', accent: '#99F6E4' },
    };

    const p = palettes[programId];

    return (
      <>
        <defs>
          <linearGradient id={bgGradId} x1="8%" y1="4%" x2="92%" y2="96%">
            <stop offset="0%" stopColor={p.from} />
            <stop offset="52%" stopColor={p.via} />
            <stop offset="100%" stopColor={p.to} />
          </linearGradient>

          <linearGradient id={goldGradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FEF08A" />
            <stop offset="50%" stopColor="#F59E0B" />
            <stop offset="100%" stopColor="#D97706" />
          </linearGradient>

          <linearGradient id={glossGradId} x1="15%" y1="0%" x2="60%" y2="85%">
            <stop offset="0%" stopColor="rgba(255,255,255,0.28)" />
            <stop offset="45%" stopColor="rgba(255,255,255,0.05)" />
            <stop offset="100%" stopColor="rgba(255,255,255,0)" />
          </linearGradient>

          <clipPath id={clipId}>
            <path d={SQUIRCLE_PATH} />
          </clipPath>
        </defs>

        <path d={SQUIRCLE_PATH} fill={`url(#${bgGradId})`} />

        <g clipPath={`url(#${clipId})`}>
          <path d={SQUIRCLE_PATH} fill={`url(#${glossGradId})`} />
          <circle
            cx="52"
            cy="12"
            r="22"
            fill="none"
            stroke={p.accent}
            strokeOpacity="0.14"
            strokeWidth="1.2"
          />
          <circle
            cx="12"
            cy="52"
            r="16"
            fill="none"
            stroke="#FFFFFF"
            strokeOpacity="0.09"
            strokeWidth="1.2"
          />
        </g>

        <path
          d={INNER_RIM_PATH}
          fill="none"
          stroke="rgba(255,255,255,0.3)"
          strokeWidth="1.25"
        />
      </>
    );
  };

  const renderGlyph = () => {
    switch (programId) {
      case 'mushaf':
        return (
          <g>
            {/* Outer warm book cover rim */}
            <path
              d="M12 20 C12 18.3 13.4 17 15.1 17 H28 C30 17 31.3 17.8 32 19 C32.7 17.8 34 17 36 17 H48.9 C50.6 17 52 18.3 52 20 V43.5 C52 45.2 50.6 46.5 48.9 46.5 H35.6 C34 46.5 32.8 47.2 32 48.3 C31.2 47.2 30 46.5 28.4 46.5 H15.1 C13.4 46.5 12 45.2 12 43.5 Z"
              fill="#78350F"
              fillOpacity="0.45"
            />
            {/* Left & Right open ivory pages */}
            <path
              d="M14.5 19.2 C14.5 18 15.5 17 16.8 17.2 C22.5 17.8 27.6 18.2 32 21.2 V45 C27.4 42.6 22 42.3 16.5 42.7 C15.3 42.8 14.5 42 14.5 40.9 Z"
              fill="#FFFDF5"
            />
            <path
              d="M49.5 19.2 C49.5 18 48.5 17 47.2 17.2 C41.5 17.8 36.4 18.2 32 21.2 V45 C36.6 42.6 42 42.3 47.5 42.7 C48.7 42.8 49.5 42 49.5 40.9 Z"
              fill="#FEF3C7"
            />
            {/* Spine crease */}
            <line x1="32" y1="21" x2="32" y2="45" stroke="#D97706" strokeWidth="1.4" strokeOpacity="0.55" />
            {/* Gold page border lines */}
            <line x1="18.5" y1="24" x2="28" y2="25" stroke="#D97706" strokeWidth="1.7" strokeLinecap="round" strokeOpacity="0.55" />
            <line x1="18.5" y1="29.5" x2="28" y2="30.5" stroke="#D97706" strokeWidth="1.7" strokeLinecap="round" strokeOpacity="0.4" />
            <line x1="18.5" y1="35" x2="26.5" y2="35.8" stroke="#D97706" strokeWidth="1.7" strokeLinecap="round" strokeOpacity="0.4" />
            <line x1="36" y1="25" x2="45.5" y2="24" stroke="#B45309" strokeWidth="1.7" strokeLinecap="round" strokeOpacity="0.55" />
            <line x1="36" y1="30.5" x2="45.5" y2="29.5" stroke="#B45309" strokeWidth="1.7" strokeLinecap="round" strokeOpacity="0.4" />
            <line x1="37.5" y1="35.8" x2="45.5" y2="35" stroke="#B45309" strokeWidth="1.7" strokeLinecap="round" strokeOpacity="0.4" />
            {/* Bookmark ribbon */}
            <path d="M29.8 43.2 H34.2 V52.5 L32 50.3 L29.8 52.5 Z" fill={`url(#${goldGradId})`} />
            {/* Center golden rosette crown */}
            <polygon
              points="32,12.2 33.9,14.3 36.7,14.3 35.8,16.9 37.2,19.3 34.4,20 32,21.6 29.6,20 26.8,19.3 28.2,16.9 27.3,14.3 30.1,14.3"
              fill={`url(#${goldGradId})`}
              stroke="#FFFBEB"
              strokeWidth="0.9"
            />
          </g>
        );

      case 'tajweed':
        return (
          <g>
            {/* Subtle recitation resonance arcs on sides */}
            <path
              d="M14.5 22 C11.5 26.5 11.5 33.5 14.5 38"
              fill="none"
              stroke="#93C5FD"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeOpacity="0.6"
            />
            <path
              d="M49.5 22 C52.5 26.5 52.5 33.5 49.5 38"
              fill="none"
              stroke="#93C5FD"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeOpacity="0.6"
            />
            {/* Quranic Maddah (~) wave floating cleanly above */}
            <path
              d="M21 18.5 C25 14 29 15 32 18 C35 21 39 22 43 17.5"
              fill="none"
              stroke={`url(#${goldGradId})`}
              strokeWidth="3.1"
              strokeLinecap="round"
            />
            {/* Crisp Arabic Noon (ن) bowl for Ahkam Al-Noon / Tajweed */}
            <path
              d="M21 26.5 C21 39.5 43 39.5 43 25.5"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="3.6"
              strokeLinecap="round"
            />
            {/* Golden Noon dot */}
            <circle cx="32" cy="27" r="3.2" fill={`url(#${goldGradId})`} />
            {/* Tajweed color-coded rule bar (Madd / Ghunnah / Qalqalah) */}
            <rect x="16" y="44" width="32" height="7" rx="3.5" fill="rgba(255,255,255,0.95)" />
            <line x1="20.5" y1="47.5" x2="26.5" y2="47.5" stroke="#F59E0B" strokeWidth="2.6" strokeLinecap="round" />
            <line x1="29.5" y1="47.5" x2="35.5" y2="47.5" stroke="#10B981" strokeWidth="2.6" strokeLinecap="round" />
            <line x1="38.5" y1="47.5" x2="43.5" y2="47.5" stroke="#EF4444" strokeWidth="2.6" strokeLinecap="round" />
          </g>
        );

      case 'reading':
        return (
          <g>
            {/* Layered secondary flashcard behind */}
            <rect
              x="20"
              y="12"
              width="31"
              height="33"
              rx="6.5"
              fill="rgba(255,255,255,0.28)"
              transform="rotate(6 35 28)"
            />
            {/* Main crisp white Arabic literacy card */}
            <rect x="14.5" y="16" width="34" height="35" rx="7" fill="#FFFFFF" />
            {/* Golden Fatha vowel stroke above letter */}
            <line
              x1="37"
              y1="22.5"
              x2="26.5"
              y2="27"
              stroke={`url(#${goldGradId})`}
              strokeWidth="3.2"
              strokeLinecap="round"
            />
            {/* Bold Arabic Baa (ب) boat */}
            <path
              d="M21.5 32.5 C21.5 40.5 41.5 40.5 41.5 32.5"
              fill="none"
              stroke="#047857"
              strokeWidth="3.6"
              strokeLinecap="round"
            />
            {/* Baa dot cleanly underneath */}
            <circle cx="31.5" cy="44" r="2.7" fill="#047857" />
          </g>
        );

      case 'books':
        return (
          <g>
            {/* Rear companion volume */}
            <rect
              x="22"
              y="13"
              width="25"
              height="35"
              rx="4.5"
              fill="#E0F2FE"
              fillOpacity="0.35"
            />
            {/* Main hardbound book */}
            <rect x="16" y="16" width="29" height="34" rx="5" fill="#FFFFFF" />
            {/* Spine band */}
            <path
              d="M16 21 C16 18.2 18.2 16 21 16 H23.5 V50 H21 C18.2 50 16 47.8 16 45 Z"
              fill="#0E7490"
            />
            {/* Page fore-edge notch at bottom */}
            <path
              d="M23.5 44 H45 V45 C45 47.8 42.8 50 40 50 H23.5 Z"
              fill="#E0F2FE"
            />
            <line x1="26" y1="47" x2="42.5" y2="47" stroke="#0891B2" strokeWidth="1.2" strokeOpacity="0.45" />
            {/* Cover emblem plate */}
            <rect x="27" y="23" width="13.5" height="9.5" rx="2.5" fill="#E0F2FE" />
            <line x1="30" y1="26.5" x2="37.5" y2="26.5" stroke="#0E7490" strokeWidth="1.9" strokeLinecap="round" />
            <line x1="31.5" y1="29.8" x2="36" y2="29.8" stroke="#0E7490" strokeWidth="1.9" strokeLinecap="round" />
            {/* Golden silk ribbon bookmark extending out top */}
            <path d="M35 11.5 H40.5 V20 L37.75 18 L35 20 Z" fill={`url(#${goldGradId})`} />
          </g>
        );

      case 'whiteboard':
        return (
          <g>
            {/* Crisp easel / board backdrop */}
            <rect x="11.5" y="14.5" width="41" height="30" rx="5.5" fill="#FFFFFF" />
            {/* Top subtle frame bar */}
            <rect x="14.5" y="17.5" width="35" height="24" rx="3" fill="#F5F3FF" />
            {/* Board stand foot */}
            <path
              d="M23 44.5 L19.5 51 M41 44.5 L44.5 51 M26 48 H38"
              stroke="#DDD6FE"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            {/* Smooth creative cyan & purple freehand curve on board */}
            <path
              d="M19 35.5 C23 24 29 24.5 32.5 31 C35 35.5 39 33 43 26.5"
              fill="none"
              stroke="#6D28D9"
              strokeWidth="2.9"
              strokeLinecap="round"
            />
            {/* Angled golden stylus pen */}
            <g transform="translate(36 19) rotate(35)">
              <rect x="0" y="0" width="5.5" height="20" rx="2.2" fill={`url(#${goldGradId})`} stroke="#FFFFFF" strokeWidth="1" />
              <polygon points="0.8,20 4.7,20 2.75,24.5" fill="#4C1D95" />
            </g>
          </g>
        );

      case 'games':
        return (
          <g>
            {/* Connect-4 vertical grid stand */}
            <rect x="13" y="16" width="38" height="30" rx="6" fill="#0F172A" fillOpacity="0.85" />
            {/* Feet */}
            <path d="M16 46 L13.5 50.5 M48 46 L50.5 50.5" stroke="#FFFFFF" strokeWidth="2.8" strokeLinecap="round" />
            {/* 4x3 token grid */}
            {/* Row 1 */}
            <circle cx="20.5" cy="23" r="3.4" fill={`url(#${goldGradId})`} />
            <circle cx="28.2" cy="23" r="3.4" fill="rgba(255,255,255,0.22)" />
            <circle cx="35.8" cy="23" r="3.4" fill="#FB7185" />
            <circle cx="43.5" cy="23" r="3.4" fill="rgba(255,255,255,0.22)" />
            {/* Row 2 */}
            <circle cx="20.5" cy="31" r="3.4" fill="#FB7185" />
            <circle cx="28.2" cy="31" r="3.4" fill={`url(#${goldGradId})`} />
            <circle cx="35.8" cy="31" r="3.4" fill="#38BDF8" />
            <circle cx="43.5" cy="31" r="3.4" fill="#FB7185" />
            {/* Row 3 */}
            <circle cx="20.5" cy="39" r="3.4" fill="#38BDF8" />
            <circle cx="28.2" cy="39" r="3.4" fill="#FB7185" />
            <circle cx="35.8" cy="39" r="3.4" fill={`url(#${goldGradId})`} />
            <circle cx="43.5" cy="39" r="3.4" fill="#38BDF8" />
            {/* Winning diagonal highlight */}
            <line
              x1="20.5"
              y1="23"
              x2="35.8"
              y2="39"
              stroke="#FEF08A"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeOpacity="0.8"
            />
          </g>
        );

      case 'students':
        return (
          <g>
            {/* Back folder rim */}
            <path
              d="M13 20.5 C13 18 15 16 17.5 16 H27.5 C29.2 16 30.6 16.9 31.5 18.4 L32.8 20.5 H46.5 C49 20.5 51 22.5 51 25 V44.5 C51 47.2 48.8 49.5 46 49.5 H18 C15.2 49.5 13 47.2 13 44.5 Z"
              fill="rgba(255,255,255,0.34)"
            />
            {/* Main crisp white student folder */}
            <rect x="13" y="22.5" width="38" height="27" rx="6" fill="#FFFFFF" />
            {/* Gold folder tab accent */}
            <rect x="16" y="18.2" width="11.5" height="2.4" rx="1.2" fill={`url(#${goldGradId})`} />
            {/* Prominent centered student silhouette */}
            <circle cx="32" cy="31.2" r="4.4" fill="#9F1239" />
            <path
              d="M23.5 44 C24.6 38.5 28 36.8 32 36.8 C36 36.8 39.4 38.5 40.5 44"
              fill="#9F1239"
            />
          </g>
        );

      case 'schedule':
        return (
          <g>
            {/* Calendar frame */}
            <rect x="13.5" y="16" width="37" height="34" rx="6.5" fill="#FFFFFF" />
            {/* Calendar header bar */}
            <path
              d="M13.5 22.5 C13.5 18.9 16.4 16 20 16 H44 C47.6 16 50.5 18.9 50.5 22.5 V25.5 H13.5 Z"
              fill="#312E81"
            />
            {/* Binding rings */}
            <rect x="22" y="12.5" width="3.5" height="7" rx="1.75" fill="#E0E7FF" />
            <rect x="38.5" y="12.5" width="3.5" height="7" rx="1.75" fill="#E0E7FF" />
            {/* Grid cells */}
            <rect x="18.5" y="30" width="7.5" height="6" rx="1.8" fill="#E0E7FF" />
            <rect x="28.25" y="30" width="7.5" height="6" rx="1.8" fill={`url(#${goldGradId})`} />
            <rect x="38" y="30" width="7.5" height="6" rx="1.8" fill="#E0E7FF" />
            <rect x="18.5" y="39" width="7.5" height="6" rx="1.8" fill="#C7D2FE" />
            <rect x="28.25" y="39" width="7.5" height="6" rx="1.8" fill="#E0E7FF" />
            {/* Active time clock badge */}
            <circle cx="43.5" cy="43.5" r="7" fill="#4338CA" stroke="#FFFFFF" strokeWidth="1.6" />
            <path d="M43.5 39.8 V43.7 L46 45" stroke="#FEF08A" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          </g>
        );

      case 'reports':
        return (
          <g>
            {/* Report sheet */}
            <path
              d="M16 14 H39.5 L48 22.5 V47 C48 49.2 46.2 51 44 51 H20 C17.8 51 16 49.2 16 47 V14 Z"
              fill="#FFFFFF"
            />
            {/* Folded corner */}
            <path d="M39.5 14 L48 22.5 H41.5 C40.4 22.5 39.5 21.6 39.5 20.5 Z" fill="#99F6E4" />
            {/* Report progress bars */}
            <line x1="21.5" y1="24" x2="34.5" y2="24" stroke="#0F766E" strokeWidth="2.5" strokeLinecap="round" />
            <line x1="21.5" y1="30.5" x2="41.5" y2="30.5" stroke="#5EEAD4" strokeWidth="2.4" strokeLinecap="round" />
            <line x1="21.5" y1="36.5" x2="36" y2="36.5" stroke="#99F6E4" strokeWidth="2.4" strokeLinecap="round" />
            <line x1="21.5" y1="42.5" x2="31" y2="42.5" stroke="#CCFBF1" strokeWidth="2.4" strokeLinecap="round" />
            {/* Golden verification seal */}
            <circle cx="43.5" cy="43" r="7.5" fill={`url(#${goldGradId})`} stroke="#FFFFFF" strokeWidth="1.6" />
            <path
              d="M40.3 43.1 L42.5 45.3 L46.9 40.7"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        );
    }
  };

  const renderGlyphDefs = () => (
    <defs>
      <linearGradient id={goldGradId} x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#FEF08A" />
        <stop offset="50%" stopColor="#F59E0B" />
        <stop offset="100%" stopColor="#D97706" />
      </linearGradient>
    </defs>
  );

  return (
    <svg
      width={size}
      height={size}
      viewBox={variant === 'glyph' ? '6 6 52 52' : '0 0 64 64'}
      fill="none"
      className={`program-emblem is-${programId} ${variant === 'glyph' ? 'is-glyph' : ''} ${className}`.trim()}
      aria-hidden="true"
    >
      {variant === 'glyph' ? renderGlyphDefs() : renderPaletteAndBackground()}
      {renderGlyph()}
    </svg>
  );
};

export default ProgramEmblem;
