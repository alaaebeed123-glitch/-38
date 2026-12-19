import React from 'react';

interface SafaraLogoProps {
  className?: string;
  size?: 'sm' | 'md' | 'lg';
  showTagline?: boolean;
  taglineText?: string;
  showBadge?: boolean;
  interactive?: boolean;
  instanceId?: string;
}

/**
 * SafaraLogo - الشعار الرسمي المتكامل لمنصة "تِلَاوَتِهِ"
 * مبني بالكامل على طراز الخط الكوفي الحديث الفاخر (Modern Neo-Kufic Architecture):
 * 1. حروف عربية حقيقية صلبة وواضحة (Zain / Kufam Display 900) بلون أبيض ناصع.
 * 2. حركات تشكيل مسطحة (Matte Gold) موزعة بنسب بصرية متناسقة فوق وتحت الحروف.
 * 3. أيقونة المصحف الشريف الكوفية باللون الأبيض النقي.
 */
export const SafaraLogo: React.FC<SafaraLogoProps> = ({
  className = '',
  size = 'md',
  showTagline = false,
  taglineText = 'الَّذِينَ آتَيْنَاهُمُ الْكِتَابَ يَتْلُونَهُ حَقَّ تِلَاوَتِهِ',
  showBadge = false,
  interactive = true,
  instanceId = 'safara-header-brand-logo',
}) => {
  return (
    <div
      className={`safara-brand-container size-${size} ${interactive ? 'is-interactive' : ''} ${className}`}
      id={instanceId}
      title="منصة تِلَاوَتِهِ التعليمية"
      dir="rtl"
    >
      <div className="safara-brand-inner">
        {/* 1. Kufic Open Book Vector Icon in Pure, Minimalist White */}
        <div className="safara-book-symbol" aria-hidden="true">
          <svg
            viewBox="0 0 96 60"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="safara-book-svg-element"
          >
            {/* Outer Book Geometry */}
            <path
              d="M 48 11 
                 C 33 3, 17 5, 7 11 
                 C 4.5 12.5, 4 15.2, 4 18.5 
                 L 4 49.5 
                 C 4 52.8, 6.5 55, 9.5 53.5 
                 C 19.5 48.5, 33 47, 48 52 
                 C 63 47, 76.5 48.5, 86.5 53.5 
                 C 89.5 55, 92 52.8, 92 49.5 
                 L 92 18.5 
                 C 92 15.2, 91.5 12.5, 89 11 
                 C 79 5, 63 3, 48 11 Z"
              stroke="#FFFFFF"
              strokeWidth="6.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="rgba(255, 255, 255, 0.1)"
            />
            {/* Book Spine */}
            <path
              d="M 48 11 L 48 52"
              stroke="#FFFFFF"
              strokeWidth="5.2"
              strokeLinecap="round"
            />
          </svg>
        </div>

        {/* 2. Arabic Brand Words */}
        <div className="safara-brand-column">
          <div className="safara-brand-words" aria-label="تِلَاوَتِهِ">
            {/* Word: تِلَاوَتِهِ */}
            <div className="safara-word-unit word-unit-tilawatihi">
              <span className="safara-tashkeel-layer" aria-hidden="true">تِلَاوَتِهِ</span>
              <span className="safara-main-letters">تلاوته</span>
            </div>

            {/* Optional Verified Quality Badge */}
            {showBadge && (
              <span className="safara-brand-badge" title="الإصدار الرسمي المعتمد">
                الْمُعْتَمَدَة
              </span>
            )}
          </div>

          {/* 3. Sub-brand Tagline (if enabled) */}
          {showTagline && (
            <div className="safara-brand-tagline" aria-hidden="true">
              <span className="tagline-bullet">✦</span>
              <span className="tagline-text">{taglineText}</span>
              <span className="tagline-bullet">✦</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export const SafaraTypographyLogo = SafaraLogo;
export const TalaqaTypographyLogo = SafaraLogo;
export default SafaraLogo;
