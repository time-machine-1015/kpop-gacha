/* Card art for the Kpop cards: the idol's picture from assets/cards when there is one, otherwise a
   placeholder painted in the group's fan colour (fan-colours.js) with the first character of the name and
   the group's title. Also loads the one-line summaries. Browser only; the page gets `window.AnimeFace`. */
(()=>{
'use strict';
const ART_DIR='assets/cards/';
// a picture this much taller than wide is a full-body picture: it is shown whole over a blurred copy of itself (fitShape)
const TALL_RATIO=1.8;
const WIDE_RATIO=.6; // wider than 5:3: cropping to the middle can lose the face, so it shows whole too
const CUT_LIMIT=1.6; // cropping to the box would keep less than 1/1.6 of the picture's height or width
const FONT='"PingFang SC","Hiragino Sans GB","Noto Sans CJK SC","Microsoft YaHei",system-ui,sans-serif';
let artIds=new Set();
const summaries=new Map();

function hash(text){
  let h=0x811c9dc5;
  for(const ch of String(text)){h=Math.imul(h^ch.codePointAt(0),0x01000193)>>>0;}
  return h;
}
// the work's own colour: a hue fixed by its title, kept in the theme's cool-to-pink range (cyan, blue, violet, pink),
// so no placeholder comes out olive or brown
function workHue(card){return 185+hash(card.work)%160;}
// The group's fan colour: the official/accepted cheering colour from fan-colours.js (two stops), or a hue
// fixed by the title as a fallback. The colours keep the theme's cool-to-pink feel.
function fanColors(card){
  const pair=window.KPOP_COLORS?.[card.work];
  if(Array.isArray(pair)&&pair.length>=2&&/^#[0-9a-f]{6}$/i.test(pair[0])&&/^#[0-9a-f]{6}$/i.test(pair[1]))return pair;
  const hue=workHue(card);
  return [`hsl(${hue} 42% 46%)`,`hsl(${(hue+28)%360} 46% 22%)`];
}
function fitText(g,text,max){
  if(g.measureText(text).width<=max)return text;
  let out=text;
  while(out.length>1&&g.measureText(out+'…').width>max)out=out.slice(0,-1);
  return out+'…';
}
function paintPlaceholder(canvas,card){
  const g=canvas.getContext('2d'),w=canvas.width,h=canvas.height,u=Math.min(h/176,w/336),[c1,c2]=fanColors(card);
  const bg=g.createLinearGradient(0,0,w*.6,h);
  bg.addColorStop(0,c1);bg.addColorStop(1,c2);
  g.save();
  g.fillStyle=bg;g.fillRect(0,0,w,h);
  // soft diagonal sheen
  g.globalAlpha=.1;g.fillStyle='#ffffff';
  for(let x=-h;x<w+h;x+=70*u){g.beginPath();g.moveTo(x,0);g.lineTo(x+26*u,0);g.lineTo(x+26*u-h,h);g.lineTo(x-h,h);g.closePath();g.fill();}
  g.globalAlpha=1;
  // a round medallion with the first character of the name
  const r=Math.min(52*u,h*.3),cx=w/2,cy=h*.43;
  g.beginPath();g.arc(cx,cy,r,0,Math.PI*2);
  g.fillStyle='#ffffff26';g.fill();
  g.lineWidth=2.5*u;g.strokeStyle='#ffffffb0';g.stroke();
  const first=Array.from(card.name)[0]??'?';
  g.textAlign='center';g.textBaseline='middle';
  g.shadowColor='#00000055';g.shadowBlur=6*u;g.shadowOffsetY=2*u;
  g.fillStyle='#ffffff';g.font=`800 ${Math.round(r*1.08)}px ${FONT}`;
  g.fillText(first,cx,cy+2*u);
  g.font=`700 ${Math.round(Math.max(11,15*u))}px ${FONT}`;
  // the group title sits under the medallion, clear of the card number in the bottom-left corner
  g.fillText(fitText(g,card.work,w-40*u),cx,Math.min(h-Math.max(14,22*u),cy+r+Math.max(16,24*u)));
  g.restore();
}
// The published site keeps the art on other hosts (js/site-config.js); local dev reads assets/cards.
const SITE=window.ANIME_SITE||null;
// the picture files change between releases (re-shot portraits), so the local URL carries the app
// version as a cache-buster — the same reason css/js links do in index.html
const ART_V=document.querySelector('meta[name="app-version"]')?.content||'';
const artUrl=id=>SITE?.artBase?SITE.artBase(Number(id)):`${ART_DIR}${Number(id)}.jpg${ART_V?'?v='+ART_V:''}`;
const hasArt=id=>artIds.has(Number(id));
// The face of a card inside a box: a painted placeholder, with the card's picture over it when there is one.
// size is the placeholder's canvas size; lazy waits to fetch the picture until it nears the screen.
function markup(card,{size=[672,440],lazy=false}={}){
  // no crossorigin here: the local server (and file://) have no CORS headers, and the attribute
  // would block the picture instead of tainting it; the share picture falls back to the placeholder.
  const art=hasArt(card.id)?`<img class="card-art" src="${artUrl(card.id)}" alt="" decoding="async"${lazy?' loading="lazy"':''}>`:'';
  return `<canvas class="card-placeholder" width="${size[0]}" height="${size[1]}" data-card="${card.id}" aria-hidden="true"></canvas>${art}`;
}
// Whether a picture is shown whole (over a blurred copy of itself) or cropped to fill its box. A picture much taller
// or wider than usual is always shown whole; so is one the box's own shape would cut much of away, like a squarish
// headshot in a card's wide portrait box, which keeps only the eyes when cropped. The box's shape can change after
// the card is built (it is often not on screen yet), so it is checked again whenever the box resizes.
function fitShape(box){
  const img=box.querySelector('img.card-art');
  if(!img||!img.naturalWidth)return;
  const ratio=img.naturalHeight/img.naturalWidth,boxRatio=box.clientWidth?box.clientHeight/box.clientWidth:0;
  const cut=boxRatio?Math.max(ratio/boxRatio,boxRatio/ratio):1;
  const whole=ratio>TALL_RATIO||ratio<WIDE_RATIO||cut>CUT_LIMIT;
  if(whole&&!box.querySelector('.card-art-blur')){
    const backdrop=document.createElement('img');
    backdrop.className='card-art-blur';backdrop.alt='';backdrop.decoding='async';backdrop.setAttribute('aria-hidden','true');
    backdrop.src=img.currentSrc||img.src;
    img.before(backdrop);
  }
  box.classList.toggle('art-tall',whole);
}
const shapeWatch=typeof ResizeObserver==='function'?new ResizeObserver(entries=>{
  for(const {target} of entries){if(target.isConnected)fitShape(target);else shapeWatch.unobserve(target);}
}):null;
function watchArt(img){
  const box=img.parentElement;
  let done=false;
  const ready=()=>{
    if(done||!img.naturalWidth)return;
    done=true;
    fitShape(box);shapeWatch?.observe(box);
    box.classList.add('art-ready');
  };
  img.addEventListener('load',ready,{once:true});
  img.addEventListener('error',()=>{if(!done)img.remove();},{once:true}); // the placeholder stays
  if(img.complete)ready();
}
// Paints the placeholders and wires up the pictures of every card face under root. cardOf maps an id to a card.
function mount(root,cardOf){
  for(const canvas of root.querySelectorAll('canvas.card-placeholder')){
    const card=cardOf(canvas.dataset.card);
    if(card)paintPlaceholder(canvas,card);
    const img=canvas.nextElementSibling;
    if(img?.classList.contains('card-art'))watchArt(img);
  }
}
// The picture as a loaded image (for drawing into the share picture), or null when there is none.
function image(id){
  if(!hasArt(id))return Promise.resolve(null);
  return new Promise(resolve=>{
    const img=new Image();img.crossOrigin='anonymous'; // drawn into canvases that are read back
    img.onload=()=>resolve(img);img.onerror=()=>resolve(null);
    img.src=artUrl(id);
  });
}
// One-line summaries, split into 256 shards by id % 256 (two hex digits). The inlined window.KPOP_DATA.summaries
// (js/kpop-data.js) serves them on file://, where fetch is blocked; an http host fetches the shards instead.
function summary(id){
  const inlined=window.KPOP_DATA&&window.KPOP_DATA.summaries;
  if(inlined)return Promise.resolve(String(inlined[String(Number(id))]??''));
  const shard=(Number(id)%256).toString(16).padStart(2,'0');
  if(!summaries.has(shard))summaries.set(shard,fetch(`data/summary/${shard}.json`).then(r=>{if(!r.ok)throw new Error(r.status);return r.json();}).catch(error=>{summaries.delete(shard);throw error;}));
  return summaries.get(shard).then(map=>map[id]??'');
}
// Japanese text: has hiragana and none of the most common Chinese-only characters (Chinese summaries often quote kana names)
const isJapanese=text=>/[぀-ゖ]/.test(text)&&!/[的是了们这个她他]/.test(text);

window.AnimeFace={
  setArt(ids){artIds=new Set((ids??[]).map(Number));
    // the XR crossover cards (417+) keep their art outside the manifest; they are always shown with their picture
    if(window.XR_CARDS)for(const id of [417,418,419])artIds.add(id);
  },
  hasArt,artUrl,markup,mount,image,summary,isJapanese,paintPlaceholder,workHue,fanColors,TALL_RATIO,
};
})();
