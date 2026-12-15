import { describe, expect, it, vi } from 'vitest';

vi.mock('cloudflare:workers', () => ({
  DurableObject: class {},
}));

import worker, { type Env } from './index';
import { MAX_PHOTO_BYTES } from './roomEngine';

function makeEnv(stubFetch: (req: Request) => Promise<Response> | Response): Env {
  return {
    ALLOWED_ORIGIN: 'https://party-fun-mu.vercel.app,http://localhost:5173',
    SCAVENGER_ROOM: {
      getByName: () => ({ fetch: stubFetch }),
    } as unknown as Env['SCAVENGER_ROOM'],
  };
}

describe('Worker HTTP router', () => {
  it('blocks external calls to internal /init route and sets Vary: Origin on CORS', async () => {
    const stubFetch = vi.fn(() => Response.json({ ok: true }));
    const env = makeEnv(stubFetch);

    const res = await worker.fetch(
      new Request('https://api.example/api/rooms/ABCD/init', {
        method: 'POST',
        headers: { Origin: 'http://localhost:5173' },
        body: JSON.stringify({ roomCode: 'HACK', displayName: 'Alice' }),
      }),
      env
    );

    expect(res.status).toBe(404);
    expect(stubFetch).not.toHaveBeenCalled();
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('http://localhost:5173');
    expect(res.headers.get('Vary')).toBe('Origin');
  });

  it('rejects oversized photo uploads early via Content-Length and rate-limits room creation', async () => {
    const stubFetch = vi.fn(() => Response.json({ ok: true }));
    const env = makeEnv(stubFetch);

    const bigPhoto = await worker.fetch(
      new Request('https://api.example/api/rooms/ABCD/photos', {
        method: 'POST',
        headers: { 'Content-Length': String(MAX_PHOTO_BYTES + 1) },
      }),
      env
    );
    expect(bigPhoto.status).toBe(413);
    expect(stubFetch).not.toHaveBeenCalled();

    // 11th create from the same IP within 1 minute hits 429
    let lastStatus = 200;
    for (let i = 0; i < 11; i++) {
      const res = await worker.fetch(
        new Request('https://api.example/api/rooms', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'CF-Connecting-IP': '203.0.113.9',
          },
          body: JSON.stringify({ displayName: 'Host' }),
        }),
        env
      );
      lastStatus = res.status;
    }
    expect(lastStatus).toBe(429);
  });
});
