// Original, locally generated landscapes for the simulator. No game artwork or remote calls.
export function landscape(scene) {
  const [night, sky, sun, haze, rock, ink] = {
    lake: ['#102f47','#46b4ba','#fff5b9','#addeb3','#18717b','#092439'],
    keep: ['#161e43','#724263','#fff0ad','#fa9868','#853e51','#12162b'],
    orbit: ['#101735','#23627a','#ffde91','#78c8bb','#24425c','#0c142a'],
    dunes: ['#571b55','#e74153','#fff2c1','#ffbc54','#b42b55','#431b4a'],
  }[scene];
  const repeat = (count, draw) => Array.from({length: count}, (_, i) => draw(i)).join('');
  const stars = repeat(64, i => '<circle cx="'+ (i*89%480) +'" cy="'+ (i*i*23%276) +'" r="'+(i%4*.45+.45)+'"/>');
  const trees = repeat(49, i => {
    const height = Math.round((.13 + Math.abs(i-24)/36) * (60 + (i*43%123)));
    return '<use href="#fir" transform="translate('+i*10+' '+(498-Math.abs(i-24)*2)+') scale('+height/100+')"/>';
  });
  const sceneArt = {
    lake: '<path fill="'+rock+'" d="M0 390 88 342 175 371 291 189 406 338 480 290V440H0Z"/><path fill="#f3f5d6" d="M216 307 291 189 376 299 321 251 312 275 282 238 258 282 260 260Z"/><path fill="'+night+'" d="M0 329 126 391 193 407 0 427ZM480 320 336 390 293 405 480 416Z"/>',
    keep: '<path fill="'+ink+'" d="M196 378 218 340V291L210 294 226 263 240 292H235V316H253V255H242L264 202 286 255H276V284H291V252H284L301 217 319 252H311V327H329V287H322L338 260 352 287H345V367L390 389Z"/><path fill="'+sun+'" d="M261 270h7v16h-7zM299 265h5v12h-5zM224 303h5v10h-5zM317 344h6v10h-6z"/><path fill="'+ink+'" d="m108 418 72-61 136-9 83 20 81 30v52Z"/>',
    orbit: '<circle cx="238" cy="266" r="118" fill="url(#planet)"/><g transform="rotate(-24 238 266)" fill="none" stroke="'+sun+'"><ellipse cx="238" cy="266" rx="208" ry="38" stroke-width="8"/><ellipse cx="238" cy="266" rx="230" ry="46" stroke-width="2"/></g><path fill="url(#planet)" d="M130 314a118 118 0 0 1 216-96Z"/><circle cx="393" cy="154" r="20" fill="'+sun+'"/>',
    dunes: '<path fill="'+rock+'" d="M0 392 155 350 218 367 312 320 480 367V510H0Z"/><path fill="'+sun+'" d="M0 392 155 350 96 385 131 380 36 405ZM218 367 312 320 282 351Z"/><path fill="'+ink+'" d="M80 435 123 246 141 226 150 419ZM353 410 348 305 358 285 390 428Z"/>',
  }[scene];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="640" viewBox="0 0 480 640">
    <defs>
      <linearGradient id="sky" x2="0" y2="1"><stop stop-color="${night}"/><stop offset=".33" stop-color="${sky}"/><stop offset=".6" stop-color="${haze}"/><stop offset=".84" stop-color="${rock}"/></linearGradient>
      <linearGradient id="planet" x1="0" x2=".4" y2="1"><stop stop-color="${sun}"/><stop offset=".3" stop-color="${rock}"/><stop offset="1" stop-color="${ink}"/></linearGradient>
      <radialGradient id="glow"><stop stop-color="${sun}" stop-opacity=".85"/><stop offset="1" stop-color="${haze}" stop-opacity="0"/></radialGradient>
      <path id="fir" d="M0 0v-12h-24l16-25h-12l15-26h-8L0-100l13 37H5l15 26H8l16 25H3V0Z"/>
    </defs>
    <path fill="url(#sky)" d="M0 0h480v640H0z"/>
    <g fill="${sun}" opacity=".72">${stars}<path d="M108 132l3 13 13 3-13 3-3 13-3-13-13-3 13-3Z"/></g>
    <circle cx="205" cy="285" r="225" fill="url(#glow)"/>
    ${scene === 'orbit' ? '' : '<circle cx="205" cy="285" r="90" fill="'+sun+'"/>'}
    <path fill="${rock}" opacity=".55" d="M0 248 55 320 81 298 170 374 228 341 289 373 417 263 480 312V398H0Z"/>
    ${sceneArt}
    <path fill="${rock}" d="M0 290 49 329 87 395 193 416 0 433ZM480 270 402 340 384 399 318 419 480 431Z"/>
    <g fill="${sun}" opacity=".75">${repeat(14,i=>'<rect x="'+(158+(i*29%80))+'" y="'+(405+i*8)+'" width="'+(12+(i*31%105))+'" height="3"/>')}</g>
    <g fill="${ink}">
      ${scene==='dunes' || scene==='orbit' ? '' : trees}
      <path d="M0 410 122 447 203 462 124 476 227 504 313 460 480 412V640H0Z"/>
      <path d="M208 438q5-6 10-2l5 8 10 46-19-3-19 6 10-48Z"/>
    </g>
    <path fill="${haze}" d="M213 448q-29 3-50-8 12 16 49 11Z"/>
    <path fill="${sun}" opacity=".85" d="m240 540 8 8-8 8-8-8zM155 547h64v2h-64zM261 547h64v2h-64z"/>
  </svg>`;
}
