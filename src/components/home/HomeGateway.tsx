import React from 'react';
import { ArrowLeft } from 'lucide-react';
import {
  PROGRAM_CATALOG,
  PROGRAM_CATEGORIES,
  type AcademyProgramView,
  type ProgramCategoryId,
} from '../../data/programCatalog';
import { prefetchProgram } from '../../utils/programPrefetch';
import { ProgramEmblem } from '../ProgramEmblem';

export type { AcademyProgramView } from '../../data/programCatalog';

interface HomeGatewayProps {
  onNavigate: (view: AcademyProgramView) => void;
  onPrewarmView?: (view: AcademyProgramView) => void;
  resetSignal?: number;
}

const BAND_GRID_CLASS: Record<ProgramCategoryId, string> = {
  learning: 'is-cols-4',
  spaces: 'is-cols-2',
  management: 'is-cols-3',
};

export const HomeGateway: React.FC<HomeGatewayProps> = ({
  onNavigate,
  onPrewarmView,
}) => {
  const prewarmCard = (view: AcademyProgramView) => {
    prefetchProgram(view);
    onPrewarmView?.(view);
  };

  const renderBand = (categoryId: ProgramCategoryId) => {
    const category = PROGRAM_CATEGORIES.find((c) => c.id === categoryId);
    const items = PROGRAM_CATALOG.filter((item) => item.category === categoryId);
    if (!category || items.length === 0) return null;

    return (
      <section
        key={category.id}
        id={`gateway-portal-${category.id}`}
        className="home-band"
        aria-labelledby={`band-title-${category.id}`}
      >
        <header className="home-band-header">
          <h2 id={`band-title-${category.id}`} className="home-band-title">
            {category.label}
          </h2>
        </header>

        <div className={`home-band-grid ${BAND_GRID_CLASS[category.id]}`}>
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              id={item.cardDomId}
              title={item.description}
              aria-label={`${item.label} — ${item.description}`}
              className={`home-card ${item.cardThemeClass} is-emblem-poster-card`}
              onMouseEnter={() => prewarmCard(item.id)}
              onFocus={() => prewarmCard(item.id)}
              onPointerDown={() => prewarmCard(item.id)}
              onClick={() => onNavigate(item.id)}
            >
              <div className="home-card-emblem-stage" aria-hidden="true">
                <ProgramEmblem programId={item.id} size={102} variant="glyph" />
              </div>

              <div className="home-card-title-bar">
                <span className="home-card-title">{item.label}</span>
                <ArrowLeft
                  className="home-card-arrow"
                  strokeWidth={2.2}
                  aria-hidden="true"
                />
              </div>
            </button>
          ))}
        </div>
      </section>
    );
  };

  return (
    <main id="platform-home">
      <header className="home-hero">
        <h1 className="home-hero-title">اختر البرنامج للبدء</h1>
      </header>

      <div className="home-bands-stack">
        {renderBand('learning')}

        <div className="home-secondary-bands-row">
          {renderBand('spaces')}
          {renderBand('management')}
        </div>
      </div>
    </main>
  );
};

export default HomeGateway;
