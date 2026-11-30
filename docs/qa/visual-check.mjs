import { chromium } from 'playwright';
const base = process.env.BASE || 'http://localhost:18091';
const b = await chromium.launch();
const out = process.argv[2] || '/tmp/qa-shots';
for (const theme of ['light','dark']) for (const [w,h] of [[390,844],[1280,900]]) {
  const ctx = await b.newContext({ viewport:{width:w,height:h}, colorScheme: theme });
  await ctx.addInitScript(t => localStorage.setItem('gc-theme', t), theme);
  const p = await ctx.newPage();
  const tag = `${theme}-${w}`;
  const snap = async n => { await p.screenshot({ path:`${out}/${tag}-${n}.png`, fullPage:false });
    const ov = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth); if (ov) console.log('H-SCROLL', tag, n); };
  const ids={'Fake Manual Quest':Number(process.env.MANUAL_ID||2),'Fake RAWG Game':Number(process.env.RAWG_ID||1),'Fake PC Game':Number(process.env.PC_ID||4)}; const open = async (name) => { await p.goto(base+'/?game='+ids[name]); await p.waitForTimeout(600); };
  await p.goto(base+'/'); await p.waitForTimeout(500); await snap('collection');
  // add dialog
  const add = p.getByRole('button',{name:/add/i}).first(); await add.click(); await p.waitForTimeout(400); await snap('add-search');
  const mt = p.getByRole('tab',{name:/manual/i}); if (await mt.count()) { await mt.click(); await p.waitForTimeout(300); }
  await snap('add-manual'); await p.keyboard.press('Escape');
  for (const [name,key] of [['Fake Manual Quest','manual'],['Fake RAWG Game','rawg']]) {
    await open(name); await snap(`detail-${key}`);
    await p.getByRole('button',{name:'Edit',exact:true}).click(); await p.waitForTimeout(400); await snap(`edit-${key}`);
    const d = p.getByRole('dialog').first();
    await d.evaluate(e => e.scrollTo?.(0, 99999)); 
    await p.screenshot({ path:`${out}/${tag}-edit-${key}-bottom.png` });
    const btn = ['Delete','Cancel','Save'].map(async t => { const l = p.getByRole('button',{name:new RegExp(t)}).last(); const bb = await l.boundingBox(); return [t,bb]; });
    console.log(tag,key,JSON.stringify(await Promise.all(btn)));
    await p.keyboard.press('Escape');
  }
  await open('Fake Manual Quest');
  await p.getByRole('button',{name:/^Delete/}).first().click(); await p.waitForTimeout(300); await snap('delete-confirm');
  // ROM-66 extras: PC platform label, rating control geometry, delete from inside Edit
  await open('Fake PC Game'); await p.getByRole('button',{name:'Edit',exact:true}).click(); await p.waitForTimeout(400);
  const sel = p.getByRole('dialog').first().locator('select').first();
  console.log(tag,'PC-platform-select', JSON.stringify(await p.getByRole('dialog').first().evaluate(d => [...d.querySelectorAll('option')].map(o=>o.textContent).filter(t=>/PC|current/.test(t)))));
  console.log(tag,'rating-geom', JSON.stringify(await p.getByRole('dialog').first().evaluate(d => { const r=d.querySelector('.rating-edit, [class*=rating]'); const st=[...d.querySelectorAll('.stepper button, .stepper')].map(b=>{const x=b.getBoundingClientRect();return [Math.round(x.width),Math.round(x.height)]}); return {h:r&&Math.round(r.getBoundingClientRect().height), stepper:st, stars:[...d.querySelectorAll('.rstars svg, .rstars span')].map(s=>Math.round(s.getBoundingClientRect().top)).slice(0,10)}; })));
  await snap('edit-pc'); 
  await p.getByRole('dialog').first().getByRole('button',{name:/^Delete/}).click(); await p.waitForTimeout(300); await snap('delete-from-edit');
  console.log(tag,'alertdialog', await p.getByRole('alertdialog').count(), 'scrollLocked', await p.evaluate(()=>getComputedStyle(document.body).overflow));
  await p.keyboard.press('Escape'); await p.keyboard.press('Escape');
  await p.goto(base+'/wishlist'); await p.waitForTimeout(500); await snap('wishlist');
  await ctx.close();
}
await b.close();
