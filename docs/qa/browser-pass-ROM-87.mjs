import { chromium } from 'playwright';
const base = process.env.BASE; const out = '/w/shots';
const b = await chromium.launch(); const log=(...a)=>console.log(...a); const errors=[];
async function ctxFor(theme,w,h,motion='full'){const c=await b.newContext({viewport:{width:w,height:h},colorScheme:theme});
 await c.addInitScript(([t,m])=>{localStorage.setItem('gc-theme',t);localStorage.setItem('gc.motion',m)},[theme,motion]);
 const p=await c.newPage(); p.on('pageerror',e=>errors.push('pageerror '+e.message)); p.on('console',m=>{if(m.type()==='error')errors.push('console '+m.text())}); return [c,p];}
for (const theme of ['light','dark']) for (const [w,h] of [[390,844],[1280,900]]) for (const motion of ['full','reduced','off']) {
  if (motion!=='full' && !(theme==='light'&&w===390) && !(theme==='dark'&&w===1280)) continue;
  const [c,p]=await ctxFor(theme,w,h,motion); const tag=`${theme}-${w}-${motion}`;
  for (const [name,url] of [['collection','/'],['consoles','/consoles'],['wishlist','/wishlist'],['stats','/stats'],['console-sheet','/consoles?console=1'],['game-sheet','/?game=1'],['game-sheet-ps4','/?game=2']]) {
    await p.goto(base+url); await p.waitForTimeout(800);
    await p.screenshot({path:`${out}/${tag}-${name}.png`});
    if (await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth)) log('H-SCROLL',tag,name);
  }
  await p.goto(base+'/wishlist'); await p.getByRole('tab',{name:/consoles/i}).click(); await p.waitForTimeout(500); await p.screenshot({path:`${out}/${tag}-wishlist-consoles.png`});
  await c.close();
}
log('static done');
// stats + game sheet text
{const [c,p]=await ctxFor('light',1280,900);
 await p.goto(base+'/stats'); await p.waitForTimeout(800); log('STATS:',(await p.locator('main').innerText()).replace(/\n+/g,' | ').slice(0,900));
 await p.goto(base+'/?game=1'); await p.waitForTimeout(800); log('GAME PS5:', (await p.locator('body').innerText()).replace(/\n+/g,' | ').match(/Plays on your console.{0,200}/)?.[0]);
 await p.goto(base+'/?game=2'); await p.waitForTimeout(800); log('GAME PS4 (PS4 console is wishlist):', (await p.locator('body').innerText()).replace(/\n+/g,' | ').match(/Plays on your console.{0,200}/)?.[0] ?? 'no block');
 await p.goto(base+'/?game=4'); await p.waitForTimeout(800); log('GAME Switch:', (await p.locator('body').innerText()).replace(/\n+/g,' | ').match(/Plays on your console.{0,200}/)?.[0] ?? 'no block');
 await p.goto(base+'/?game=3'); await p.waitForTimeout(800); log('GAME PS5 wish:', (await p.locator('body').innerText()).replace(/\n+/g,' | ').match(/Plays on your console.{0,200}/)?.[0] ?? 'no block');
 await c.close();}
// flows
{const [c,p]=await ctxFor('light',390,844); const snap=n=>p.screenshot({path:`${out}/flow-${n}.png`});
 await p.goto(base+'/wishlist'); await p.getByRole('tab',{name:/consoles/i}).click(); await p.waitForTimeout(500);
 await p.getByRole('button',{name:/i got it/i}).first().click(); await p.waitForTimeout(700); await snap('got-it-toast');
 await p.getByRole('button',{name:'Undo'}).click(); await p.waitForTimeout(700);
 log('after Undo wishlist consoles:',(await p.locator('main').innerText()).replace(/\n+/g,' | ').slice(0,200));
 const r=await (await fetch(base+'/api/consoles?status=wishlist')).json(); log('API wishlist consoles after undo:', r.total, r.items.map(i=>i.platform+':'+i.purchaseDate));
 // I got it again, Add details
 await p.getByRole('button',{name:/i got it/i}).first().click(); await p.waitForTimeout(500);
 await p.getByRole('button',{name:'Add details'}).click(); await p.waitForTimeout(600); await snap('add-details');
 log('add-details dialog:', await p.getByRole('dialog').count(), 'focused:', await p.evaluate(()=>document.activeElement?.id||document.activeElement?.tagName));
 await p.keyboard.press('Escape'); await p.waitForTimeout(300);
 // add wishlist console via dialog
 await p.goto(base+'/consoles'); await p.getByRole('button',{name:/add console/i}).first().click(); await p.waitForTimeout(400);
 const d=p.getByRole('dialog').first(); await d.getByLabel(/^Platform/).selectOption({label:'Switch 2'});
 await d.getByText('Wishlist',{exact:true}).click(); await p.waitForTimeout(300); await snap('add-wishlist-dialog');
 log('wishlist dialog fields:',(await d.innerText()).replace(/\n+/g,' | ').slice(0,300));
 await d.getByRole('button',{name:/add to wishlist/i}).click(); await p.waitForTimeout(700);
 log('API:', JSON.stringify((await (await fetch(base+'/api/consoles')).json()).items.map(i=>[i.id,i.platform,i.status,i.gameCount])));
 // delete console leaves games
 await p.goto(base+'/consoles?console=1'); await p.waitForTimeout(700);
 await p.getByRole('button',{name:/^delete/i}).first().click(); await p.waitForTimeout(400); await snap('delete-confirm');
 log('confirm text:',(await p.getByRole('dialog').innerText()).replace(/\n+/g,' | '));
 await p.keyboard.press('Escape'); await p.waitForTimeout(300);
 log('still exists after Esc:', (await fetch(base+'/api/consoles/1')).status);
 await p.getByRole('button',{name:/^delete/i}).first().click(); await p.waitForTimeout(300);
 await p.getByRole('dialog').getByRole('button',{name:/delete/i}).last().click(); await p.waitForTimeout(700);
 log('after delete: console1', (await fetch(base+'/api/consoles/1')).status, 'games total', (await (await fetch(base+'/api/games')).json()).total);
 await c.close();}
log('ERRORS',JSON.stringify(errors)); await b.close();
