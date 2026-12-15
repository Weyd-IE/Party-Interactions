import { type ReactNode } from 'react';
import { Link } from 'react-router-dom';

interface TopBarProps {
  title: string;
  onHelpClick?: () => void;
  rightSlot?: ReactNode;
}

export function TopBar({ title, onHelpClick, rightSlot }: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 bg-[var(--bg-surface)]/95 border-b-4 border-[var(--pixel-gray-dark)] px-3 py-3">
      <div className="max-w-4xl mx-auto flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <Link to="/" className="pixel-btn pixel-btn--ghost pixel-btn--sm">
            &lt; Games
          </Link>
          <span className="font-display text-xs sm:text-sm text-[var(--accent-primary)] tracking-wider">
            {title}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {rightSlot}
          {onHelpClick && (
            <button
              type="button"
              onClick={onHelpClick}
              className="pixel-btn pixel-btn--warning pixel-btn--sm"
              aria-label="How to play"
            >
              ?
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
