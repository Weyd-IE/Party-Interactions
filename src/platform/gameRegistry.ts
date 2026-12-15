export interface GameDefinition {
  id: string;
  title: string;
  tagline: string;
  path: string;
  playersBadge: string;
  modeBadge: string;
  accentColor: string;
  status: 'playable' | 'coming_soon';
  icon: 'goblet' | 'camera';
}

export const GAMES: GameDefinition[] = [
  {
    id: 'drinking',
    title: 'Drinking Games',
    tagline:
      'Play on one device with prewritten questions, dares, and instructions. Includes Punishment and Relation modes, plus a non-alcoholic option.',
    path: '/drinking',
    playersBadge: '1 device',
    modeBadge: 'Available',
    accentColor: 'var(--pixel-pink)',
    status: 'playable',
    icon: 'goblet',
  },
  {
    id: 'scavenger',
    title: 'Scavenger Hunt',
    tagline:
      'Create a lobby, invite players with a room code or QR code, and compete to find and photograph requested items before time runs out.',
    path: '/scavenger',
    playersBadge: '2-16 players',
    modeBadge: 'Available',
    accentColor: 'var(--pixel-cyan)',
    status: 'playable',
    icon: 'camera',
  },
];
