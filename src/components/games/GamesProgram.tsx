import React, { useState } from 'react';
import { Gamepad2, Grid3X3 } from 'lucide-react';
import { ConnectFourGame } from './ConnectFourGame';

export type AcademyGameId = 'connect4';

interface GamesProgramProps {
  isActive: boolean;
}

interface GameCatalogItem {
  id: AcademyGameId;
  title: string;
  subtitle: string;
}

const GAMES_CATALOG: ReadonlyArray<GameCatalogItem> = [
  {
    id: 'connect4',
    title: 'أربعة في صف',
    subtitle: 'تحدي الذكاء والتركيز — ٤ أقراص متتالية',
  },
];

export const GamesProgram: React.FC<GamesProgramProps> = ({ isActive }) => {
  const [selectedGame, setSelectedGame] = useState<AcademyGameId>('connect4');

  return (
    <main className="games-program-shell" aria-label="قسم الألعاب التعليمية">
      {GAMES_CATALOG.length > 1 && (
        <div className="games-switcher-strip" role="tablist" aria-label="الألعاب المتاحة">
          <div className="games-strip-heading">
            <Gamepad2 className="w-4 h-4 shrink-0 text-indigo-600 dark:text-indigo-300" aria-hidden="true" />
            <span>مكتبة الألعاب</span>
          </div>

          <div className="games-tabs-row">
            {GAMES_CATALOG.map((game) => {
              const active = selectedGame === game.id;
              return (
                <button
                  key={game.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  className={`games-catalog-tab ${active ? 'is-active' : ''}`}
                  onClick={() => setSelectedGame(game.id)}
                >
                  <Grid3X3 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{game.title}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {selectedGame === 'connect4' && <ConnectFourGame isActive={isActive} />}
    </main>
  );
};

export default GamesProgram;
