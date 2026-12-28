/** V20-01: intended access boundaries. This inventory does not grant access.
 * Fastify registers HEAD for GET, including both static wildcards. */
export const routes = {
  shell: ['GET /*'],
  public: ['GET /api/health', 'GET /api/session', 'POST /api/login', 'POST /api/invitations/accept',
    'POST /api/recovery/complete','GET /api/steam/link/return'],
  session: ['POST /api/logout','POST /api/me/password','POST /api/me/backup'],
  member: [
    'GET /api/version', 'GET /api/console-models',
    'GET /api/metadata/search', 'GET /api/metadata/games/:rawgId',
    'GET /api/igdb/games', 'GET /api/igdb/platform-logos',
    'GET /api/import/status', 'POST /api/import/photo',
  ],
  admin: ['GET /api/admin/users','PATCH /api/admin/users/:id','POST /api/admin/users/:id/recovery',
    'POST /api/admin/invitations','DELETE /api/admin/invitations/:id',...['rawg', 'igdb'].flatMap(service => [
    'GET /api/settings/' + service, 'PUT /api/settings/' + service, 'DELETE /api/settings/' + service,
  ])],
  collection: [
    'POST /api/steam/link/start', 'POST /api/steam/link/confirm',
    ...['games', 'consoles'].flatMap(kind => [
      'GET /api/' + kind, 'POST /api/' + kind, 'GET /api/' + kind + '/:id',
      'PATCH /api/' + kind + '/:id', 'DELETE /api/' + kind + '/:id',
      'GET /api/' + kind + '/:id/igdb-suggestion',
    ]),
    'GET /api/platforms', 'GET /api/consoles/model-suggestions',
    'POST /api/games/:id/refresh-metadata', 'POST /api/games/:id/rawg-link',
    'GET /api/virtual/stats', 'GET /api/virtual/library',
    'GET /api/steam/progress', 'GET /api/steam/settings', 'PUT /api/steam/settings',
    'DELETE /api/steam/key', 'POST /api/steam/pause', 'GET /api/steam/library', 'POST /api/steam/preview',
    'DELETE /api/steam/preview/:token', 'POST /api/steam/games/:id/matches',
    'POST /api/steam/matches', 'POST /api/steam/import', 'POST /api/steam/retry',
    'DELETE /api/steam/exclusions/:id', 'PATCH /api/steam/games/:id', 'DELETE /api/steam/games/:id',
  ],
  media: [
    'GET /media/:context/:name', 'POST /api/games/:id/igdb-cover', 'POST /api/consoles/:id/igdb-logo',
    'DELETE /api/consoles/:id/image',
    ...['/api/games/:id/cover', '/api/consoles/:id/photo',
      ...['front', 'back', 'contents'].map(slot => '/api/games/:id/photos/' + slot),
    ].flatMap(url => ['POST ' + url, 'DELETE ' + url]),
  ],
};

export type Scope = keyof typeof routes;
const index = new Map<string, Scope>();
for (const scope of Object.keys(routes) as Scope[]) {
  for (const key of routes[scope]) {
    if (index.has(key)) throw new Error('Duplicate Atlas route policy: ' + key);
    index.set(key, scope);
  }
}

export function scopeFor(method: string, url: string): Scope {
  const key = (method === 'HEAD' ? 'GET' : method) + ' ' + url;
  const scope = index.get(key);
  if (!scope) throw new Error('Missing Atlas route policy: ' + key);
  return scope;
}

/** Target wire contract for V20-05. contextId is public and cannot authenticate a request. */
export type SessionV20 =
  | { protocol: 20; authenticated: false }
  | { protocol: 20; authenticated: true; contextId: string; csrfToken: string; validation: boolean;
      user: { id: string; name: string; role: 'admin' | 'member' }; collectionId: string };
