import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { LandingHub } from './platform/LandingHub';

const DrinkingGamePage = lazy(() =>
  import('./games/drinking/DrinkingGamePage').then((m) => ({
    default: m.DrinkingGamePage,
  }))
);

const ScavengerHuntPage = lazy(() =>
  import('./games/scavenger/ScavengerHuntPage').then((m) => ({
    default: m.ScavengerHuntPage,
  }))
);

function LoadingScreen() {
  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <div className="pixel-panel px-6 py-5 font-display text-xs text-[var(--pixel-cyan)] pixel-blink">
        Loading...
      </div>
    </div>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <Suspense fallback={<LoadingScreen />}>
        <Routes>
          <Route path="/" element={<LandingHub />} />
          <Route path="/drinking" element={<DrinkingGamePage />} />
          <Route path="/scavenger" element={<ScavengerHuntPage />} />
          <Route path="/scavenger/join/:code" element={<ScavengerHuntPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
