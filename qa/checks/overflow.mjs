// Nothing scrolls sideways: long free text (ROM-135 widen.mjs and picked.mjs; fixed by ROM-136 and ROM-137),
// filter bar and menus at every width (ROM-115 extra.mjs), long filter chips (ROM-135 checks.mjs), dialog tabs (ROM-106 tabs.mjs).
import { APP, add, expect, go, listbox, openAdd, overflow, page, record, reset, section, seedLibrary, trigger } from '../lib.mjs';

const NOSPACE = 'ExtraordinarilyLongGenreNameThatDescribesARoguelikeDeckbuilding';
const LONGP = 'SomeVeryObscureHomebrewConsoleWithoutAnySpacesInItsName2000';
const VALUES = {
  'listed platform': { platform: 'Switch' },
  'legacy platform with spaces': { platform: 'Sega Mega Drive / Genesis (Japan import)' },
  'legacy platform, one long word': { platform: LONGP },
  'long title with spaces': { platform: 'Switch', title: 'The Legend of Zelda Tears of the Kingdom Collectors Edition With A Long Subtitle' },
  'long title, one word': { platform: 'Switch', title: 'Supercalifragilisticexpialidociousextraordinarilyunbreakabletitle' },
  'long genre, one word': { platform: 'Switch', genres: [NOSPACE] },
};
const fits = (name, get) => expect(name, get, (v) => v <= 0, 2000);
const dialogScroll = (d) => d.evaluate((x) => { const b = x.querySelector('.modal-body'); return Math.max(b.scrollWidth - b.clientWidth, x.scrollWidth - x.clientWidth, document.documentElement.scrollWidth - innerWidth); });

export default async function overflowChecks() {
  for (const [what, value] of Object.entries(VALUES)) await section(what, async () => {
    // One result per value: it passes only if every status, width and page fits.
    const wide = [];
    for (const [status, progress] of [['owned', null], ['owned', 'completed-100'], ['wishlist', null]]) {
      await reset(APP);
      const g = await add(APP, { title: 'QA', status, progress, ...value });
      const home = status === 'wishlist' ? '/wishlist' : '/';
      for (const w of [390, 320]) {
        const p = await page({ w, h: 844, url: home });
        for (const url of [home, `${home}?game=${g.id}`, '/stats']) {
          await go(p, APP + url);
          const v = await overflow(p);
          if (v > 0) wide.push(`${status} ${url} at ${w}: +${v}px`);
        }
        await p.context().close();
      }
    }
    record(`pages fit 320 and 390 px: ${what}`, wide.length === 0, wide.join('; '));
  });
  await reset(APP);
  for (const w of [320, 390, 1280]) await section(`add dialog ${w}`, async () => {
    const p = await page({ w, h: 800 });
    let d;
    for (const [what, i] of [['long title with spaces', 0], ['long title, one word', 1], ['40 x W', 2], ['normal title', 4]]) {
      await go(p, `${APP}/`);
      d = await openAdd(p);
      await d.getByRole('tab', { name: 'Search RAWG' }).click(); await d.getByLabel('Search game database').fill('zelda'); await d.locator('.meta-result').nth(9).waitFor();
      await fits(`Add dialog results fit ${w} px (before picking ${what})`, () => dialogScroll(d));
      await d.locator('.meta-result').nth(i).click(); await d.getByRole('button', { name: 'Add to collection' }).waitFor();
      await fits(`Add dialog with a picked game fits ${w} px: ${what}`, () => dialogScroll(d));
    }
    await go(p, `${APP}/`);
    d = await openAdd(p);
    for (const name of ['From photo', 'Search RAWG', 'Manual entry']) {
      await d.getByRole('tab', { name: new RegExp(name) }).click();
      await fits(`Add dialog tab "${name}" fits ${w} px`, () => dialogScroll(d));
    }
    await expect(`Add dialog tab labels are not clipped at ${w} px`, () => d.getByRole('tab').evaluateAll((l) => l.filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent.trim())), (l) => l.length === 0, 2000);
  });
  await section('long filter chips', async () => {
    await reset(APP);
    await add(APP, { title: 'QA Genre', platform: 'Switch', status: 'owned', progress: 'playing', genres: [NOSPACE] });
    await add(APP, { title: 'QA Legacy', platform: LONGP, status: 'owned' });
    for (const w of [320, 390]) {
      const p = await page({ w, h: 844, url: `/?status=completed&platform=${LONGP}&genre=${NOSPACE}` });
      await fits(`long filter chips fit ${w} px`, () => overflow(p));
      await p.locator('.fbar button', { hasText: 'Filters' }).click();
      const sheet = p.getByRole('dialog'); await sheet.waitFor();
      await fits(`filter sheet with long values fits ${w} px`, () => sheet.evaluate((x) => [...x.querySelectorAll('.chip')].filter((e) => e.offsetWidth && e.getBoundingClientRect().right > x.getBoundingClientRect().right + 0.5).length));
      await p.context().close();
    }
  });
  await section('filter bar', async () => {
    await seedLibrary(APP);
    const many = '/?status=unset,playing,completed&platform=Game+Boy+Advance&genre=Adventure,Massively+Multiplayer,Strategy,Sports';
    for (const theme of ['light', 'dark']) for (const w of [320, 390, 761, 860, 861, 1100, 1101, 1280]) {
      const bad = [];
      for (const url of ['/', many, '/?view=list']) {
        const p = await page({ w, h: 844, theme, url });
        const v = await overflow(p);
        if (v > 0) bad.push(`${url}: page +${v}px`);
        if (w > 760 && url !== '/?view=list') for (const n of ['Status', 'Platform', 'Genre', 'Sort by']) {
          await trigger(p, new RegExp(n === 'Sort by' ? n : `^${n}`)).click();
          await listbox(p, n).waitFor();
          const r = await (n === 'Sort by' ? p.locator('.sort-pop .menu') : listbox(p, n)).boundingBox();
          if (r.x < 0 || r.x + r.width > w || (await overflow(p)) > 0) bad.push(`${url}: ${n} menu ${Math.round(r.x)}..${Math.round(r.x + r.width)}`);
          await p.keyboard.press('Escape'); await listbox(p, n).waitFor({ state: 'hidden' });
        }
        await p.context().close();
      }
      record(`collection and filter menus fit ${w} px, ${theme}`, bad.length === 0, bad.join('; '));
    }
  });
}
