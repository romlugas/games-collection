// Add / edit / delete, status, rating, cover upload (from ROM-115 crud.mjs, ROM-106 run.mjs, ROM-135 checks.mjs).
import { APP, OFF, PNG, add, api, equals, expect, go, openAdd, page, record, reset, section, titles } from '../lib.mjs';

const coverForm = () => { const f = new FormData(); f.append('file', new Blob([PNG], { type: 'image/png' }), 'c.png'); return f; };

export default async function crud() {
  await reset(APP);
  await reset(OFF);
  await section('api', async () => {
    const created = await api(APP, '/api/games', { method: 'POST', body: { title: 'Fake CRUD', platform: 'NES', status: 'owned', rawgId: 103 } });
    record('add returns 201', created.status === 201, created.status);
    const id = created.data.id;
    const edited = (await api(APP, `/api/games/${id}`, { method: 'PATCH', body: { progress: 'playing', rating: 7, notes: 'fake note' } })).data;
    record('edit keeps the title, saves status and rating', edited.status === 'owned' && edited.progress === 'playing' && edited.rating === 7 && edited.title === 'Fake CRUD', edited);
    await equals('rating 11 is refused', async () => (await api(APP, `/api/games/${id}`, { method: 'PATCH', body: { rating: 11 } })).status, 400);
    const refreshed = await api(APP, `/api/games/${id}/refresh-metadata`, { method: 'POST' });
    record('metadata refresh sets a RAWG cover', refreshed.status === 200 && refreshed.data.coverSource === 'rawg', refreshed.data);
    const up = await api(APP, `/api/games/${id}/cover`, { method: 'POST', form: coverForm() });
    record('cover upload', up.status === 200 && up.data.coverSource === 'upload', up.data);
    const again = await api(APP, `/api/games/${id}/refresh-metadata`, { method: 'POST' });
    record('metadata refresh never overwrites an uploaded cover', again.status === 200 && again.data.coverSource === 'upload' && again.data.coverUrl === up.data.coverUrl, again.data);
    await equals('cover is served', async () => (await api(APP, up.data.coverUrl)).status, 200);
    await equals('delete returns 204', async () => (await api(APP, `/api/games/${id}`, { method: 'DELETE' })).status, 204);
    await equals('cover is gone after delete', async () => (await api(APP, up.data.coverUrl)).status, 404);
  });
  await section('rawg off', async () => {
    const g = await add(OFF, { title: 'Fake Off', platform: 'PC', status: 'owned' });
    await equals('RAWG off: health says metadata is disabled', async () => (await api(OFF, '/api/health')).data.metadataEnabled, false);
    await equals('RAWG off: search answers 503', async () => (await api(OFF, '/api/metadata/search?q=zelda')).status, 503);
    const p = await page({ base: OFF });
    const d = await openAdd(p);
    await equals('RAWG off: the search tab is disabled', () => d.getByRole('tab', { name: 'Search RAWG' }).getAttribute('aria-disabled'), 'true');
    await equals('RAWG off: the game is still listed', () => titles(p), [g.title]);
  });
  await section('ui', async () => {
    await reset(APP);
    const p = await page();
    const d = await openAdd(p);
    await d.getByRole('tab', { name: 'Manual entry' }).click();
    await d.getByLabel(/^title/i).first().fill('Typed By Hand');
    await d.getByLabel(/^platform/i).first().selectOption({ index: 1 });
    await d.getByRole('button', { name: 'Add to collection' }).click();
    await equals('manual add shows the game', () => titles(p), ['Typed By Hand']);
    const id = (await api(APP, '/api/games')).data.items[0].id;
    await go(p, `${APP}/?game=${id}`);
    await p.getByRole('button', { name: /^edit/i }).filter({ visible: true }).first().click();
    const edit = p.getByRole('dialog').last();
    await edit.getByLabel(/^title/i).first().fill('Renamed By Hand');
    await edit.getByRole('button', { name: 'Save changes' }).click();
    await equals('edit saves the title', async () => (await api(APP, `/api/games/${id}`)).data.title, 'Renamed By Hand');
    await go(p, `${APP}/?game=${id}`);
    const before = (await api(APP, `/api/games/${id}`)).data.progress;
    await p.getByRole('combobox', { name: 'Status' }).selectOption('playing');
    await expect('the status selector changes the status', async () => (await api(APP, `/api/games/${id}`)).data.progress, (s) => s !== before);
    await p.getByRole('button', { name: 'Manage game' }).click();
    await p.getByRole('menuitem', { name: 'Delete' }).click();
    await p.locator('[role=alertdialog],[role=dialog]').last().locator('.btn-danger').click();
    await equals('delete after confirmation removes the game', async () => (await api(APP, '/api/games')).data.total, 0);
  });
}
