const A = 'http://localhost:18115'; const ok = (n, c, d='') => console.log(c ? 'PASS' : 'FAIL', n, c ? '' : d);
const j = (p, m, b) => fetch(A + p, { method: m, headers: b ? { 'content-type': 'application/json' } : {}, body: b && JSON.stringify(b) });
let r = await j('/api/games', 'POST', { title: 'Fake CRUD', platform: 'NES', status: 'owned' }); const g = await r.json(); ok('add 201', r.status === 201);
r = await j(`/api/games/${g.id}`, 'PATCH', { status: 'playing', rating: 7, notes: 'fake note' }); const u = await r.json(); ok('edit status/rating', u.status === 'playing' && u.rating === 7 && u.title === 'Fake CRUD');
ok('rating 11 refused', (await j(`/api/games/${g.id}`, 'PATCH', { rating: 11 })).status === 400);
const fd = new FormData(); fd.append('file', new Blob([Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64')], { type: 'image/png' }), 'c.png');
r = await fetch(`${A}/api/games/${g.id}/cover`, { method: 'POST', body: fd }); const c = await r.json(); ok('cover upload', r.status === 200 && c.coverSource === 'upload', r.status + JSON.stringify(c));
ok('refresh with RAWG off 503', (await j(`/api/games/${g.id}/refresh-metadata`, 'POST')).status === 503);
const { execSync } = await import('node:child_process'); execSync('docker restart qa115');
for (let i = 0; i < 60; i++) { try { if ((await j('/api/health', 'GET')).ok) break; } catch {} await new Promise(s => setTimeout(s, 500)); }
const k = await (await j(`/api/games/${g.id}`, 'GET')).json(); ok('data survives restart', k.rating === 7 && k.coverUrl === c.coverUrl);
ok('cover served', (await j(c.coverUrl, 'GET')).status === 200);
ok('delete 204', (await j(`/api/games/${g.id}`, 'DELETE')).status === 204);
ok('cover gone', (await j(c.coverUrl, 'GET')).status === 404);
