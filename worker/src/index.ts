import { generateRoomCode, MAX_PHOTO_BYTES } from './roomEngine';
import { ScavengerRoom } from './ScavengerRoom';

export { ScavengerRoom };

export interface Env {
  SCAVENGER_ROOM: DurableObjectNamespace<ScavengerRoom>;
  ALLOWED_ORIGIN?: string;
}

function corsHeaders(request: Request, env: Env): Record<string, string> {
  const configured = (env.ALLOWED_ORIGIN ?? '*').split(',').map((s) => s.trim());
  const reqOrigin = request.headers.get('Origin') ?? '';
  const allowOrigin = configured.includes('*')
    ? '*'
    : configured.includes(reqOrigin)
      ? reqOrigin
      : configured[0] ?? '*';

  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  };
}

function withCors(response: Response, request: Request, env: Env): Response {
  const headers = new Headers(response.headers);
  for (const [k, v] of Object.entries(corsHeaders(request, env))) {
    headers.set(k, v);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(request, env) });
    }

    const url = new URL(request.url);
    const { pathname } = url;

    // Health check
    if (pathname === '/api/health') {
      return withCors(Response.json({ ok: true }), request, env);
    }

    // Create a new lobby
    if (request.method === 'POST' && pathname === '/api/rooms') {
      let body: { displayName?: string };
      try {
        body = (await request.json()) as { displayName?: string };
      } catch {
        return withCors(
          Response.json({ error: 'Invalid request body.' }, { status: 400 }),
          request,
          env
        );
      }

      // Retry up to 5 times in the rare event of a room code collision
      for (let attempt = 0; attempt < 5; attempt++) {
        const roomCode = generateRoomCode();
        const stub = env.SCAVENGER_ROOM.getByName(roomCode);
        const res = await stub.fetch('https://room.internal/init', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ roomCode, displayName: body.displayName ?? '' }),
        });
        if (res.status !== 409) {
          return withCors(res, request, env);
        }
      }
      return withCors(
        Response.json({ error: 'Could not create a room. Please try again.' }, { status: 503 }),
        request,
        env
      );
    }

    // Room-scoped routes: /api/rooms/:code/...
    const match = pathname.match(/^\/api\/rooms\/([A-Z2-9]{4})(\/.*)$/);
    if (!match) {
      return withCors(Response.json({ error: 'Not found.' }, { status: 404 }), request, env);
    }

    const roomCode = match[1];
    const subPath = match[2];
    const stub = env.SCAVENGER_ROOM.getByName(roomCode);

    // WebSocket upgrade passes directly through without wrapping Response
    if (subPath === '/ws' && request.headers.get('Upgrade') === 'websocket') {
      return stub.fetch(request);
    }

    // Hard body size guard before forwarding photo uploads to the Durable Object
    if (request.method === 'POST' && subPath === '/photos') {
      const contentLength = Number(request.headers.get('Content-Length') ?? '0');
      if (contentLength > MAX_PHOTO_BYTES) {
        return withCors(
          Response.json({ error: 'Photo must be under 400 KB.' }, { status: 413 }),
          request,
          env
        );
      }
    }

    const res = await stub.fetch(request);
    return withCors(res, request, env);
  },
};
