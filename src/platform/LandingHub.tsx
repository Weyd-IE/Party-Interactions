import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { GAMES, type GameDefinition } from './gameRegistry';

function PixelIcon({ type }: { type: GameDefinition['icon'] }) {
  if (type === 'goblet') {
    return (
      <svg
        viewBox="0 0 16 16"
        className="w-12 h-12 pixelated"
        aria-hidden="true"
      >
        <rect x="3" y="2" width="10" height="2" fill="#fcbf00" />
        <rect x="4" y="4" width="8" height="3" fill="#ff6b9d" />
        <rect x="5" y="7" width="6" height="2" fill="#c800c8" />
        <rect x="7" y="9" width="2" height="3" fill="#fcbf00" />
        <rect x="4" y="12" width="8" height="2" fill="#fcbf00" />
        <rect x="5" y="4" width="2" height="2" fill="#fcfcfc" />
      </svg>
    );
  }
  return (
    <svg
      viewBox="0 0 16 16"
      className="w-12 h-12 pixelated"
      aria-hidden="true"
    >
      <rect x="5" y="3" width="6" height="2" fill="#00d4ff" />
      <rect x="2" y="5" width="12" height="8" fill="#16213e" />
      <rect x="2" y="5" width="12" height="1" fill="#00d4ff" />
      <rect x="2" y="12" width="12" height="1" fill="#00d4ff" />
      <rect x="6" y="7" width="4" height="4" fill="#fcbf00" />
      <rect x="7" y="8" width="2" height="2" fill="#0f0f0f" />
      <rect x="11" y="6" width="2" height="1" fill="#7cfc00" />
    </svg>
  );
}

export function LandingHub() {
  useEffect(() => {
    document.title = 'Party-Fun';
  }, []);

  return (
    <div className="min-h-screen px-4 py-8 sm:py-12">
      <div className="max-w-4xl mx-auto">
        <header className="pixel-panel px-6 py-10 mb-10 text-center">
          <h1
            className="font-display text-2xl sm:text-4xl text-[var(--pixel-cyan)] tracking-widest mb-4"
            style={{
              textShadow: '4px 4px 0 var(--pixel-blue), 8px 8px 0 var(--pixel-navy)',
            }}
          >
            Party-Fun
          </h1>
          <p className="font-body text-xl sm:text-2xl text-[var(--text-secondary)] max-w-xl mx-auto">
            A collection of party games you can play with friends in your browser.
          </p>
        </header>

        <section aria-label="Available games">
          <div className="flex items-center gap-3 mb-6 pb-2 border-b-4 border-[var(--pixel-gray-dark)]">
            <span className="font-display text-sm text-[var(--pixel-cyan)] pixel-blink">
              &gt;
            </span>
            <h2 className="font-display text-xs sm:text-sm text-[var(--pixel-yellow)]">
              Games
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {GAMES.map((game) => {
              const isPlayable = game.status === 'playable';
              return (
                <article
                  key={game.id}
                  className={`pixel-card p-5 flex flex-col justify-between ${
                    isPlayable ? 'pixel-card-interactive' : 'opacity-80'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-4 pb-3 mb-4 border-b-4 border-dashed border-[var(--pixel-gray-dark)]">
                      <div>
                        <h3
                          className="font-display text-sm sm:text-base mb-2"
                          style={{ color: game.accentColor }}
                        >
                          {game.title}
                        </h3>
                        <div className="flex flex-wrap gap-2">
                          <span className="pixel-badge bg-[var(--pixel-blue)] text-[var(--pixel-white)]">
                            {game.playersBadge}
                          </span>
                          <span
                            className={`pixel-badge ${
                              isPlayable
                                ? 'bg-[var(--pixel-green)] text-[var(--pixel-white)]'
                                : 'bg-[var(--pixel-yellow)] text-[var(--pixel-black)]'
                            }`}
                          >
                            {game.modeBadge}
                          </span>
                        </div>
                      </div>
                      <div className="bg-[var(--pixel-black)] border-4 border-[var(--pixel-gray-dark)] p-2 shrink-0">
                        <PixelIcon type={game.icon} />
                      </div>
                    </div>

                    <p className="font-body text-xl text-[var(--text-secondary)] mb-6">
                      {game.tagline}
                    </p>
                  </div>

                  <div className="pt-3 border-t-4 border-dashed border-[var(--pixel-gray-dark)] flex justify-end">
                    {isPlayable ? (
                      <Link
                        to={game.path}
                        className="pixel-btn pixel-btn--primary w-full sm:w-auto"
                      >
                        Play
                      </Link>
                    ) : (
                      <button
                        type="button"
                        disabled
                        className="pixel-btn w-full sm:w-auto"
                      >
                        Coming soon
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
