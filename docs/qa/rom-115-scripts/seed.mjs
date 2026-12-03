const A = process.argv[2] || 'http://localhost:18115', H = process.argv[3] ? { cookie: process.argv[3] } : {};
const long = 'Point-and-click Adventure With A Very Long Genre Name';
const G = [
 ['Alpha Racer','Switch','owned',9,['Racing','Action'],'2017-03-03'],
 ['Beta Quest','Switch','completed',8,['RPG'],'2019-05-05'],
 ['Gamma Puzzle','PlayStation 5','playing',5,['Puzzle'],'2021-01-01'],
 ['Delta Strike','PlayStation 5','owned',null,['Action','Shooter'],null],
 ['Epsilon Saga','PC','completed',10,['rpg','Action'],'2015-07-07'],
 ['Zeta Farm','Amiga 500','owned',3,['Simulation'],'1990-02-02'],
 ['Eta Mix','Super Nintendo Entertainment System Classic Edition','owned',7,['Adventure','Platformer','Strategy','Sports','Fighting','Arcade',long],'1995-09-09'],
 ['Wish One','PlayStation 5','wishlist',null,['Horror'],'2030-01-01'],
 ['Wish Two','Switch','wishlist',null,['Action'],'2020-01-01'],
];
for (const [title,platform,status,rating,genres,releaseDate] of G) {
  const r = await fetch(A+'/api/games',{method:'POST',headers:{'content-type':'application/json',...H},body:JSON.stringify({title,platform,status,rating,genres,releaseDate})});
  if (r.status!==201) console.log(title,r.status,await r.text());
}
for (const c of [{platform:'Switch',status:'owned'},{platform:'PlayStation 5',status:'wishlist'}]) {
  const r = await fetch(A+'/api/consoles',{method:'POST',headers:{'content-type':'application/json',...H},body:JSON.stringify(c)});
  console.log('console',r.status, r.status>=300?await r.text():'');
}
