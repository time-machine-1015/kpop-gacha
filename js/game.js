(()=>{

'use strict';
const TOTAL = 100_000_000_000;
const number = n => n.toLocaleString('zh-CN');
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const randomFor = (id, salt = 0) => {
  const mix = seed => {
    let x = Math.imul(seed ^ (seed >>> 16), 0x21f0aaad);
    x = Math.imul(x ^ (x >>> 15), 0x735a2d97);
    return x ^ (x >>> 15);
  };
  const high = Math.floor(id / 4294967296);
  let a=mix((id|0)^salt), b=mix(high^salt^0x85ebca6b);
  let c=mix((id|0)^0x9e3779b9), d=mix(high^0x6d2b79f5);
  return () => {
    const value=(a+b+d)|0;
    d=(d+1)|0;
    a=b^(b>>>9);
    b=(c+(c<<3))|0;
    c=(((c<<21)|(c>>>11))+value)|0;
    return (value>>>0)/4294967296;
  };
};
const pick = (items, rng) => items[Math.floor(rng()*items.length)];
function weighted(items, rng){
  let value = rng() * items.reduce((sum, item) => sum + item[0], 0);
  for(const [weight, item] of items){
    if((value -= weight) < 0) return item;
  }
  return items.at(-1)[1];
}
const RARITIES = [
  {key:'N', threshold:TOTAL, label:'常见', rank:'常见分布', short:'普通'},
  {key:'R', threshold:1_000_000_000, label:'稀有', rank:'前100分之一', short:'前百分之一'},
  {key:'SR', threshold:10_000_000, label:'超稀有', rank:'前10000分之一', short:'前万分之一'},
  {key:'SSR', threshold:100_000, label:'极稀有', rank:'前1000000分之一', short:'前百万分之一'},
  {key:'UR', threshold:1_000, label:'至臻', rank:'前100000000分之一', short:'前亿分之一'},
];
// Card score: banded by rarity (N 1–39, R 20–59, SR 40–79, SSR 60–94, UR 80–100), see anime-pool.js.
const E=AnimeEconomy;
const STAR_ICON='<svg class="star-icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 .8c.5 3.6 2.6 5.7 7.2 7.2-4.6 1.5-6.7 3.6-7.2 7.2C7.5 11.6 5.4 9.5.8 8 5.4 6.5 7.5 4.4 8 .8Z" fill="currentColor"/></svg>'; // 星辰

// Anime cards: the key is the character id; everything shown on the card comes from p.anime.
const personKey=p=>String(p.id);
const ANIME_PEOPLE=new Map();
function animeAttributes(scores){
  return scores.map((score,i)=>{const rank=rankForScore(score),place=ANIME.attrPlace(i,score);
    return {name:AnimePool.SLOT_NAMES[i],score,rank,scoreRank:rank,tier:tierForRank(rank),place:place.rank,total:place.total};});
}
// SR and better carry their sr.json talents; the first one is at the card's rarity, the others one rarity lower.
function animeTags(card){
  return card.talents.map((name,i)=>({i,name,tier:Math.max(1,card.tier-(i?1:0))}));
}
function loadPerson(key){
  key=String(key);
  const known=ANIME_PEOPLE.get(key);if(known)return known;
  // XR cards (ids 417+) live outside the 416 pool and carry their own shape (js/xr-cards.js)
  if(window.XR_CARDS&&XR_CARDS.isXR(key)){
    const xr=XR_CARDS.person(key);
    if(xr){ANIME_PEOPLE.set(key,xr);return xr;}
  }
  const card=ANIME.card(key);
  if(!card)throw new Error('unknown card '+key);
  const attributes=animeAttributes(card.attributes);
  const person={id:card.id,name:card.name,tier:card.tier,attributes,tags:animeTags(card),score:ANIME.score(card.id),wish:card.wish??'',anime:card};
  ANIME_PEOPLE.set(key,person);
  return person;
}

const rankForPercentile=pct=>clamp(Math.round(TOTAL*(1-pct/100)),1,TOTAL);
const tierForRank=rank=>RARITIES.findLastIndex(rarity=>rank<=rarity.threshold);
function rankForScore(score){
  if(score<99)return rankForPercentile(score+.25);
  return Math.max(1,Math.floor(RARITIES[1].threshold*10**((99-score)/10)));
}

/* ===================== presentation layer: art ===================== */
const byId = id => document.getElementById(id);
const TAU=Math.PI*2;
const hexRgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
const mixHex=(a,b,t)=>{const x=hexRgb(a),y=hexRgb(b);return '#'+x.map((v,i)=>Math.round(v+(y[i]-v)*t).toString(16).padStart(2,'0')).join('');};
const rgba=(h,a)=>{const [r,g,b]=hexRgb(h);return `rgba(${r},${g},${b},${a})`;};

function spacedText(ctx,text,x,y,track){
  const chars=[...text],widths=chars.map(c=>ctx.measureText(c).width);
  let px=x-(widths.reduce((a,b)=>a+b,0)+track*(chars.length-1))/2;
  ctx.textAlign='left';
  chars.forEach((c,i)=>{ctx.fillText(c,px,y);px+=widths[i]+track;});
}
/* ===================== presentation layer: card backs and pack covers ===================== */
// Canvas art cannot read CSS variables, so the colours of the card backs and pack covers live here; they follow the
// palette in style.css (soft starry blue-violet, white and silver stock, one accent per rarity).
// A sigil look: a sky (three stops), nebula colours, the line colour ('rainbow' for UR), a glow and the inner disc.
const SIGILS={
  base:{sky:['#1d2d66','#2d4a9a','#141f4a'],neb:['#7fb4ff','#b9ccff','#5a7fe0'],line:'#dbe8ff',glow:'#9cc4ff',core:['#5f86e0','#16245a']},
  sr:{sky:['#341670','#5a2fb0','#200c48'],neb:['#c79bff','#ff9ae0','#8a5cf0'],line:'#f1e4ff',glow:'#c9a2ff',core:['#9466ee','#2c1062']},
  ssr:{sky:['#5e3806','#a06a0e','#3e2203'],neb:['#ffd36b','#fff1b0','#f0a020'],line:'#fff2c6',glow:'#ffd36b',core:['#eab040','#5e3606']},
  ur:{sky:['#2a1650','#40287a','#1a0e3c'],neb:['#ff6fb0','#ffd36b','#5fe3c0','#6fa8ff'],line:'rainbow',glow:'#ffb8e6',core:['#7a5ae0','#1e1048']},
  pack:{sky:['#3138a6','#4e3cbc','#1f2270'],neb:['#8a6cff','#5fd6ff','#c58cff'],line:'#e6f2ff',glow:'#8fd8ff',core:['#6a8cff','#1c2470']},
};
// The card back of each rarity (N and R share the silver-blue one).
const BACK_OF_TIER=['base','base','sr','ssr','ur'];
const HOLO_STOPS=['#ff6fa8','#ffb04d','#ffe46a','#5fe3b0','#5aa8ff','#b07bff','#ff6fa8'];
function star4(ctx,x,y,k){ctx.beginPath();ctx.moveTo(x,y-k);ctx.quadraticCurveTo(x,y,x+k,y);ctx.quadraticCurveTo(x,y,x,y+k);ctx.quadraticCurveTo(x,y,x-k,y);ctx.quadraticCurveTo(x,y,x,y-k);ctx.fill();}
function sigilInk(ctx,look,cx,cy,R){
  if(look.line!=='rainbow')return look.line;
  const g=ctx.createConicGradient?ctx.createConicGradient(-Math.PI/2,cx,cy):ctx.createLinearGradient(cx-R,cy-R,cx+R,cy+R);
  HOLO_STOPS.forEach((c,i,a)=>g.addColorStop(i/(a.length-1),c));
  return g;
}
// A star-orbit magic circle: tick ring, an eight-point star, two tilted orbits and a glowing core.
function paintSigil(ctx,cx,cy,R,look){
  ctx.save();
  const px=ctx.getTransform?.().a||1,ink=sigilInk(ctx,look,cx,cy,R);
  const halo=ctx.createRadialGradient(cx,cy,R*.2,cx,cy,R*1.3);halo.addColorStop(0,rgba(look.glow,.5));halo.addColorStop(1,rgba(look.glow,0));
  ctx.fillStyle=halo;ctx.fillRect(cx-R*1.3,cy-R*1.3,R*2.6,R*2.6);
  ctx.strokeStyle=ink;ctx.fillStyle=ink;ctx.shadowColor=rgba(look.glow,.9);ctx.shadowBlur=R*.05*px;
  const ring=(r,lw)=>{ctx.lineWidth=lw;ctx.beginPath();ctx.arc(cx,cy,r,0,TAU);ctx.stroke();};
  ring(R,R*.024);ring(R*.94,R*.008);ring(R*.8,R*.01);
  ctx.lineWidth=R*.008;ctx.beginPath();
  for(let i=0;i<72;i++){const a=i/72*TAU,l=i%6?R*.045:R*.1;ctx.moveTo(cx+Math.cos(a)*R*.94,cy+Math.sin(a)*R*.94);ctx.lineTo(cx+Math.cos(a)*(R*.94-l),cy+Math.sin(a)*(R*.94-l));}
  ctx.stroke();
  for(let i=0;i<16;i++){const a=(i+.5)/16*TAU;ctx.beginPath();ctx.arc(cx+Math.cos(a)*R*.87,cy+Math.sin(a)*R*.87,R*.016,0,TAU);ctx.fill();}
  ctx.lineWidth=R*.014;ctx.beginPath(); // the eight-point star {8/3}
  for(let i=0;i<8;i++){const a=-Math.PI/2+(i*3%8)/8*TAU,x=cx+Math.cos(a)*R*.8,y=cy+Math.sin(a)*R*.8;i?ctx.lineTo(x,y):ctx.moveTo(x,y);}
  ctx.closePath();ctx.stroke();
  ctx.lineWidth=R*.009;
  for(const tilt of [-.5,.5]){ctx.beginPath();ctx.ellipse(cx,cy,R*.7,R*.24,tilt,0,TAU);ctx.stroke();}
  ctx.shadowBlur=0;
  const d=ctx.createRadialGradient(cx-R*.12,cy-R*.14,R*.03,cx,cy,R*.42);d.addColorStop(0,look.core[0]);d.addColorStop(1,look.core[1]);
  ctx.fillStyle=d;ctx.beginPath();ctx.arc(cx,cy,R*.42,0,TAU);ctx.fill();ctx.lineWidth=R*.016;ctx.stroke();
  ctx.fillStyle='#ffffff';ctx.shadowColor=rgba(look.glow,1);ctx.shadowBlur=R*.08*px;
  for(const [tilt,t] of [[-.5,.9],[.5,3.6]]){const x=Math.cos(t)*R*.7,y=Math.sin(t)*R*.24;star4(ctx,cx+x*Math.cos(tilt)-y*Math.sin(tilt),cy+x*Math.sin(tilt)+y*Math.cos(tilt),R*.075);}
  ctx.shadowBlur=0;
  const glow=ctx.createRadialGradient(cx,cy,0,cx,cy,R*.4);glow.addColorStop(0,'rgba(255,255,255,.7)');glow.addColorStop(1,'rgba(255,255,255,0)');
  ctx.fillStyle=glow;ctx.beginPath();ctx.arc(cx,cy,R*.4,0,TAU);ctx.fill();
  ctx.fillStyle='#ffffff';ctx.shadowBlur=R*.12*px;star4(ctx,cx,cy,R*.3);
  ctx.shadowBlur=0;star4(ctx,cx+R*.2,cy-R*.19,R*.06);star4(ctx,cx-R*.22,cy+R*.2,R*.045);
  ctx.restore();
}
// A card back: the sigil inside a film frame (perforated bands down both long sides). key is a SIGILS key.
function drawCardBack(canvas,key='base'){
  const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height,u=w/100,look=SIGILS[key];
  paintSpace(ctx,w,h,13,look);
  const ink=sigilInk(ctx,look,w/2,h/2,h/2),m=3*u,band=8*u,inner=m+band+1.4*u;
  ctx.fillStyle='rgba(6,8,30,.4)';ctx.fillRect(m,m,band,h-2*m);ctx.fillRect(w-m-band,m,band,h-2*m);
  const hw=3.6*u,hh=2.6*u,step=6.4*u,n=Math.floor((h-2*m-2*u)/step),y0=(h-n*step)/2+(step-hh)/2;
  ctx.fillStyle='rgba(240,246,255,.82)';
  for(let i=0;i<n;i++)for(const x of [m+(band-hw)/2,w-m-band+(band-hw)/2]){ctx.beginPath();ctx.roundRect(x,y0+i*step,hw,hh,.7*u);ctx.fill();}
  ctx.strokeStyle=ink;ctx.lineWidth=.35*u;ctx.strokeRect(m,m,w-2*m,h-2*m);
  ctx.lineWidth=.6*u;ctx.strokeRect(inner,m+1.4*u,w-2*inner,h-2*m-2.8*u);
  ctx.lineWidth=.25*u;ctx.strokeRect(inner+1.6*u,m+3*u,w-2*inner-3.2*u,h-2*m-6*u);
  ctx.fillStyle=ink;
  for(const [x,y] of [[inner+4.4*u,m+5.8*u],[w-inner-4.4*u,m+5.8*u],[inner+4.4*u,h-m-5.8*u],[w-inner-4.4*u,h-m-5.8*u]])star4(ctx,x,y,1.8*u);
  paintSigil(ctx,w/2,h/2,w*.33,look);
  for(const s of [-1,1]){
    const y=h/2+s*w*.46;ctx.fillStyle=ink;star4(ctx,w/2,y,2.6*u);
    ctx.fillRect(w/2-16*u,y-.15*u,11*u,.3*u);ctx.fillRect(w/2+5*u,y-.15*u,11*u,.3*u);
    for(const dx of [-18*u,18*u]){ctx.beginPath();ctx.arc(w/2+dx,y,.7*u,0,TAU);ctx.fill();}
  }
}
function paintSpace(ctx,w,h,seed,look=SIGILS.pack){
  const u=w/104,r=randomFor(seed,0x57a2c3),base=look.sky,neb=look.neb;
  let g=ctx.createLinearGradient(0,0,w*.6,h);
  g.addColorStop(0,base[0]);g.addColorStop(.5,base[1]);g.addColorStop(1,base[2]);
  ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
  for(const [x,y,rad,c,a] of [[.18,.22,.6,neb[0],.45],[.88,.72,.62,neb[1],.38],[.62,.12,.42,neb[2%neb.length],.24],[.22,.88,.5,neb[3%neb.length],.32],[.8,.35,.3,neb[4%neb.length],.14]]){
    const n=ctx.createRadialGradient(x*w,y*h,0,x*w,y*h,rad*w);n.addColorStop(0,rgba(c,a));n.addColorStop(1,rgba(c,0));ctx.fillStyle=n;ctx.fillRect(0,0,w,h);
  }
  const count=Math.round((w/u)*(h/u)*.034);
  for(let i=0;i<count;i++){const big=r()>.92;ctx.fillStyle=`rgba(255,255,255,${.25+r()*.75})`;ctx.beginPath();ctx.arc(r()*w,r()*h,(big?.32+r()*.3:.1+r()*.2)*u,0,TAU);ctx.fill();}
  for(let i=0;i<7;i++){
    const x=r()*w,y=r()*h,k=(.7+r()*1.3)*u;
    const glow=ctx.createRadialGradient(x,y,0,x,y,k*3);glow.addColorStop(0,'rgba(200,215,255,.5)');glow.addColorStop(1,'rgba(200,215,255,0)');ctx.fillStyle=glow;ctx.fillRect(x-k*3,y-k*3,k*6,k*6);
    ctx.fillStyle='#ffffff';star4(ctx,x,y,k*2);
  }
}
// A bright pastel ground for the packs drawn with a picture: soft bokeh, a faint magic ring and sparkles.
function paintPastel(ctx,w,h,[c1,c2],seed){
  const r=randomFor(seed,0x9a11);
  const g=ctx.createLinearGradient(0,0,w*.45,h);g.addColorStop(0,c1);g.addColorStop(1,c2);ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
  for(let i=0;i<10;i++){const x=r()*w,y=r()*h,rad=6+r()*18,b=ctx.createRadialGradient(x,y,0,x,y,rad);b.addColorStop(0,'rgba(255,255,255,.34)');b.addColorStop(1,'rgba(255,255,255,0)');ctx.fillStyle=b;ctx.fillRect(x-rad,y-rad,rad*2,rad*2);}
  const glow=ctx.createRadialGradient(52,62,4,52,62,44);glow.addColorStop(0,'rgba(255,255,255,.42)');glow.addColorStop(1,'rgba(255,255,255,0)');ctx.fillStyle=glow;ctx.fillRect(0,14,104,100);
  ctx.strokeStyle='rgba(255,255,255,.45)';ctx.lineWidth=.5;
  for(const rr of [34,37.5]){ctx.beginPath();ctx.arc(52,62,rr,0,TAU);ctx.stroke();}
  ctx.lineWidth=.3;ctx.beginPath();
  for(let i=0;i<48;i++){const a=i/48*TAU,l=i%4?1.2:2.4;ctx.moveTo(52+Math.cos(a)*34,62+Math.sin(a)*34);ctx.lineTo(52+Math.cos(a)*(34-l),62+Math.sin(a)*(34-l));}
  ctx.stroke();
  for(let i=0;i<12;i++){ctx.fillStyle=`rgba(255,255,255,${.55+r()*.45})`;star4(ctx,r()*w,15+r()*(h-30),.7+r()*1.5);}
}
const PACK_CHIPS={N:['#c9d0dc','#eef1f6','#4a5266'],R:['#1d4590','#4a86e6','#eef6ff'],SR:['#4f2796','#9c6cf0','#f8efff'],SSR:['#a86c0d','#f6d470','#3a2500'],UR:['#ff3d7f','#f5c400','#ffffff']};
function paintTierRow(ctx,cx,y,keys,scale=1){
  ctx.font=`750 ${3.3*scale}px Archive,sans-serif`;
  const pad=1.3*scale,gap=1.4*scale,h=4.8*scale,widths=keys.map(k=>ctx.measureText(k).width+pad*2);
  let x=cx-(widths.reduce((a,b)=>a+b,0)+gap*(keys.length-1))/2;
  keys.forEach((k,i)=>{
    const [a,b,ink]=PACK_CHIPS[k],w=widths[i];
    let g=ctx.createLinearGradient(x,0,x+w,0);
    if(k==='UR')['#ff3d7f','#ff9f0a','#f5c400','#18c98f','#2f9bff','#a855f7'].forEach((c,j,arr)=>g.addColorStop(j/(arr.length-1),c));
    else{g.addColorStop(0,a);g.addColorStop(.5,b);g.addColorStop(1,a);}
    ctx.fillStyle=g;ctx.beginPath();ctx.roundRect(x,y-h/2,w,h,1);ctx.fill();
    ctx.fillStyle=ink;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(k,x+w/2,y+.2);
    x+=w+gap;
  });
  ctx.textAlign='left';ctx.textBaseline='alphabetic';
}
// 前世回忆 and 同名之缘 keep their patterned grounds and symbols (an hourglass, two rings on a red thread).
const SYMBOL_PACKS=new Set(['past','namesake']);
function paintPattern(ctx,w,h,kind){
  if(kind==='past'){ // dusk teal and indigo, overlapping waves (seigaiha)
    let g=ctx.createLinearGradient(0,0,0,h);g.addColorStop(0,'#16324f');g.addColorStop(.55,'#1d4b5e');g.addColorStop(1,'#0c1c30');ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
    const R=8;ctx.lineWidth=.32;
    for(let row=0,y=-R;y<h+R;row++,y+=R*.5)for(let x=(row%2?R:0)-R;x<w+R;x+=R*2)for(let k=0;k<3;k++){
      ctx.strokeStyle=`rgba(150,230,235,${.16-k*.035})`;ctx.beginPath();ctx.arc(x,y,R-k*2.4,Math.PI,TAU);ctx.stroke();}
    const fog=ctx.createRadialGradient(52,64,4,52,64,48);fog.addColorStop(0,'rgba(190,240,250,.32)');fog.addColorStop(1,'rgba(190,240,250,0)');ctx.fillStyle=fog;ctx.fillRect(0,0,w,h);
    return;
  }
  // rose red, a lattice of small four-petal flowers
  let g=ctx.createLinearGradient(0,0,w*.5,h);g.addColorStop(0,'#7a1f3d');g.addColorStop(.5,'#9c2a48');g.addColorStop(1,'#4a0f24');ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
  const S=9;ctx.strokeStyle='rgba(255,205,215,.13)';ctx.lineWidth=.3;
  for(let x=-h;x<w+h;x+=S){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x+h,h);ctx.stroke();ctx.beginPath();ctx.moveTo(x+h,0);ctx.lineTo(x,h);ctx.stroke();}
  for(let y=0;y<h+S;y+=S)for(let x=((y/S)%2?S/2:0);x<w+S;x+=S){
    ctx.fillStyle='rgba(255,215,190,.22)';for(let a=0;a<4;a++){ctx.beginPath();ctx.ellipse(x+Math.cos(a*Math.PI/2)*1.1,y+Math.sin(a*Math.PI/2)*1.1,.9,.55,a*Math.PI/2,0,TAU);ctx.fill();}
    ctx.fillStyle='rgba(255,230,160,.5)';ctx.beginPath();ctx.arc(x,y,.35,0,TAU);ctx.fill();}
  const glow=ctx.createRadialGradient(52,64,4,52,64,46);glow.addColorStop(0,'rgba(255,200,170,.3)');glow.addColorStop(1,'rgba(255,200,170,0)');ctx.fillStyle=glow;ctx.fillRect(0,0,w,h);
}
function paintSymbol(ctx,kind){
  const cx=52,cy=64.6;
  if(kind==='past'){ // an hourglass inside a ring of twelve hours
    ctx.strokeStyle='rgba(210,245,250,.85)';ctx.lineWidth=.6;ctx.beginPath();ctx.arc(cx,cy,23,0,TAU);ctx.stroke();
    ctx.lineWidth=.25;ctx.beginPath();ctx.arc(cx,cy,20.6,0,TAU);ctx.stroke();
    for(let i=0;i<12;i++){const a=i*Math.PI/6,big=i%3===0;ctx.fillStyle=big?'#ffe7a6':'rgba(210,245,250,.8)';ctx.beginPath();ctx.arc(cx+Math.sin(a)*21.8,cy-Math.cos(a)*21.8,big?.85:.45,0,TAU);ctx.fill();}
    const gold=ctx.createLinearGradient(cx-8,0,cx+8,0);gold.addColorStop(0,'#c8913a');gold.addColorStop(.5,'#ffe7a6');gold.addColorStop(1,'#b07a2a');
    ctx.fillStyle=gold;ctx.fillRect(cx-9,cy-15.5,18,2);ctx.fillRect(cx-9,cy+13.5,18,2);
    ctx.fillStyle='rgba(200,240,250,.22)';ctx.strokeStyle='rgba(225,250,255,.9)';ctx.lineWidth=.45;
    ctx.beginPath();ctx.moveTo(cx-7,cy-13.5);ctx.bezierCurveTo(cx-7,cy-4,cx-1.2,cy-2,cx-1,cy);ctx.bezierCurveTo(cx-1.2,cy+2,cx-7,cy+4,cx-7,cy+13.5);
    ctx.lineTo(cx+7,cy+13.5);ctx.bezierCurveTo(cx+7,cy+4,cx+1.2,cy+2,cx+1,cy);ctx.bezierCurveTo(cx+1.2,cy-2,cx+7,cy-4,cx+7,cy-13.5);ctx.closePath();ctx.fill();ctx.stroke();
    const sand=ctx.createLinearGradient(0,cy-10,0,cy+13);sand.addColorStop(0,'#ffd27a');sand.addColorStop(1,'#e8a040');ctx.fillStyle=sand;
    ctx.beginPath();ctx.moveTo(cx-5.2,cy-7.5);ctx.quadraticCurveTo(cx,cy-6,cx+5.2,cy-7.5);ctx.bezierCurveTo(cx+4,cy-3.5,cx+1,cy-1.6,cx,cy);ctx.bezierCurveTo(cx-1,cy-1.6,cx-4,cy-3.5,cx-5.2,cy-7.5);ctx.fill();
    ctx.fillRect(cx-.25,cy,.5,9.5);
    ctx.beginPath();ctx.moveTo(cx-6.6,cy+13.4);ctx.quadraticCurveTo(cx,cy+6.5,cx+6.6,cy+13.4);ctx.fill();
    for(const [x,y,s] of [[cx-15,cy-24,1],[cx+17,cy-19,.7],[cx+21,cy+18,.9],[cx-20,cy+15,.6]]){ctx.fillStyle='#e8fbff';star4(ctx,x,y,s*2);}
    return;
  }
  // two golden rings bound by one red thread
  const ring=(x,c1,c2)=>{const g=ctx.createLinearGradient(x-11,cy-11,x+11,cy+11);g.addColorStop(0,c1);g.addColorStop(.5,'#fff4c8');g.addColorStop(1,c2);ctx.strokeStyle=g;ctx.lineWidth=2.6;ctx.beginPath();ctx.arc(x,cy,10.5,0,TAU);ctx.stroke();};
  ring(cx-6.5,'#e0a43a','#a8661c');ring(cx+6.5,'#f0b84a','#b87422');
  // re-draw the left ring over the right one at the top crossing so they interlock
  {const g=ctx.createLinearGradient(cx-17,cy-11,cx+4,cy+11);g.addColorStop(0,'#e0a43a');g.addColorStop(.5,'#fff4c8');g.addColorStop(1,'#a8661c');ctx.strokeStyle=g;ctx.lineWidth=2.6;ctx.beginPath();ctx.arc(cx-6.5,cy,10.5,-.65,.05);ctx.stroke();}
  ctx.strokeStyle='#ff3a4a';ctx.lineWidth=.75;ctx.lineCap='round';
  ctx.beginPath();ctx.moveTo(cx-30,cy+20);ctx.bezierCurveTo(cx-24,cy+4,cx-14,cy+24,cx-6.5,cy+10.5);ctx.bezierCurveTo(cx,cy-2,cx+2,cy+18,cx+6.5,cy+10.5);ctx.bezierCurveTo(cx+14,cy-4,cx+22,cy+22,cx+30,cy+14);ctx.stroke();
  ctx.lineCap='butt';
  for(const [x,y,s] of [[cx-20,cy-20,1],[cx+20,cy-17,.8],[cx+2,cy-24,.6]]){ctx.fillStyle='#ffe2ea';star4(ctx,x,y,s*2);}
}
// ---- pack faces ----
// foil: stops, ink, trim (frame lines and medallion rim), sparkles
const FOILS={
  purple:[['#eedaff','#9a63ee','#4a1ba6','#f3cf6e','#b488fa','#6a2fc8'],'#2a0d5e','#ffd970',['#ffffff','#ffe08a']],
  gold:[['#fff2c0','#f0c04a','#b07612','#f7d672','#fff6cf','#d4961e'],'#4a2c05','#fff6d0',['#ffffff']],
};
// Packs that show a picture (media, decades, themes): the picture and the pastel ground [top, bottom, ink].
// Media: 动画 / 游戏 / 书籍 / 音乐 / 三次元. Decades: 1989 年及以前 / 90 / 00 / 10 / 20 年代.
const PACK_ICONS={
  asia:['anime','#ffb3d6','#9a6cf0','#4a1f8a'],europe:['game','#8fe6ff','#4f6cf0','#17308a'],americas:['book','#a6f2d0','#2f9fa8','#0f4a52'],
  africa:['music','#ffd08a','#ff6f9a','#7a1f3e'],oceania:['real','#b9e0ff','#5a8ae6','#1c3a7a'],
  ancient:['cassette','#ffd59a','#d0708a','#5a1f30'],antiquity:['handheld','#c8f08a','#3fae8a','#124a3a'],medieval:['flip','#a8c8ff','#7a6cf0','#2a2070'],
  earlymodern:['phone','#ffc0e0','#c46cf0','#4a1a6a'],modern:['stream','#9ef0ff','#3f8ff0','#0f3a7a'],
  women:['women','#ffc4dc','#ff6fa8','#7a1f4a'],men:['men','#b4dcff','#4f8af0','#16357e'],
  genius:['genius','#fff0a0','#f0a030','#6a3a06'],beauty:['beauty','#ffd0ec','#e06cc0','#6a1a5a'],lucky:['lucky','#c8f5a8','#38b06a','#124a2a'],
  strong:['bolt','#ffd2a0','#ff6a4a','#6a1a10'],happy:['bond','#ffc8d8','#ff7a9a','#7a1f3a'],warrior:['warrior','#c8d4ee','#5a6a9a','#1e2a4a'],
  kid:['burst','#fff2a0','#ff9a5a','#6a2a0a'],youth:['flame','#ffd0a8','#ff5a6a','#6a1018'],elder:['reel','#e4d4ff','#8a6ad0','#2e1a5a'],
};
// The famous packs' corner badge: which medium they hold.
const FAMOUS_MEDIA={asiaFamous:'anime',europeFamous:'game',americasFamous:'book'};
const JEWEL_PACKS=new Set(['rare','superRare','mega','gold']);
const hslHex=(h,s,l)=>{s/=100;l/=100;const k=n=>(n+h/30)%12,a=s*Math.min(l,1-l),f=n=>Math.round(255*(l-a*Math.max(-1,Math.min(k(n)-3,9-k(n),1))));return '#'+[f(0),f(8),f(4)].map(v=>v.toString(16).padStart(2,'0')).join('');};
const titleHue=title=>{let h=0x811c9dc5;for(const ch of String(title))h=Math.imul(h^ch.codePointAt(0),0x01000193)>>>0;return h%360;};
function packLook(key){
  const name=String(key).split(':')[0],kind=packKind(key),base=name!=='superRare'&&name.endsWith('Rare')?name.slice(0,-4):name;
  const work=base==='work';
  const family=kind.famous?'famous':name==='base'?'base':JEWEL_PACKS.has(name)?'jewel':SYMBOL_PACKS.has(name)?'symbol':work?'work':PACK_ICONS[base]?'icon':'base';
  const foil=kind.famous?kind.shelf:name==='gold'?'gold':family==='jewel'||work&&name!==base?'purple':null;
  let tint=null,icon=null;
  if(family==='icon'){const [pic,c1,c2,ink]=PACK_ICONS[base];icon=pic;tint=[c1,c2,ink];}
  else if(family==='work'){const h=titleHue(kind.name);tint=[hslHex(h,85,82),hslHex((h+38)%360,58,52),hslHex((h+38)%360,60,24)];}
  return {name,base,kind,family,foil,tint,icon,media:FAMOUS_MEDIA[name]??null,key:String(key)};
}
function paintFoil(ctx,w,h,tone,seed){
  const [stops,,,sparks]=FOILS[tone],r=randomFor(seed,0x51f0);
  const g=ctx.createLinearGradient(0,0,w,h);stops.forEach((c,i)=>g.addColorStop(i/(stops.length-1),c));ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
  // prismatic bands
  const hues=['#ff7ad0','#7ad8ff','#fff3a0','#9dffd0','#c9a0ff'];
  ctx.save();ctx.globalCompositeOperation='soft-light';
  for(let i=0;i<14;i++){const x=-h+i*(w+h)/13,bw=3+r()*7;ctx.fillStyle=rgba(hues[i%hues.length],.5);ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x+bw,0);ctx.lineTo(x+bw+h*.6,h);ctx.lineTo(x+h*.6,h);ctx.closePath();ctx.fill();}
  ctx.restore();
  for(let i=0;i<5;i++){const x=-h*.4+i*(w+h)/4;const s=ctx.createLinearGradient(x,0,x+16,0);s.addColorStop(0,'rgba(255,255,255,0)');s.addColorStop(.5,'rgba(255,255,255,.32)');s.addColorStop(1,'rgba(255,255,255,0)');ctx.save();ctx.transform(1,0,.6,1,0,0);ctx.fillStyle=s;ctx.fillRect(x-h*.3,0,16,h);ctx.restore();}
  for(let i=0;i<26;i++){const x=r()*w,y=r()*h,k=.5+r()*1.1;ctx.fillStyle=sparks[i%sparks.length];star4(ctx,x,y,k*2);}
}
const shade=(hex,k)=>{const [r,g,b]=hexRgb(hex).map(v=>Math.round(k<0?v*(1+k):v+(255-v)*k));return `rgb(${r},${g},${b})`;};
// Pack pictures, drawn around (0,0) inside ±30. c: the main colour (white), a: the accent.
const PACK_PICTURES={
  anime(x,c,a,T){ // a TV with a play mark
    x.strokeStyle=c;x.lineWidth=2.4;x.lineCap='round';x.beginPath();x.moveTo(-9,-30);x.lineTo(0,-19);x.lineTo(10,-31);x.stroke();
    x.beginPath();x.roundRect(-29,-19,58,41,8);x.fill();
    x.fillStyle=a;x.beginPath();x.roundRect(-24,-14,38,31,5);x.fill();T.dot(21,-7,2.4);T.dot(21,1,2.4);
    x.fillStyle=c;T.poly([[-11,-7],[-11,10],[4,1.5]]);x.fillRect(-21,22,6,5);x.fillRect(15,22,6,5);
  },
  game(x,c,a,T){ // a gamepad
    x.beginPath();x.moveTo(-17,-15);x.lineTo(17,-15);x.bezierCurveTo(32,-15,35,19,24,21);x.bezierCurveTo(17,22,13,10,7,8);x.lineTo(-7,8);x.bezierCurveTo(-13,10,-17,22,-24,21);x.bezierCurveTo(-35,19,-32,-15,-17,-15);x.fill();
    x.fillStyle=a;x.fillRect(-23,-5,13,4.4);x.fillRect(-18.7,-9.3,4.4,13);T.dot(15,-7,2.8);T.dot(21.5,-1,2.8);T.dot(8.5,-1,2.8);T.dot(15,5,2.8);x.fillRect(-4.5,-9,9,2.6);
  },
  book(x,c,a,T){ // an open manga
    x.beginPath();x.moveTo(0,-15);x.quadraticCurveTo(-14,-23,-31,-18);x.lineTo(-31,19);x.quadraticCurveTo(-14,14,0,22);x.quadraticCurveTo(14,14,31,19);x.lineTo(31,-18);x.quadraticCurveTo(14,-23,0,-15);x.fill();
    x.strokeStyle=a;x.lineWidth=1.3;x.beginPath();x.moveTo(0,-14);x.lineTo(0,21);x.stroke();
    x.lineWidth=1;for(const s of [-1,1])for(let i=0;i<4;i++){x.beginPath();x.moveTo(s*5,-8+i*6.5);x.quadraticCurveTo(s*15,-12+i*6.5,s*26,-10+i*6.5);x.stroke();}
    x.fillStyle=a;T.star(-19,-26,5);
  },
  music(x,c,a,T){ // two beamed notes
    for(const [hx,hy] of [[-14,19],[14,13]]){x.save();x.translate(hx,hy);x.rotate(-.4);x.beginPath();x.ellipse(0,0,8.5,6,0,0,TAU);x.fill();x.restore();}
    x.fillRect(-9,-21,3.6,40);x.fillRect(19.4,-27,3.6,40);T.poly([[-9,-21],[23,-27],[23,-18],[-9,-12]]);
    x.fillStyle=a;T.star(-22,-20,5.5);
  },
  real(x,c,a,T){ // a camera
    x.beginPath();x.roundRect(-30,-14,60,39,7);x.fill();T.poly([[-13,-14],[-8,-23],[8,-23],[13,-14]]);
    x.fillStyle=a;T.dot(0,5,14);x.fillStyle=c;T.dot(0,5,9.5);x.fillStyle=a;T.dot(0,5,5.5);x.fillStyle=c;T.dot(-2.4,2.6,2);
    x.fillStyle=a;x.beginPath();x.roundRect(17,-9,8,4.5,1.5);x.fill();
  },
  cassette(x,c,a,T){ // ≤1989: a cassette tape
    x.beginPath();x.roundRect(-31,-20,62,40,4);x.fill();
    x.fillStyle=a;x.beginPath();x.roundRect(-23,-13,46,17,3);x.fill();
    x.fillStyle=c;T.dot(-11,-4.5,5.5);T.dot(11,-4.5,5.5);x.fillStyle=a;T.dot(-11,-4.5,2.2);T.dot(11,-4.5,2.2);
    T.poly([[-17,20],[-13,10],[13,10],[17,20]]);x.fillStyle=c;T.dot(-6,15,1.6);T.dot(6,15,1.6);
  },
  handheld(x,c,a,T){ // 90s: a handheld console
    x.beginPath();x.roundRect(-19,-31,38,62,5);x.fill();
    x.fillStyle=a;x.beginPath();x.roundRect(-14,-26,28,23,2);x.fill();
    x.fillRect(-13,9,10,3.4);x.fillRect(-9.7,5.7,3.4,10);T.dot(8,12,2.8);T.dot(14,7,2.8);x.fillRect(-7,23,5,1.8);x.fillRect(2,23,5,1.8);
    x.fillStyle=c;T.star(0,-14.5,6.5);
  },
  flip(x,c,a,T){ // 00s: a flip phone
    x.save();x.rotate(-.12);
    x.beginPath();x.roundRect(-13,-31,26,31,5);x.fill();x.beginPath();x.roundRect(-13,2,26,29,5);x.fill();
    x.fillStyle=a;x.beginPath();x.roundRect(-9,-27,18,21,2);x.fill();for(let r=0;r<3;r++)for(let k=0;k<3;k++)x.fillRect(-8+k*6,8+r*6.5,4,3.4);
    x.fillStyle=c;T.heart(0,-16.5,6);x.fillRect(9,-38,2.4,9);
    x.restore();
  },
  phone(x,c,a,T){ // 10s: a smartphone
    x.beginPath();x.roundRect(-17,-31,34,62,7);x.fill();
    x.fillStyle=a;x.beginPath();x.roundRect(-13,-25,26,45,3);x.fill();
    x.fillStyle=c;T.heart(0,-5,9);T.star(-7,10,3.4);T.star(7,12,2.6);x.fillStyle=a;x.fillRect(-4.5,24.5,9,2.2);
  },
  stream(x,c,a,T){ // 20s: a streaming screen
    x.beginPath();x.roundRect(-31,-22,62,42,5);x.fill();x.fillRect(-13,23,26,3.4);
    x.fillStyle=a;x.beginPath();x.roundRect(-27,-18,54,29,3);x.fill();
    x.fillStyle=c;T.dot(0,-3.5,9.5);x.fillStyle=a;T.poly([[-3,-9],[-3,2],[5.5,-3.5]]);
    x.globalAlpha=.4;x.fillRect(-27,14.5,54,2.4);x.globalAlpha=1;x.fillRect(-27,14.5,31,2.4);T.dot(4,15.7,2.8);
  },
  women(x,c,a,T){ // a ribbon bow
    for(const s of [-1,1]){
      x.beginPath();x.moveTo(0,0);x.bezierCurveTo(s*9,-23,s*33,-19,s*29,0);x.bezierCurveTo(s*31,15,s*9,14,0,0);x.fill();
      T.poly([[s*3,3],[s*17,31],[s*11,27],[s*6,32],[s*-1,5]]);
    }
    x.fillStyle=a;x.globalAlpha=.35;for(const s of [-1,1]){x.beginPath();x.moveTo(s*4,-2);x.quadraticCurveTo(s*14,-12,s*22,-6);x.quadraticCurveTo(s*14,-6,s*4,-2);x.fill();}x.globalAlpha=1;
    x.fillStyle=c;x.beginPath();x.roundRect(-6.5,-7.5,13,15,4.5);x.fill();x.strokeStyle=a;x.lineWidth=1.2;x.stroke();
  },
  men(x,c,a,T){ // a school-uniform tie
    T.poly([[-9,-30],[9,-30],[5,-20],[-5,-20]]);T.poly([[-5,-19],[5,-19],[11,17],[0,30],[-11,17]]);
    x.fillStyle=a;x.globalAlpha=.4;for(let i=0;i<4;i++)T.poly([[-8,-11+i*8],[8,-17+i*8],[9,-13+i*8],[-7,-7+i*8]]);x.globalAlpha=1;
    x.fillStyle=c;T.star(20,-22,5);T.star(-21,8,3.4);
  },
  genius(x,c,a,T){ // a light bulb
    x.strokeStyle=c;x.lineWidth=2;x.lineCap='round';for(let i=0;i<7;i++){const q=Math.PI+i*Math.PI/6;x.beginPath();x.moveTo(Math.cos(q)*23,-8+Math.sin(q)*23);x.lineTo(Math.cos(q)*29,-8+Math.sin(q)*29);x.stroke();}
    T.dot(0,-8,16);T.poly([[-9,4],[9,4],[7,12],[-7,12]]);x.fillStyle=a;x.fillRect(-7,13,14,4);x.fillRect(-5,18.5,10,3.5);T.dot(0,24,3);
    x.strokeStyle=a;x.lineWidth=1.5;x.beginPath();x.moveTo(-5,2);x.lineTo(-3,-8);x.lineTo(0,-3);x.lineTo(3,-8);x.lineTo(5,2);x.stroke();
  },
  beauty(x,c,a,T){ // a magic compact mirror
    x.fillStyle=a;x.beginPath();x.roundRect(-3.5,6,7,24,3.5);x.fill();x.fillStyle=c;x.beginPath();x.ellipse(0,-9,18,21,0,0,TAU);x.fill();
    x.fillStyle=a;x.globalAlpha=.3;x.beginPath();x.ellipse(0,-9,13.5,16.5,0,0,TAU);x.fill();x.globalAlpha=1;
    x.fillStyle=c;T.heart(0,-9,8);x.strokeStyle=c;x.lineWidth=2;x.lineCap='round';x.beginPath();x.moveTo(-9,-19);x.lineTo(-4,-23);x.stroke();
  },
  lucky(x,c,a,T){ // a four-leaf clover
    x.strokeStyle=c;x.lineWidth=3;x.lineCap='round';x.beginPath();x.moveTo(0,4);x.quadraticCurveTo(4,20,-6,30);x.stroke();
    for(let i=0;i<4;i++){x.save();x.translate(0,-4);x.rotate(i*Math.PI/2+Math.PI/4);x.beginPath();x.moveTo(0,0);x.bezierCurveTo(-16,-6,-12,-24,0,-15);x.bezierCurveTo(12,-24,16,-6,0,0);x.fill();x.restore();}
    x.fillStyle=a;T.dot(0,-4,2.6);
  },
  bolt(x,c,a,T){ // 战力: a lightning bolt
    T.poly([[7,-33],[-19,4],[-3,4],[-9,33],[19,-7],[3,-7]]);
    x.fillStyle=a;x.globalAlpha=.35;T.poly([[7,-33],[-19,4],[-3,4],[0,-6]]);x.globalAlpha=1;
    x.fillStyle=c;T.star(-20,-20,5);T.star(22,18,4);
  },
  bond(x,c,a,T){ // 羁绊: two hearts
    x.fillStyle=a;T.heart(9,-5,15);x.fillStyle=c;T.heart(-7,4,17);
    x.strokeStyle=c;x.lineWidth=1.2;x.beginPath();x.moveTo(-28,24);x.bezierCurveTo(-14,30,8,30,26,12);x.stroke();
  },
  warrior(x,c,a,T){ // crossed swords
    for(const s of [-1,1]){x.save();x.rotate(s*.72);x.fillStyle=c;T.poly([[-3,-26],[0,-33],[3,-26],[3,10],[-3,10]]);x.fillStyle=a;x.fillRect(-10,10,20,3.6);x.fillStyle=c;x.fillRect(-2.2,13.6,4.4,10);T.dot(0,25.5,3);x.restore();}
  },
  burst(x,c,a,T){ // 新人: a starburst with 新
    x.beginPath();for(let i=0;i<24;i++){const q=i*Math.PI/12,k=i%2?22:30;x.lineTo(Math.cos(q)*k,Math.sin(q)*k);}x.closePath();x.fill();
    x.fillStyle=a;x.font='800 22px Archive,"PingFang SC","Noto Sans CJK SC",sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText('新',0,1.5);x.textAlign='left';x.textBaseline='alphabetic';
  },
  flame(x,c,a,T){ // 热门: a flame
    x.beginPath();x.moveTo(0,-33);x.bezierCurveTo(6,-19,25,-10,21,10);x.bezierCurveTo(19,25,8,31,0,31);x.bezierCurveTo(-12,31,-23,23,-22,8);x.bezierCurveTo(-21,-4,-11,-8,-10,-21);x.bezierCurveTo(-5,-15,-2,-23,0,-33);x.fill();
    x.fillStyle=a;x.beginPath();x.moveTo(0,-2);x.bezierCurveTo(10,6,12,16,8,22);x.bezierCurveTo(5,27,-5,27,-8,22);x.bezierCurveTo(-11,16,-6,8,0,-2);x.fill();
  },
  reel(x,c,a,T){ // 经典老番: a film reel
    x.fillRect(4,19,28,9);x.fillStyle=a;for(let i=0;i<5;i++)x.fillRect(7+i*5.4,20.5,2.6,2);for(let i=0;i<5;i++)x.fillRect(7+i*5.4,24.5,2.6,2);
    x.fillStyle=c;T.dot(-2,-3,26);x.fillStyle=a;for(let i=0;i<6;i++){const q=i*Math.PI/3+.3;T.dot(-2+Math.cos(q)*14,-3+Math.sin(q)*14,6);}T.dot(-2,-3,3.5);
  },
};
function pictureTools(ctx){
  const T={
    poly(p){ctx.beginPath();p.forEach(([px,py],i)=>i?ctx.lineTo(px,py):ctx.moveTo(px,py));ctx.closePath();ctx.fill();},
    dot(px,py,r){ctx.beginPath();ctx.arc(px,py,r,0,TAU);ctx.fill();},
    star(px,py,r){ctx.beginPath();for(let i=0;i<10;i++){const q=i*Math.PI/5-Math.PI/2,k=i%2?r*.42:r;ctx.lineTo(px+Math.cos(q)*k,py+Math.sin(q)*k);}ctx.closePath();ctx.fill();},
    heart(px,py,s){ctx.beginPath();ctx.moveTo(px,py+s*.95);ctx.bezierCurveTo(px-s*1.35,py,px-s*.95,py-s*1.15,px,py-s*.45);ctx.bezierCurveTo(px+s*.95,py-s*1.15,px+s*1.35,py,px,py+s*.95);ctx.fill();},
  };
  return T;
}
// One picture, white with a soft coloured shadow, centred on (cx,cy).
function paintPicture(ctx,name,cx,cy,k,a,shadow){
  ctx.save();ctx.translate(cx,cy);ctx.scale(k,k);
  ctx.shadowColor=shadow;ctx.shadowBlur=4;ctx.shadowOffsetY=1.5;
  ctx.fillStyle='#ffffff';ctx.strokeStyle='#ffffff';ctx.lineJoin='round';
  PACK_PICTURES[name](ctx,'#ffffff',a,pictureTools(ctx));
  ctx.restore();
}
function paintJewel(ctx,name){
  const cx=52,cy=62,dark=name==='gold'?'#3a2206':'#1e0b45',rim=name==='gold'?'#ffe9a0':FOILS.purple[2];
  ctx.save();ctx.shadowColor='rgba(0,0,0,.45)';ctx.shadowBlur=6;ctx.shadowOffsetY=2;
  const d=ctx.createRadialGradient(cx-8,cy-10,2,cx,cy,30);d.addColorStop(0,shade(dark,.25));d.addColorStop(1,dark);ctx.fillStyle=d;ctx.beginPath();ctx.arc(cx,cy,29,0,TAU);ctx.fill();ctx.restore();
  ctx.strokeStyle=rim;ctx.lineWidth=1.6;ctx.beginPath();ctx.arc(cx,cy,29,0,TAU);ctx.stroke();ctx.lineWidth=.4;ctx.beginPath();ctx.arc(cx,cy,25.6,0,TAU);ctx.stroke();
  if(name==='gold'){ // crown
    const g=ctx.createLinearGradient(0,cy-18,0,cy+16);g.addColorStop(0,'#fff3b8');g.addColorStop(.5,'#f5c64e');g.addColorStop(1,'#c9891a');ctx.fillStyle=g;
    ctx.beginPath();ctx.moveTo(cx-19,cy+10);ctx.lineTo(cx-21,cy-10);ctx.lineTo(cx-10,cy);ctx.lineTo(cx,cy-17);ctx.lineTo(cx+10,cy);ctx.lineTo(cx+21,cy-10);ctx.lineTo(cx+19,cy+10);ctx.closePath();ctx.fill();
    ctx.fillRect(cx-19,cy+12,38,4.5);
    for(const [x,y] of [[cx-21,cy-11],[cx,cy-18],[cx+21,cy-11]]){ctx.beginPath();ctx.arc(x,y,2.6,0,TAU);ctx.fill();}
    ctx.fillStyle='#ff5a8a';ctx.beginPath();ctx.arc(cx,cy+3,2.6,0,TAU);ctx.fill();ctx.fillStyle='#5aa8ff';for(const x of [cx-10,cx+10]){ctx.beginPath();ctx.arc(x,cy+5,1.8,0,TAU);ctx.fill();}
  }else if(name==='superRare'){ // a cut gem
    const P=[[cx-10,cy-16],[cx+10,cy-16],[cx+20,cy-5],[cx,cy+20],[cx-20,cy-5]],F=[['#ffffff','#d9b8ff',[0,1,5]],['#c79bff','#8a4df0',[1,2,5]],['#9a5cf5','#5a22c0',[2,3,5]],['#b98cff','#6a30d0',[3,4,5]],['#f1e2ff','#b98cff',[4,0,5]]],Q=[...P,[cx,cy-5]];
    for(const [a,b,idx] of F){const g=ctx.createLinearGradient(cx-20,cy-16,cx+20,cy+20);g.addColorStop(0,a);g.addColorStop(1,b);ctx.fillStyle=g;ctx.beginPath();idx.forEach((i,k)=>k?ctx.lineTo(...Q[i]):ctx.moveTo(...Q[i]));ctx.closePath();ctx.fill();}
    ctx.strokeStyle='rgba(255,255,255,.8)';ctx.lineWidth=.5;ctx.beginPath();P.forEach((p,i)=>i?ctx.lineTo(...p):ctx.moveTo(...p));ctx.closePath();ctx.stroke();
  }else if(name==='rare'){ // a summoning prism
    const top=[cx,cy-21],bottom=[cx,cy+21],L=[cx-11,cy-3],R=[cx+11,cy-3],M=[cx+2,cy+1];
    for(const [pts,a,b] of [[[top,L,M],'#ffffff','#bfe0ff'],[[top,M,R],'#d9c8ff','#8f6cf0'],[[L,bottom,M],'#9fd0ff','#4f7ef0'],[[M,bottom,R],'#8f6cf0','#3d2a9a']]){
      const g=ctx.createLinearGradient(cx-11,cy-21,cx+11,cy+21);g.addColorStop(0,a);g.addColorStop(1,b);ctx.fillStyle=g;ctx.beginPath();pts.forEach((p,i)=>i?ctx.lineTo(...p):ctx.moveTo(...p));ctx.closePath();ctx.fill();
    }
    ctx.fillStyle='#ffffff';star4(ctx,cx+14,cy-15,3.4);star4(ctx,cx-15,cy+12,2.4);
  }else{ // ten cards: a fan and the number
    for(const [a,c] of [[-.42,'#8a55e0'],[-.14,'#b888f8'],[.14,'#d9b8ff'],[.42,'#f7e8ff']]){ctx.save();ctx.translate(cx,cy+16);ctx.rotate(a);ctx.fillStyle=c;ctx.strokeStyle='#2a0d5e';ctx.lineWidth=.6;ctx.beginPath();ctx.roundRect(-7,-33,14,20,1.6);ctx.fill();ctx.stroke();ctx.restore();}
    ctx.font='750 17px Archive,sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineWidth=2.4;ctx.strokeStyle='#1e0b45';ctx.strokeText('×10',cx,cy+10);ctx.fillStyle='#ffe9a0';ctx.fillText('×10',cx,cy+10);ctx.textAlign='left';ctx.textBaseline='alphabetic';
  }
}
// Famous packs: a spotlight star in a medallion; the media ones carry their medium's picture in a corner badge.
function paintFamousEmblem(ctx,look){
  const gold=look.kind.shelf==='gold',rim=gold?'#fff0b1':'#ebd7ff',ink=gold?'#4a2c05':'#2a0d5e';
  ctx.save();ctx.translate(52,63);
  const field=ctx.createRadialGradient(-8,-11,3,0,0,30);
  field.addColorStop(0,gold?'#9b5815':'#6938a3');field.addColorStop(1,ink);
  ctx.fillStyle=field;ctx.strokeStyle=rim;ctx.lineWidth=1.5;
  ctx.beginPath();ctx.arc(0,0,29,0,TAU);ctx.fill();ctx.stroke();
  ctx.lineWidth=.55;ctx.beginPath();ctx.arc(0,0,25.8,0,TAU);ctx.stroke();
  ctx.save();ctx.globalAlpha=.32;ctx.fillStyle=rim;
  for(let i=0;i<12;i++){ctx.rotate(TAU/12);ctx.beginPath();ctx.moveTo(-1.6,-6);ctx.lineTo(0,-25);ctx.lineTo(1.6,-6);ctx.closePath();ctx.fill();}
  ctx.restore();
  const relief=ctx.createLinearGradient(-12,-19,13,20);
  relief.addColorStop(0,'#ffffff');relief.addColorStop(.44,rim);relief.addColorStop(1,gold?'#cd8c35':'#a171e8');
  ctx.fillStyle=relief;ctx.shadowColor='rgba(0,0,0,.35)';ctx.shadowBlur=3;ctx.shadowOffsetY=1;
  pictureTools(ctx).star(0,1,19);ctx.shadowColor='transparent';
  ctx.fillStyle='#ffffff';star4(ctx,-14,-15,2.6);star4(ctx,16,-11,1.8);
  if(look.media){
    ctx.fillStyle=ink;ctx.strokeStyle=rim;ctx.lineWidth=1.2;ctx.beginPath();ctx.arc(21,18,11.5,0,TAU);ctx.fill();ctx.stroke();
    ctx.restore();paintPicture(ctx,look.media,73,81,.27,ink,'transparent');return;
  }
  ctx.fillStyle=rim;
  if(gold){ // a laurel
    for(const side of [-1,1]){ctx.save();ctx.scale(side,1);for(let i=0;i<5;i++){const angle=.55+i*.25,x=22*Math.sin(angle),y=22*Math.cos(angle);ctx.beginPath();ctx.ellipse(x,y,1.15,3.25,angle-.6,0,TAU);ctx.fill();}ctx.restore();}
  }else for(const x of [-21,21]){ctx.beginPath();ctx.moveTo(x,-3);ctx.lineTo(x+3,1);ctx.lineTo(x,5);ctx.lineTo(x-3,1);ctx.closePath();ctx.fill();}
  ctx.restore();
}
function paintFamousTitle(ctx,title,ink,back){
  const words=title.split(/\s+/),lines=[title];
  let size=8.5;
  ctx.font=`750 ${size}px Archive,sans-serif`;
  if(ctx.measureText(title).width>84&&words.length>1){
    let best=Infinity;
    for(let split=1;split<words.length;split++){
      const first=words.slice(0,split).join(' '),second=words.slice(split).join(' ');
      const width=Math.max(ctx.measureText(first).width,ctx.measureText(second).width);
      if(width<best){best=width;lines.splice(0,lines.length,first,second);}
    }
  }
  const width=Math.max(...lines.map(line=>ctx.measureText(line).width));
  if(width>84){size*=84/width;ctx.font=`750 ${size}px Archive,sans-serif`;}
  const center=back?77:106;
  if(!back){
    const w=Math.min(width,84)+10;
    ctx.fillStyle=rgba(ink,.93);ctx.strokeStyle='#ffffffbf';ctx.lineWidth=.5;
    ctx.beginPath();ctx.roundRect(52-w/2,96,w,21,4);ctx.fill();ctx.stroke();
  }
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=back?ink:'#ffffff';
  lines.forEach((line,i)=>ctx.fillText(line,52,center+(i-(lines.length-1)/2)*10));
  ctx.textAlign='left';ctx.textBaseline='alphabetic';
}
// A work pack shows the art of the work's most popular card through a window that fades into the ground.
function paintWorkArt(ctx,img,ink,trim){
  const x=15,y=29,w=74,h=64,iw=img.naturalWidth,ih=img.naturalHeight,k=Math.max(w/iw,h/ih),dw=iw*k,dh=ih*k;
  ctx.save();
  ctx.beginPath();ctx.roundRect(x,y,w,h,5);ctx.clip();
  ctx.fillStyle='rgba(255,255,255,.4)';ctx.fillRect(x,y,w,h);
  ctx.globalAlpha=.9;ctx.drawImage(img,x+(w-dw)/2,y+(h-dh)*(ih/iw>1.2?.08:.5),dw,dh);ctx.globalAlpha=1; // tall pictures keep the head
  const fade=ctx.createLinearGradient(0,y+h*.55,0,y+h);fade.addColorStop(0,rgba(ink,0));fade.addColorStop(1,rgba(ink,.55));ctx.fillStyle=fade;ctx.fillRect(x,y,w,h);
  const sheen=ctx.createLinearGradient(x,y,x+w,y+h);sheen.addColorStop(.25,'rgba(255,255,255,0)');sheen.addColorStop(.42,'rgba(255,255,255,.28)');sheen.addColorStop(.55,'rgba(255,255,255,0)');ctx.fillStyle=sheen;ctx.fillRect(x,y,w,h);
  ctx.restore();
  ctx.strokeStyle=rgba(trim,.95);ctx.lineWidth=.9;ctx.beginPath();ctx.roundRect(x,y,w,h,5);ctx.stroke();
}
// Without a picture: the first character of the title on a round badge.
function paintWorkBadge(ctx,ch,ink){
  ctx.save();ctx.translate(52,60);
  ctx.shadowColor='rgba(30,20,80,.3)';ctx.shadowBlur=5;ctx.shadowOffsetY=1.5;
  ctx.fillStyle='#ffffff';ctx.beginPath();ctx.arc(0,0,25,0,TAU);ctx.fill();
  ctx.shadowColor='transparent';
  ctx.strokeStyle=ink;ctx.lineWidth=1.4;ctx.beginPath();ctx.arc(0,0,21.5,0,TAU);ctx.stroke();
  ctx.fillStyle=ink;ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.font=`800 ${/[㐀-鿿]/.test(ch)?27:30}px Archive,"PingFang SC","Noto Sans CJK SC",sans-serif`;
  ctx.fillText(ch,0,1.5);
  ctx.restore();
}
// The top card's picture loads in the background; when it arrives, every cached picture of that work's packs is repainted.
const workArt=new Map();
function workPackArt(key){
  const id=ANIME.workTopCard(key);
  if(id===null||!AnimeFace.hasArt(id))return null;
  let entry=workArt.get(id);
  if(!entry){
    const img=new Image();entry={img,ready:false};workArt.set(id,entry);
    img.onload=()=>{entry.ready=true;refreshWorkPack(id);};
    img.onerror=()=>{};
    img.crossOrigin='anonymous';img.src=AnimeFace.artUrl(id); // becomes a WebGL texture
  }
  return entry.ready?entry.img:null;
}
function refreshWorkPack(id){
  const mine=key=>ANIME.workTopCard(String(key).split('|')[0])===id;
  for(const key of [...packLabels.keys()])if(mine(key))packLabels.delete(key);
  for(const key of [...packThumbs.keys()])if(mine(key))packThumbs.delete(key);
  for(const key of [...miniCache.keys()])if(mine(key))miniCache.delete(key);
  if(miniPack.ok)for(const key of [...miniPack.tex.keys()])if(mine(key)){miniPack.tex.get(key).forEach(t=>miniPack.gl.deleteTexture(t));miniPack.tex.delete(key);}
  if(Array.isArray(swap3d.layers))for(const layer of swap3d.layers)if(layer.key&&mine(layer.key))layer.key=null;
  for(const item of miniPack.items)if(mine(item.key))item.drawnAt=0;
  kickMini();
  if(mine(pack3d.packKey)){paintPackTextures();wakePack();if(pack3d.fallback&&!pack3d.fallback.hidden)pack3d.fallback.src=packThumb(pack3d.packKey);}
  document.dispatchEvent(new CustomEvent('workart',{detail:id}));
}
function paintLabel(canvas,back,packKey=pack3d.packKey){
  const ctx=canvas.getContext('2d'),s=canvas.width/104,look=packLook(packKey),{name,kind,family,foil,tint}=look;
  ctx.setTransform(s,0,0,s,0,0);
  if(foil)paintFoil(ctx,104,150,foil,back?11:7);
  else if(family==='symbol')paintPattern(ctx,104,150,name);
  else if(tint)paintPastel(ctx,104,150,tint,back?11:7);
  else paintSpace(ctx,104,150,back?11:7);
  const ink=foil?FOILS[foil][1]:tint?tint[2]:'#1a1830';
  const edge=foil?rgba(FOILS[foil][1],.62):tint?rgba(tint[2],.34):'rgba(4,5,24,.4)',line=foil?'rgba(255,255,255,.9)':'rgba(255,255,255,.75)';
  for(const y of [0,137]){ctx.fillStyle=edge;ctx.fillRect(0,y,104,13);}
  ctx.fillStyle=line;ctx.fillRect(0,13,104,.35);ctx.fillRect(0,136.65,104,.35);
  ctx.textBaseline='alphabetic';
  if(foil){ctx.strokeStyle=rgba(FOILS[foil][2],.9);ctx.lineWidth=.9;ctx.strokeRect(4.5,17.5,95,115);ctx.strokeStyle=rgba(FOILS[foil][1],.5);ctx.lineWidth=.35;ctx.strokeRect(6.3,19.3,91.4,111.4);}
  if(back){
    ctx.strokeStyle=line;ctx.lineWidth=.35;if(!foil)ctx.strokeRect(8,24,88,104);
    if(kind.famous||family==='work')paintFamousTitle(ctx,kind.name,ink,true);
    else{if(family==='base'){ctx.save();ctx.globalAlpha=.32;paintSigil(ctx,52,78,30,SIGILS.pack);ctx.restore();}ctx.fillStyle=foil?ink:'#ffffff';ctx.font='750 7px Archive,sans-serif';spacedText(ctx,kind.name,52,78,2);}
    return;
  }
  if(family==='work'){
    const art=workPackArt(packKey);
    if(art)paintWorkArt(ctx,art,ink,foil?FOILS[foil][2]:'#ffffff');
    else paintWorkBadge(ctx,ANIME.packBadge(packKey)??'作',ink);
  }
  else if(family==='symbol')paintSymbol(ctx,name);
  else if(family==='jewel')paintJewel(ctx,name);
  else if(family==='famous')paintFamousEmblem(ctx,look);
  else if(family==='icon')paintPicture(ctx,look.icon,52,62,1,tint[1],rgba(tint[2],.45));
  else paintSigil(ctx,52,60,30,SIGILS.pack);
  // name plate
  const title=kind.name,count=packCards(packKey)+'张';
  if(kind.famous||family==='work')paintFamousTitle(ctx,title,ink,false);
  else{
    const n=[...title].length;let size=n<=3?12:n===4?10.5:n===5?9:7.6,sp=n<=3?1.4:.5;
    ctx.font=`750 ${size}px Archive,sans-serif`;let tw=ctx.measureText(title).width+(n-1)*sp;
    while(tw>86&&size>5){size*=.92;sp=0;ctx.font=`750 ${size}px Archive,sans-serif`;tw=ctx.measureText(title).width;} // longer names
    ctx.fillStyle=foil||tint?rgba(ink,.86):'rgba(6,6,26,.5)';ctx.beginPath();ctx.roundRect(52-tw/2-5,100,tw+10,15,3);ctx.fill();
    ctx.strokeStyle='rgba(255,255,255,.75)';ctx.lineWidth=.4;ctx.stroke();
    ctx.fillStyle='#ffffff';ctx.textAlign='left';{let x=52-tw/2;for(const ch of title){ctx.fillText(ch,x,107.5+size*.36);x+=ctx.measureText(ch).width+sp;}}
  }
  // how many cards
  ctx.font='750 7px Archive,sans-serif';const cw=ctx.measureText(count).width+6;
  ctx.fillStyle='#ffffff';ctx.beginPath();ctx.roundRect(98-cw,17,cw,10.5,2.4);ctx.fill();
  ctx.fillStyle=ink;ctx.fillText(count,101-cw,25);
  paintTierRow(ctx,52,123.5,packTiers(packKey),kind.famous?1.65:1);
}
const PACK_VS=`
attribute vec3 aP;
uniform mat3 uM;uniform float uTear,uPass,uFly,uAspect,uKappa,uScale;
varying vec2 vUV;varying float vSide,vTheta;
const float HH=1.4423;const float V0=.118;
float pillow(vec2 uv){float x=abs(uv.x*2.-1.);float fu=pow(max(1.-x*x*x,0.),.7);float gv=smoothstep(.085,.22,uv.y)*smoothstep(.915,.78,uv.y);return .17*fu*gv+.004;}
void main(){
  vec2 uv=aP.xy;
  vec3 p=vec3(uv.x*2.-1.,(1.-2.*uv.y)*HH,aP.z*pillow(uv));
  float th=0.;
  if(uPass>.5){
    float px=uTear*2.-1.,yl=(1.-2.*V0)*HH,d=max(0.,px-p.x),k=max(uKappa,.001),h=p.y-yl;
    th=k*d;
    if(d>0.){p.xy=vec2(px,yl)+vec2(-sin(th)/k,(1.-cos(th))/k)+h*vec2(sin(th),cos(th));p.z+=d*.24;}
    p.xy+=uFly*vec2(1.5,2.4);p.z+=uFly*.9;
  }
  vTheta=th;vUV=uv;vSide=aP.z;
  vec3 q=uM*(p*uScale);
  float w=9.-q.z;
  gl_Position=vec4(q.x*4.333/uAspect,q.y*4.333,-q.z*.3,w);
}`;
const PACK_FS=`
precision highp float;
uniform sampler2D uTex,uTexB;uniform mat3 uM;uniform float uTear,uPass,uTime,uAlpha;uniform vec3 uGlow;
varying vec2 vUV;varying float vSide,vTheta;
const float HH=1.4423;const float V0=.118;
float tri(float x){return abs(fract(x)-.5)*2.;}
float pillow(vec2 uv){float x=abs(uv.x*2.-1.);float fu=pow(max(1.-x*x*x,0.),.7);float gv=smoothstep(.085,.22,uv.y)*smoothstep(.915,.78,uv.y);return .17*fu*gv+.004;}
float height(vec2 uv,float side){
  float h=pillow(uv);
  float seal=1.-smoothstep(.083,.092,uv.y)*smoothstep(.917,.908,uv.y);
  h+=seal*.0055*sin(uv.x*276.46);
  float dS=min(abs(uv.y-.09),abs(uv.y-.91));
  h+=(1.-seal)*.0024*sin(uv.x*58.+sin(uv.y*9.)*1.6)*exp(-dS*11.);
  h+=.0035*sin(uv.x*7.+uv.y*5.+sin(uv.y*11.)*2.);
  return h;
}
void main(){
  vec2 uv=vUV;
  float zz=.011*tri(uv.x*26.);
  if(uv.y<zz||uv.y>1.-zz)discard;
  float jag=V0+.008*(tri(uv.x*23.7)-.5)+.005*(tri(uv.x*61.3+.3)-.5);
  bool strip=uv.y<jag;
  if(uPass<.5){if(strip&&uv.x<uTear)discard;}else{if(!strip||uv.x>uTear)discard;}
  float e=.0022;
  float hx=(height(uv+vec2(e,0.),vSide)-height(uv-vec2(e,0.),vSide))/(4.*e);
  float hy=-(height(uv+vec2(0.,e),vSide)-height(uv-vec2(0.,e),vSide))/(4.*e*HH);
  vec3 N=normalize(vec3(-hx,-hy,1.));
  if(uPass>.5){float c=cos(vTheta),s=sin(vTheta);N.xy=vec2(N.x*c+N.y*s,-N.x*s+N.y*c);}
  if(vSide<0.)N=-N;
  vec3 Nw=normalize(uM*N);
  bool inner=Nw.z<0.;
  if(inner)Nw=-Nw;
  vec3 alb=vSide>0.?texture2D(uTex,uv).rgb:texture2D(uTexB,vec2(1.-uv.x,uv.y)).rgb;
  vec3 L1=normalize(vec3(-.5,.75,.8)),L2=normalize(vec3(.75,.15,.5)),V=vec3(0.,0.,1.);
  float diff=.5+.5*max(dot(Nw,L1),0.)+.12*max(dot(Nw,L2),0.);
  float sp=pow(max(dot(Nw,normalize(L1+V)),0.),70.)*1.1+pow(max(dot(Nw,normalize(L2+V)),0.),22.)*.22;
  vec3 R=reflect(-V,Nw);
  float env=pow(.5+.5*sin(R.y*7.+R.x*3.5+1.2),7.)*.27+pow(.5+.5*sin(R.x*5.-R.y*2.+3.),10.)*.12;
  float fres=pow(1.-Nw.z,3.);
  vec3 col=alb*diff+(sp+env)*vec3(1.,.97,.92)+fres*vec3(.62,.68,1.)*.38;
  if(inner)col=vec3(.74,.76,.9)*(.3+.45*diff)+uGlow*.75+sp*.3;
  float edge=smoothstep(.0055,.0,abs(uv.y-jag))*step(uv.x,uTear+.004);
  col=mix(col,vec3(.96,.95,1.),edge*.85);
  gl_FragColor=vec4(col*uAlpha,uAlpha);
}`;
// Bounded rendering caches and mobile GPU budget; no changes to card or reward generation.
const mobileRender=matchMedia('(pointer:coarse)').matches||/iPhone|iPad|iPod|Android/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const renderDpr=()=>Math.min(devicePixelRatio||1,mobileRender?1.25:2,Math.sqrt((mobileRender?1100000:3500000)/Math.max(1,innerWidth*innerHeight)));
function cachePut(map,key,value,limit,dispose){if(map.has(key))map.delete(key);map.set(key,value);while(map.size>limit){const k=map.keys().next().value;const old=map.get(k);map.delete(k);if(dispose)dispose(old);}return value;}
function cacheGet(map,key){if(!map.has(key))return undefined;const v=map.get(key);map.delete(key);map.set(key,v);return v;}
const pack3d={packKey:'base:1',ok:false,gl:null,face:0,spin:1,fly:0,flyStart:0,glow:[.5,.55,.8],last:0,raf:0,count:0};
function initPack3d(){
  const canvas=byId('pack3d');
  try{
    const gl=canvas.getContext('webgl',{alpha:true,antialias:true,premultipliedAlpha:true});
    if(!gl)return false;
    const compile=(type,src)=>{const sh=gl.createShader(type);gl.shaderSource(sh,src);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(sh));return sh;};
    const prog=gl.createProgram();
    gl.attachShader(prog,compile(gl.VERTEX_SHADER,PACK_VS));gl.attachShader(prog,compile(gl.FRAGMENT_SHADER,PACK_FS));
    gl.bindAttribLocation(prog,0,'aP');gl.linkProgram(prog);
    if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(prog));
    gl.useProgram(prog);
    const NU=44,NV=72,verts=[];
    for(const side of [1,-1])for(let j=0;j<NV;j++)for(let i=0;i<NU;i++){
      const u0=i/NU,u1=(i+1)/NU,v0=j/NV,v1=(j+1)/NV;
      verts.push(u0,v0,side,u1,v0,side,u1,v1,side,u0,v0,side,u1,v1,side,u0,v1,side);
    }
    pack3d.count=verts.length/3;
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(verts),gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,0,0);
    pack3d.u={};
    for(const name of ['uM','uTear','uPass','uFly','uAspect','uKappa','uScale','uTime','uAlpha','uGlow','uTex','uTexB'])pack3d.u[name]=gl.getUniformLocation(prog,name);
    pack3d.tex=[gl.createTexture(),gl.createTexture()];
    gl.uniform1i(pack3d.u.uTex,0);gl.uniform1i(pack3d.u.uTexB,1);
    gl.enable(gl.DEPTH_TEST);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.clearColor(0,0,0,0);
    pack3d.gl=gl;pack3d.canvas=canvas;pack3d.ok=true;
    paintPackTextures();
    if(!canvas._recoverBound){canvas._recoverBound=true;canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();pack3d.ok=false;showPackFallback();});canvas.addEventListener('webglcontextrestored',()=>{if(initPack3d()){hidePackFallback();wakePack();}});}
    return true;
  }catch(error){pack3d.ok=false;return false;}
}
// Painted pack labels (front, back), kept for the packs the player owns so a swap never has to paint mid-animation.
const packLabels=new Map();
function packLabelPair(key){
  let pair=cacheGet(packLabels,key);
  if(!pair){pair=[false,true].map(back=>{const c=document.createElement('canvas');c.width=c.height=1024;paintLabelSquare(c,back,key);return c;});cachePut(packLabels,key,pair,mobileRender?4:6);}
  return pair;
}
let labelWarmTimer=0;
function warmPackLabels(keys){
  clearTimeout(labelWarmTimer);
  if(document.hidden)return;
  const warm=[pack3d.packKey,...keys.filter(k=>k!==pack3d.packKey)].slice(0,4);
  const next=()=>{
    if(document.hidden||screen!=='home')return;
    if(opening||grip||swapping||chestBusy||dialog.open||performance.now()<miniInputUntil){labelWarmTimer=setTimeout(next,300);return;}
    const key=warm.find(k=>!packLabels.has(k));
    if(key){packLabelPair(key);labelWarmTimer=setTimeout(next,220);return;}
  };
  labelWarmTimer=setTimeout(next,1000);
}
function uploadPackTexture(gl,tex,source){
  gl.bindTexture(gl.TEXTURE_2D,tex);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
}
function paintPackTextures(){
  if(!pack3d.ok){if(pack3d.fallback)showPackFallback();return;}
  const gl=pack3d.gl,pair=packLabelPair(pack3d.packKey);
  [false,true].forEach((back,i)=>{
    const c=pair[i];
    gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,pack3d.tex[i]);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,c);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  });
}
function paintLabelSquare(square,back,key=pack3d.packKey){
  const label=document.createElement('canvas');label.width=Math.round(square.width*.8125);label.height=Math.round(square.width*1.171875);
  paintLabel(label,back,key);
  square.getContext('2d').drawImage(label,0,0,square.width,square.height);
}
function showPackFallback(){const c=byId('pack3d');if(!pack3d.fallback){const img=document.createElement('img');img.className='pack-fallback';img.alt='';c.insertAdjacentElement('afterend',img);pack3d.fallback=img;}pack3d.canvas=c;pack3d.fallback.src=packThumb(pack3d.packKey);pack3d.fallback.hidden=false;c.style.visibility='hidden';}
function hidePackFallback(){if(pack3d.fallback){pack3d.fallback.remove();pack3d.fallback=null;}byId('pack3d').style.visibility='';}
function sizePack3d(){
  if(!pack3d.ok)return;
  const c=pack3d.canvas,dpr=Math.min(window.devicePixelRatio||1,2);
  const w=Math.round(c.clientWidth*dpr),h=Math.round(c.clientHeight*dpr);
  if(w&&h&&(c.width!==w||c.height!==h)){c.width=w;c.height=h;}
}
function drawPack3d(now){
  const gl=pack3d.gl,u=pack3d.u,c=pack3d.canvas;
  sizePack3d();
  if(!c.width||!c.height)return;
  const t=now/1000,dt=Math.min(.05,Math.max(0,(now-pack3d.last)/1000));pack3d.last=now;
  const still=motion.matches;
  const target=grip||progress>0||opening?1:0;
  pack3d.face+=(target-pack3d.face)*(still?1:1-Math.exp(-dt*11));
  pack3d.spin*=still?0:Math.exp(-dt*3.4);
  if(pack3d.spin<.001)pack3d.spin=0;
  const loose=1-pack3d.face;
  const yaw=(still?0:.44*Math.sin(t*.85))*loose-6.2*pack3d.spin*pack3d.spin;
  const pitch=(still?0:.09*Math.sin(t*.6+1)-.05)*loose,roll=-.07*loose;
  const cy=Math.cos(yaw),sy=Math.sin(yaw),cx=Math.cos(pitch),sx=Math.sin(pitch),cz=Math.cos(roll),sz=Math.sin(roll);
  // M = Ry * Rx * Rz, column-major
  const m=[cy*cz+sy*sx*sz,cx*sz,-sy*cz+cy*sx*sz, -cy*sz+sy*sx*cz,cx*cz,sy*sz+cy*sx*cz, sy*cx,-sx,cy*cx];
  pack3d.fly=pack3d.flyStart?Math.min(1,Math.pow((now-pack3d.flyStart)/430,1.4)):0;
  gl.viewport(0,0,c.width,c.height);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  gl.uniformMatrix3fv(u.uM,false,m);
  gl.uniform1f(u.uAspect,c.width/c.height);gl.uniform1f(u.uTear,progress);gl.uniform1f(u.uKappa,.55+1.25*progress);
  gl.uniform1f(u.uScale,1-.45*pack3d.spin);gl.uniform1f(u.uTime,t);
  const shine=Math.min(1,progress*3);
  gl.uniform3f(u.uGlow,pack3d.glow[0]*shine,pack3d.glow[1]*shine,pack3d.glow[2]*shine);
  gl.uniform1f(u.uPass,0);gl.uniform1f(u.uFly,0);gl.uniform1f(u.uAlpha,1);
  gl.drawArrays(gl.TRIANGLES,0,pack3d.count);
  if(progress>0&&pack3d.fly<1){
    gl.uniform1f(u.uPass,1);gl.uniform1f(u.uFly,pack3d.fly);gl.uniform1f(u.uAlpha,1-pack3d.fly);
    gl.drawArrays(gl.TRIANGLES,0,pack3d.count);
  }
}
/* light and motes pouring out of the torn mouth, drawn behind the pack */
const MOUTH_COLORS=[['#c9d3e6','#e6ecf6','#a9b7d0'],['#2f7bff','#6fb0ff','#9ccbff'],['#8b4dff','#b98cff','#ff6fd0'],['#ff9f0a','#ffc93c','#ff7a1a'],['#ff3d7f','#ff9f0a','#ffd60a','#22d39a','#2f9bff','#a855f7']];
let motes=[],moteLast=0,moteBurst=0;
function drawMouthLight(now){
  const c=byId('ribbons'),ctx=c.getContext('2d'),dpr=Math.min(window.devicePixelRatio||1,2);
  const w=Math.round(c.clientWidth*dpr),h=Math.round(c.clientHeight*dpr);
  if(c.width!==w||c.height!==h){c.width=w;c.height=h;}
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,c.clientWidth,c.clientHeight);
  const dt=Math.min(.05,Math.max(0,(now-moteLast)/1000));moteLast=now;
  if(motion.matches||(progress<=0&&!motes.length))return;
  const box=c.getBoundingClientRect(),pr=pouch.getBoundingClientRect();
  const colors=MOUTH_COLORS[glowTier()],burst=pack3d.flyStart?Math.min(1,(now-pack3d.flyStart)/420):0,eb=1-Math.pow(1-burst,3);
  const x0=pr.x-box.x+pr.width*.04,x1=pr.x-box.x+pr.width*Math.max(.1,progress*.97),y=pr.y-box.y+pr.height*.135;
  if(progress>0){
    const shine=Math.min(1,progress*3)*(1-burst*.5),rays=11,span=x1-x0;
    for(let i=0;i<rays;i++){
      const f=(i+.5)/rays,bx=x0+span*f,color=colors[i%colors.length];
      const angle=-Math.PI/2+(f-.5)*(.55+eb*1.5)+Math.sin(now*.0014+i*2.1)*.07;
      const length=pr.height*(.3+.55*progress)*(1+.25*Math.sin(now*.003+i*1.7))+eb*innerHeight*.9;
      const dx=Math.cos(angle),dy=Math.sin(angle),near=span/rays*.6,far=near+length*(.07+eb*.05);
      const g=ctx.createLinearGradient(bx,y,bx+dx*length,y+dy*length);
      g.addColorStop(0,rgba(color,.62*shine));g.addColorStop(.35,rgba(color,.3*shine));g.addColorStop(1,rgba(color,0));
      ctx.fillStyle=g;ctx.beginPath();
      ctx.moveTo(bx+dy*near,y-dx*near);ctx.lineTo(bx+dx*length+dy*far,y+dy*length-dx*far);ctx.lineTo(bx+dx*length-dy*far,y+dy*length+dx*far);ctx.lineTo(bx-dy*near,y+dx*near);
      ctx.closePath();ctx.fill();
    }
    const cxm=(x0+x1)/2,glow=ctx.createRadialGradient(cxm,y,0,cxm,y,span*.7+20);
    glow.addColorStop(0,`rgba(255,255,255,${.9*shine})`);glow.addColorStop(.3,rgba(colors[0],.5*shine));glow.addColorStop(1,rgba(colors[0],0));
    ctx.fillStyle=glow;ctx.fillRect(x0-60,y-70,span+120,110);
    let spawn=dt*(30+90*progress)*(grip||opening?1:.4);
    if(pack3d.flyStart&&moteBurst!==pack3d.flyStart){moteBurst=pack3d.flyStart;spawn+=110;}
    for(let n=Math.floor(spawn)+(Math.random()<spawn%1?1:0);n>0;n--){
      const fast=!!pack3d.flyStart,a=-Math.PI/2+(Math.random()-.5)*(fast?2.2:1),v=(fast?260:70)+Math.random()*(fast?620:170);
      motes.push({x:x0+Math.random()*span,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,age:0,life:.5+Math.random()*.9,size:1.2+Math.random()*3.4,color:colors[Math.floor(Math.random()*colors.length)],star:Math.random()<.22});
    }
  }
  motes=motes.filter(m=>(m.age+=dt)<m.life);if(motes.length>(mobileRender?110:230))motes.splice(0,motes.length-(mobileRender?110:230));
  for(const m of motes){
    m.vx*=Math.exp(-1.6*dt);m.vy=m.vy*Math.exp(-1.6*dt)+60*dt;m.x+=m.vx*dt;m.y+=m.vy*dt;
    const t=m.age/m.life,alpha=t<.15?t/.15:1-(t-.15)/.85,r=m.size*(1.2-.5*t);
    ctx.globalAlpha=alpha;ctx.fillStyle=m.color;ctx.beginPath();
    if(m.star){const k=r*2.4;ctx.moveTo(m.x,m.y-k);ctx.quadraticCurveTo(m.x,m.y,m.x+k,m.y);ctx.quadraticCurveTo(m.x,m.y,m.x,m.y+k);ctx.quadraticCurveTo(m.x,m.y,m.x-k,m.y);ctx.quadraticCurveTo(m.x,m.y,m.x,m.y-k);}
    else ctx.arc(m.x,m.y,r,0,TAU);
    ctx.fill();
  }
  ctx.globalAlpha=1;
}
function packFrame(now){
  pack3d.raf=0;
  if(screen!=='home'||document.hidden)return;
  // while nobody touches the pack it only sways, so it is drawn at 30 frames a second to keep the phone cool
  const idle=progress<=0&&!grip&&!motes.length&&!stage.classList.contains('opening')&&!stage.classList.contains('swapping');
  if(!idle||!pack3d.active)pack3d.active=now;
  if(idle&&now-(pack3d.drawn??0)<40){pack3d.raf=requestAnimationFrame(packFrame);return;}
  pack3d.drawn=now;
  if(pack3d.ok&&!stage.classList.contains('swapping'))drawPack3d(now);
  if(progress>0||motes.length||pack3d.mouthDirty){drawMouthLight(now);pack3d.mouthDirty=progress>0||motes.length>0;}
  if(!motion.matches||progress>0||motes.length||pack3d.face>.01&&pack3d.face<.99)pack3d.raf=requestAnimationFrame(packFrame);
}
function wakePack(){pack3d.active=performance.now();stage?.classList.remove('resting');if(!pack3d.raf)pack3d.raf=requestAnimationFrame(packFrame);}

// Flat pictures of a pack's front, for the tray and the market shelf.
const packThumbs=new Map();
function packThumb(key){
  if(!packThumbs.has(key)){const c=document.createElement('canvas');c.width=312;c.height=450;paintLabel(c,false,key);cachePut(packThumbs,key,c.toDataURL(),mobileRender?18:36);}
  return packThumbs.get(key);
}

/* Small packs (tray, market) use the same foil shader: one hidden WebGL canvas draws each of them in turn. */
const miniPack={ok:false,items:new Set(),tex:new Map(),raf:0,W:300,H:400};
function initMiniPack(){
  if(miniPack.tried)return miniPack.ok;miniPack.tried=true;
  try{
    const canvas=miniPack.canvas||document.createElement('canvas');canvas.width=miniPack.W;canvas.height=miniPack.H;
    const gl=canvas.getContext('webgl',{alpha:true,antialias:true,premultipliedAlpha:true,preserveDrawingBuffer:true});
    if(!gl)return false;
    const compile=(type,src)=>{const sh=gl.createShader(type);gl.shaderSource(sh,src);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(sh));return sh;};
    const prog=gl.createProgram();gl.attachShader(prog,compile(gl.VERTEX_SHADER,PACK_VS));gl.attachShader(prog,compile(gl.FRAGMENT_SHADER,PACK_FS));
    gl.bindAttribLocation(prog,0,'aP');gl.linkProgram(prog);if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(prog));
    gl.useProgram(prog);
    const NU=30,NV=48,verts=[];
    for(const side of [1,-1])for(let j=0;j<NV;j++)for(let i=0;i<NU;i++){const u0=i/NU,u1=(i+1)/NU,v0=j/NV,v1=(j+1)/NV;verts.push(u0,v0,side,u1,v0,side,u1,v1,side,u0,v0,side,u1,v1,side,u0,v1,side);}
    miniPack.count=verts.length/3;
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(verts),gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,0,0);
    miniPack.u={};for(const name of ['uM','uTear','uPass','uFly','uAspect','uKappa','uScale','uTime','uAlpha','uGlow','uTex','uTexB'])miniPack.u[name]=gl.getUniformLocation(prog,name);
    gl.uniform1i(miniPack.u.uTex,0);gl.uniform1i(miniPack.u.uTexB,1);
    gl.enable(gl.DEPTH_TEST);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.clearColor(0,0,0,0);
    Object.assign(miniPack,{ok:true,gl,canvas});
    if(!canvas._recoverBound){canvas._recoverBound=true;canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();miniPack.ok=false;miniPack.tex.clear();});
    canvas.addEventListener('webglcontextrestored',()=>{miniPack.tried=false;miniPack.ok=false;miniPack.tex.clear();if(initMiniPack()){for(const item of miniPack.items)if(item.fallback||!item.drawnAt)item.drawnAt=0;kickMini();}});}
    return true;
  }catch(error){miniPack.ok=false;return false;}
}
function miniTextures(key){
  if(miniPack.tex.has(key))return cacheGet(miniPack.tex,key);
  const gl=miniPack.gl,pair=[false,true].map(back=>{
    const c=document.createElement('canvas');c.width=c.height=512;paintLabelSquare(c,back,key);
    const t=gl.createTexture();gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,c);gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    return t;});
  cachePut(miniPack.tex,key,pair,mobileRender?8:16,old=>old.forEach(t=>gl.deleteTexture(t)));return pair;
}
function drawMini(item,now){
  const gl=miniPack.gl,u=miniPack.u,t=now/1000,ph=item.phase,still=motion.matches;
  const [front,back]=miniTextures(item.key);
  gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,front);gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,back);
  const lift=item.canvas.matches?.(':hover')?1:0;
  const yaw=still?0:.38*Math.sin(t*.8+ph),pitch=still?0:.08*Math.sin(t*.55+ph*1.7)-.05,roll=item.roll;
  const cy=Math.cos(yaw),sy=Math.sin(yaw),cx=Math.cos(pitch),sx=Math.sin(pitch),cz=Math.cos(roll),sz=Math.sin(roll);
  gl.viewport(0,0,miniPack.W,miniPack.H);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  gl.uniformMatrix3fv(u.uM,false,[cy*cz+sy*sx*sz,cx*sz,-sy*cz+cy*sx*sz,-cy*sz+sy*sx*cz,cx*cz,sy*sz+cy*sx*cz,sy*cx,-sx,cy*cx]);
  gl.uniform1f(u.uAspect,miniPack.W/miniPack.H);gl.uniform1f(u.uTear,0);gl.uniform1f(u.uKappa,.55);gl.uniform1f(u.uScale,1.32+lift*.05);gl.uniform1f(u.uTime,t+ph*3);
  gl.uniform3f(u.uGlow,0,0,0);gl.uniform1f(u.uPass,0);gl.uniform1f(u.uFly,0);gl.uniform1f(u.uAlpha,1);
  gl.drawArrays(gl.TRIANGLES,0,miniPack.count);
  const c=item.canvas,ctx=item.ctx;
  if(c.width!==Math.round(c.clientWidth*2)){c.width=Math.round(c.clientWidth*2);c.height=Math.round(c.clientHeight*2);}
  ctx.clearRect(0,0,c.width,c.height);ctx.drawImage(miniPack.canvas,0,0,c.width,c.height);
  // keep the finished picture, so the tray can be rebuilt without reading the GPU again
  const keep=document.createElement('canvas');keep.width=c.width;keep.height=c.height;keep.getContext('2d').drawImage(c,0,0);cachePut(miniCache,item.key+'|'+item.phase+'|'+c.width,keep,mobileRender?24:48);
}
// Small packs are rendered once each (a 3D render copied off the GPU every frame was what made phones hot);
// their gentle sway is a CSS animation on the finished picture. A pack is redrawn only when it first shows or changes size.
const miniSeen=new WeakMap(),miniWatch='IntersectionObserver' in window?new IntersectionObserver(entries=>{for(const e of entries)miniSeen.set(e.target,e.isIntersecting);kickMini();}):null;
const miniCache=new Map();
// Let touch/click processing run before optional thumbnail work. This is independent of the chest lock.
let miniInputUntil=0,miniInputTimer=0;
for(const event of ['touchstart','touchend','pointerdown','pointerup'])document.addEventListener(event,()=>{miniInputUntil=performance.now()+160;},{capture:true,passive:true});
function kickMini(){if(!miniPack.raf&&miniPack.items.size&&!document.hidden)miniPack.raf=requestAnimationFrame(miniLoop);}
function miniLoop(now){
  miniPack.raf=0;let left=false,rendered=0,more=false;
  for(const item of [...miniPack.items]){
    if(!item.canvas.isConnected){miniPack.items.delete(item);miniWatch?.unobserve(item.canvas);continue;}
    const c=item.canvas;
    // Hidden views are not measured, painted, or used to invalidate a previously drawn canvas.
    if(c.closest('[hidden]'))continue;
    if(miniSeen.get(c)===false){left=true;continue;}
    const w=Math.round(c.clientWidth*2);
    if(item.drawnAt===w&&w)continue;
    if(c.offsetParent===null||!w){left=true;continue;}
    if(performance.now()<miniInputUntil){clearTimeout(miniInputTimer);miniInputTimer=setTimeout(kickMini,Math.ceil(miniInputUntil-performance.now())+1);continue;}
    const kept=cacheGet(miniCache,item.key+'|'+item.phase+'|'+w);
    if(kept){if(c.width!==w){c.width=w;c.height=Math.round(c.clientHeight*2);}item.ctx.clearRect(0,0,c.width,c.height);item.ctx.drawImage(kept,0,0);item.fallback=false;}
    else if(rendered>=(mobileRender?1:2)){more=true;continue;}
    else{
      rendered++;if(!miniPack.tried)initMiniPack();
      if(miniPack.ok&&!miniPack.gl.isContextLost()){drawMini(item,(item.phase*1.3+.6)*1000);item.fallback=false;}
      else{const img=new Image(),key=item.key,h=Math.round(c.clientHeight*2);item.fallback=true;img.onload=()=>{if(c.isConnected&&item.key===key&&key===c.dataset.mini&&item.fallback){if(c.width!==w){c.width=w;c.height=h;}item.ctx.clearRect(0,0,c.width,c.height);item.ctx.drawImage(img,c.width*.10,c.height*.05,c.width*.8,c.height*.9);}};img.src=packThumb(key);}
    }
    item.drawnAt=w;
  }
  if(more)kickMini();
  if(left&&!miniWatch&&!document.hidden){clearTimeout(miniPack.retry);miniPack.retry=setTimeout(kickMini,400);} // IntersectionObserver wakes visible items
}
document.addEventListener('visibilitychange',kickMini);
addEventListener('resize',kickMini);
function unmountMiniPack(canvas){
  if(!canvas)return;
  for(const item of miniPack.items)if(item.canvas===canvas){miniPack.items.delete(item);miniWatch?.unobserve(canvas);break;}
}
function mountMiniPack(canvas,key,phase=0,roll=0){
  miniPack.items.add({canvas,ctx:canvas.getContext('2d'),key,phase,roll});miniWatch?.observe(canvas);
  canvas.classList.add('mini-sway');canvas.style.setProperty('--ph',(-phase*1.7%5).toFixed(2)+'s');
  if(!miniPack.raf)miniPack.raf=requestAnimationFrame(miniLoop);
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&miniPack.items.size&&!miniPack.raf)miniPack.raf=requestAnimationFrame(miniLoop);});

/* Pack swap: both packs stay real 3D the whole way. Each flies on its own full-screen layer with the same shader,
   starting from exactly the pose it had and ending on exactly the pose it will have, so the hand-off is invisible. */
const swap3d={layers:null,busy:false};
function swapLayer(forChest=false){
  const canvas=document.createElement('canvas');canvas.className='swap-layer';canvas.hidden=true;document.body.appendChild(canvas);
  const gl=canvas.getContext('webgl',{alpha:true,antialias:true,premultipliedAlpha:true});
  if(!gl){canvas.remove();return null;}
  try{
  const compile=(type,src)=>{const sh=gl.createShader(type);gl.shaderSource(sh,src);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(sh));return sh;};
  const prog=gl.createProgram();gl.attachShader(prog,compile(gl.VERTEX_SHADER,PACK_VS));gl.attachShader(prog,compile(gl.FRAGMENT_SHADER,PACK_FS));
  gl.bindAttribLocation(prog,0,'aP');gl.linkProgram(prog);if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(prog));
  gl.useProgram(prog);
  const NU=44,NV=72,verts=[];
  for(const side of [1,-1])for(let j=0;j<NV;j++)for(let i=0;i<NU;i++){const u0=i/NU,u1=(i+1)/NU,v0=j/NV,v1=(j+1)/NV;verts.push(u0,v0,side,u1,v0,side,u1,v1,side,u0,v0,side,u1,v1,side,u0,v1,side);}
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(verts),gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,0,0);
  const u={};for(const name of ['uM','uTear','uPass','uFly','uAspect','uKappa','uScale','uTime','uAlpha','uGlow','uTex','uTexB'])u[name]=gl.getUniformLocation(prog,name);
  gl.uniform1i(u.uTex,0);gl.uniform1i(u.uTexB,1);
  const tex=[gl.createTexture(),gl.createTexture()];
  gl.enable(gl.DEPTH_TEST);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.clearColor(0,0,0,0);
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();if(forChest){cancelChestFlights();canvas.remove();chestFx.layer=null;}else{const old=swap3d.layers;if(!Array.isArray(old)||!old.some(L=>L.canvas===canvas))return;swap3d.finish?.();swap3d.layers=null;for(const L of old)L.canvas.remove();}});
  return {canvas,gl,u,tex,key:null};
  }catch(error){canvas.remove();gl.getExtension('WEBGL_lose_context')?.loseContext();throw error;}
}
function initSwap3d(){
  if(swap3d.layers===null){let a=null,b=null;try{a=swapLayer();b=a&&swapLayer();swap3d.layers=a&&b?[a,b]:false;}catch(e){swap3d.layers=false;}if(!swap3d.layers){a?.canvas.remove();b?.canvas.remove();}}
  return swap3d.layers||null;
}
function swapLayerKey(layer,key){
  if(layer.key===key)return;
  const gl=layer.gl,pair=packLabelPair(key);
  pair.forEach((c,i)=>{gl.activeTexture(gl.TEXTURE0+i);uploadPackTexture(gl,layer.tex[i],c);});
  layer.key=key;
}
// Poses, matching drawPack3d (big) and drawMini (tray) exactly.
const bigPose=t=>({yaw:.44*Math.sin(t*.85),pitch:.09*Math.sin(t*.6+1)-.05,roll:-.07,scale:1,time:t});
const miniPose=(t,mini,lift)=>({yaw:.38*Math.sin(t*.8+mini.phase),pitch:.08*Math.sin(t*.55+mini.phase*1.7)-.05,roll:mini.roll,scale:1.32+lift*.05,time:t+mini.phase*3});
function drawSwapLayer(layer,rect,aspect,pose,key){
  const {gl,u,canvas}=layer,dpr=canvas.width/innerWidth;
  const {yaw,pitch,roll}=pose,cy=Math.cos(yaw),sy=Math.sin(yaw),cx=Math.cos(pitch),sx=Math.sin(pitch),cz=Math.cos(roll),sz=Math.sin(roll);
  gl.viewport(0,0,canvas.width,canvas.height);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  gl.viewport(Math.round(rect.x*dpr),Math.round(canvas.height-(rect.y+rect.h)*dpr),Math.max(1,Math.round(rect.w*dpr)),Math.max(1,Math.round(rect.h*dpr)));
  gl.uniformMatrix3fv(u.uM,false,[cy*cz+sy*sx*sz,cx*sz,-sy*cz+cy*sx*sz,-cy*sz+sy*sx*cz,cx*cz,sy*sz+cy*sx*cz,sy*cx,-sx,cy*cx]);
  gl.uniform1f(u.uAspect,aspect);gl.uniform1f(u.uTear,0);gl.uniform1f(u.uKappa,.55);gl.uniform1f(u.uScale,pose.scale);gl.uniform1f(u.uTime,pose.time);
  gl.uniform3f(u.uGlow,0,0,0);gl.uniform1f(u.uPass,0);gl.uniform1f(u.uFly,0);gl.uniform1f(u.uAlpha,1);
  gl.drawArrays(gl.TRIANGLES,0,6*44*72*2);
}
const SWAP_SHADOW_BIG=[0,16,14,.24,'58,42,26'],SWAP_SHADOW_TRAY=[0,6,5,.33,'42,26,58'];
function swapShadow(k){
  const a=SWAP_SHADOW_BIG,b=SWAP_SHADOW_TRAY,l=i=>a[i]+(b[i]-a[i])*k,rgb=a[4].split(',').map((v,i)=>Math.round(+v+(+b[4].split(',')[i]-v)*k));
  return `drop-shadow(0 ${l(1).toFixed(1)}px ${l(2).toFixed(1)}px rgba(${rgb},${l(3).toFixed(3)}))`;
}
/* outKey leaves the big spot for trayCanvas; inKey leaves trayRect for the big spot. bigCanvas is #pack3d. */
function runPackSwap({outKey,inKey,bigCanvas,trayCanvas,trayRect,fromMini,toMini,onStart,onEnd}){
  const layers=initSwap3d();if(!layers)return false;
  const [outL,inL]=layers;
  swap3d.busy=true;
  const finish=()=>{if(!swap3d.busy)return;swap3d.busy=false;swap3d.finish=null;for(const L of layers){L.canvas.hidden=true;L.canvas.style.filter='';L.canvas.width=L.canvas.height=1;}onEnd();};
  swap3d.finish=finish;
  try{swapLayerKey(outL,outKey);swapLayerKey(inL,inKey);}catch(e){finish();return false;}
  const dpr=Math.min(2,devicePixelRatio||1);
  for(const L of layers){const w=Math.round(innerWidth*dpr),h=Math.round(innerHeight*dpr);if(L.canvas.width!==w||L.canvas.height!==h){L.canvas.width=w;L.canvas.height=h;}}
  const start=performance.now(),total=swap3d.total||760;
  const ease=x=>x<.5?4*x*x*x:1-Math.pow(-2*x+2,3)/2;
  const box=r=>({x:r.x,y:r.y,w:r.width,h:r.height});
  const lerpRect=(a,b,e,side)=>{const x=a.x+(b.x-a.x)*e,y=a.y+(b.y-a.y)*e,w=a.w+(b.w-a.w)*e,h=a.h+(b.h-a.h)*e,arc=Math.sin(Math.PI*e)*side;return {x:x+arc,y,w,h};};
  const lerpPose=(a,b,e,turn)=>({yaw:a.yaw+(b.yaw-a.yaw)*e+turn*Math.PI*2*e,pitch:a.pitch+(b.pitch-a.pitch)*e,roll:a.roll+(b.roll-a.roll)*e,scale:a.scale+(b.scale-a.scale)*e,time:a.time+(b.time-a.time)*e});
  let started=false;
  const frame=now=>{
    if(swap3d.finish!==finish)return;
    if(screen!=='home'||document.hidden||layers.some(L=>L.gl.isContextLost())){finish();return;}
    try{
    const T=swap3d.forceT??Math.min(1,(performance.now()-start)/total),e=ease(T),t=now/1000;
    const big=box(bigCanvas.getBoundingClientRect()),bigAspect=big.w/big.h,tray=box(trayCanvas.getBoundingClientRect()),lift=trayCanvas.matches(':hover')?1:0;
    const side=Math.min(90,innerWidth*.18);
    // outgoing: big -> tray
    drawSwapLayer(outL,lerpRect(big,tray,e,-side),bigAspect+(.75-bigAspect)*e,lerpPose(bigPose(t),miniPose(t,toMini,lift),e,-1),outKey);
    outL.canvas.style.filter=swapShadow(e);
    // incoming: tray slot -> big
    drawSwapLayer(inL,lerpRect(box(trayRect),big,e,side),.75+(bigAspect-.75)*e,lerpPose(miniPose(t,fromMini,0),bigPose(t),e,1),inKey);
    inL.canvas.style.filter=swapShadow(1-e);
    if(!started){started=true;for(const L of layers)L.canvas.hidden=false;onStart();}
    if(T<1){requestAnimationFrame(frame);return;}
    // the real packs take over on this same frame
    finish();
    }catch(e){console.warn('Pack swap interrupted',e);finish();}
  };
  requestAnimationFrame(frame);
  return true;
}

// The original base weights. A pack's `weights` only say which tiers it gives (a 0 drops a tier); the odds of those
// tiers are the level odds (anime-economy.js levelOdds), taken at the player's level when the card is drawn.
const BASE_CARD_WEIGHTS=[1000,500,100,10,1];
// Pack kinds keep the original keys, shelves and art; which characters each one holds comes from the anime pool
// (anime-pool.js). `filter` only marks the packs the original filtered, which matters for a new player's first card.
// two thirds N, the rest in old plan A's proportions, at every level (anime-economy.js)
const NAME_PACK_WEIGHTS=E.NAME_PACK_WEIGHTS;
const PACK_KINDS={
  base:{name:'基础包',weights:BASE_CARD_WEIGHTS},
  africa:{name:'非洲包',weights:BASE_CARD_WEIGHTS},
  asia:{name:'亚洲包',weights:BASE_CARD_WEIGHTS},
  europe:{name:'欧洲包',weights:BASE_CARD_WEIGHTS},
  americas:{name:'美洲包',weights:BASE_CARD_WEIGHTS},
  oceania:{name:'大洋洲包',weights:BASE_CARD_WEIGHTS},
  rare:{name:'稀有包',weights:[0,500,100,10,1]},
  gold:{name:'黄金包',weights:[0,0,0,1,0]},
  past:{name:'前世回忆包',weights:NAME_PACK_WEIGHTS},
  namesake:{name:'同名之缘包',weights:NAME_PACK_WEIGHTS},
};
// Era packs.
PACK_KINDS.ancient={name:'远古包',weights:BASE_CARD_WEIGHTS,filter:true,shelf:'normal'};
PACK_KINDS.antiquity={name:'古代包',weights:BASE_CARD_WEIGHTS,filter:true,shelf:'normal'};
PACK_KINDS.medieval={name:'中世纪包',weights:BASE_CARD_WEIGHTS,filter:true,shelf:'normal'};
PACK_KINDS.earlymodern={name:'近代包',weights:BASE_CARD_WEIGHTS,filter:true,shelf:'normal'};
PACK_KINDS.modern={name:'现代包',weights:BASE_CARD_WEIGHTS,filter:true,shelf:'normal'};
PACK_KINDS.superRare={name:'超稀有包',weights:[0,0,100,10,1],shelf:'purple'};
PACK_KINDS.mega={name:'超大稀有包',weights:[0,500,100,10,1],shelf:'purple'};
// Themed packs.
for(const [key,name] of [['kid','儿童包'],['youth','青年包'],['elder','老人包'],['women','女性包'],['men','男性包'],['genius','天才包'],
  ['beauty','美人包'],['lucky','幸运包'],['strong','强壮包'],['happy','幸福包'],['warrior','战士包']])
  PACK_KINDS[key]={name,weights:BASE_CARD_WEIGHTS,filter:true,shelf:'normal'};
for(const k of ['africa','asia','europe','americas','oceania'])PACK_KINDS[k].shelf='normal';
PACK_KINDS.rare.shelf='blue';PACK_KINDS.gold.shelf='gold';PACK_KINDS.past.shelf='purple';PACK_KINDS.namesake.shelf='purple';
const FAMOUS_PACK_ODDS={regularTiers:[1,2,3],urChance:.01};
for(const [key,name] of [
  ['goldFamous','黄金名人包'],
  ['europeFamous','欧洲名人包'],
  ['asiaFamous','亚洲名人包'],
  ['americasFamous','美洲名人包'],
  ['famous','名人包'],
]){
  const gold=key==='goldFamous';
  PACK_KINDS[key]={name,shelf:gold?'gold':'purple',famous:gold?{regularTiers:[3],urChance:.05}:FAMOUS_PACK_ODDS};
}
// Work packs, one work's characters, for every work with 20 or more cards and an SR+ (anime-pool.js): `work:<3|5>:<w>`
// on the normal shelf, its rare twin `workRare:3:<w>` on the blue one (they took the 28 country packs' places and keep
// their share of the shelves and chests, WORK_SLOTS), and `work:10:<w>`, the 星辰 shop's 组合十连.
PACK_KINDS.work={name:'组合包',weights:BASE_CARD_WEIGHTS,filter:true,shelf:'normal'};
PACK_KINDS.workRare={name:'稀有组合包',weights:[0,500,100,10,1],filter:true,shelf:'blue'};
for(const [key,name] of Object.entries(ANIME.packNames))if(PACK_KINDS[key])PACK_KINDS[key].name=name;
const workKinds=new Map();
function packKind(key){
  const [name,,extra]=String(key).split(':');
  if(AnimePool.WORK_KINDS.has(name)){
    const id=name+':'+extra;
    if(!workKinds.has(id)){const title=ANIME.workPackName(Number(extra));workKinds.set(id,{...PACK_KINDS[name],name:name==='work'?title:'稀有'+title});}
    return workKinds.get(id);
  }
  return PACK_KINDS[name]??PACK_KINDS.base;
}
// A pack with no characters at all (the data has no 音乐 or 三次元 cards) never reaches a shelf or a chest.
function packHasCards(key){
  const kind=packKind(key),name=String(key).split(':')[0];
  if(ANIME.isNamePack(name))return true;
  const tiers=kind.famous?[...kind.famous.regularTiers,4]:kind.weights.flatMap((weight,tier)=>weight?[tier]:[]);
  const there=ANIME.tiersIn(key);
  return tiers.some(tier=>there[tier]);
}
const packCards=key=>Number(String(key).split(':')[1])||1;
function packTiers(key){
  const kind=packKind(key);
  return kind.famous?[...kind.famous.regularTiers,4].map(tier=>RARITIES[tier].key):
    kind.weights.flatMap((weight,tier)=>weight?[RARITIES[tier].key]:[]);
}

const STORE='kpop-archive-1'; // its own save, apart from the original's human-archive-pixel-2
let storageIssue=false;
// a collection key is a Bangumi character id in the anime card pool
function validKey(key){
  // XR cards (417+) are not in the pool's index but are real cards; they survive a save reload
  if(window.XR_CARDS&&XR_CARDS.isXR(key))return typeof key==='string'&&/^\d{1,9}$/.test(key);
  return typeof key==='string'&&/^\d{1,9}$/.test(key)&&ANIME.has(key);
}
function validPackKey(key){
  if(typeof key!=='string')return false;
  const [kind,cards,extra,more]=key.split(':');
  if(!Object.hasOwn(PACK_KINDS,kind)||more!==undefined)return false;
  if(kind==='work'&&cards==='10')return /^\d{1,6}$/.test(extra??'')&&ANIME.isPickWork(Number(extra)); // 组合十连: any 自选 work
  if(kind==='work'||kind==='workRare')return (kind==='work'?['3','5']:['3']).includes(cards)&&/^\d{1,6}$/.test(extra??'')&&ANIME.isWorkCandidate(Number(extra));
  return PACK_KINDS[kind].famous?cards==='1'&&extra===undefined:
    extra===undefined&&[1,3,5,10].includes(Number(cards));
}
// A work pack of a work that no longer has a pack (a work the owner took out of the pool) becomes a base pack of the same size.
function retiredWorkPack(key){
  if(typeof key!=='string')return key;
  const [kind,cards,extra]=key.split(':');
  if(!(kind==='work'||kind==='workRare')||!/^\d{1,6}$/.test(extra??''))return key;
  const w=Number(extra);
  return (kind==='work'&&cards==='10'?ANIME.isPickWork(w):ANIME.isWorkCandidate(w))?key:`base:${cards}`;
}
function validPack(keys){
  return Array.isArray(keys)&&[1,5].includes(keys.length)&&keys.every(validKey);
}
const BASE_START=10;
const SHOP_WORKS=3; // 组合十连 offers in the 星辰 shop, picked again with each shelf
// The pity counters (anime-economy.js). A save from before them (round 1 kept the original's pity, pitySR and urPity)
// starts every counter at 0; a player who already pulled a UR, or whose old UR pity was closed by one, is past the first UR.
// `gifted` lists the cards that were not pulled (gifts and cards bought outright with 星辰).
function readGacha(raw,keys,gifted){
  const gifts=new Set(gifted);
  const ownsUr=raw.urPity===-1||keys.some(key=>!gifts.has(key)&&ANIME.card(key)?.tier===4);
  return E.readPity(raw.gacha,ownsUr);
}
// A save from the previous card pool (cards.json legacy): an old country pack becomes the work pack that held its
// place, a work index follows its work (a merged work into the one it joined), and a pack of a work that is gone, or
// too small for a pack now, becomes a base pack of the same size. Removed cards drop out by themselves (validKey).
function legacyPackKey(key){
  if(typeof key!=='string')return key;
  const [kind,cards,extra]=key.split(':'),base=kind.endsWith('Rare')?kind.slice(0,-4):kind;
  if(AnimePool.COUNTRY_KEYS.includes(base)){const w=ANIME.legacyCountry(base);return w===null||!ANIME.isWorkCandidate(w)?`base:${cards}`:`${base===kind?'work':'workRare'}:${cards}:${w}`;}
  if(kind==='work'&&extra!==undefined){const w=ANIME.legacyWork(Number(extra));return w!==null&&ANIME.isWorkCandidate(w)?`work:${cards}:${w}`:`base:${cards}`;}
  return key;
}
function migratePool(raw){
  const packs={};
  for(const [key,n] of Object.entries(raw.packs&&typeof raw.packs==='object'?raw.packs:{})){const k=legacyPackKey(key);packs[k]=(packs[k]??0)+(Number.isInteger(n)&&n>0?n:0);}
  raw.packs=packs;
  raw.currentPack=legacyPackKey(raw.currentPack);
  if(raw.pending&&typeof raw.pending==='object')raw.pending.pack=legacyPackKey(raw.pending.pack);
  if(raw.parked&&typeof raw.parked==='object'){
    const parked={};
    for(const [key,p] of Object.entries(raw.parked)){if(p&&typeof p==='object')p.pack=legacyPackKey(p.pack);parked[legacyPackKey(key)]=p;}
    raw.parked=parked;
  }
  const m=raw.market;
  if(m&&typeof m==='object'){
    if(Array.isArray(m.offers))m.offers=m.offers.map(legacyPackKey);
    if(Array.isArray(m.works))m.works=m.works.map(w=>ANIME.legacyWork(w)).filter(w=>w!==null);
  }
  if(Array.isArray(raw.shopPicks))raw.shopPicks=raw.shopPicks.map(legacyPackKey);
}
const LEGACY_KINDS=new Set(AnimePool.COUNTRY_KEYS.flatMap(k=>[k,k+'Rare'])); // still count for the 尝鲜 trophy
function load(){
  const fresh={pool:ANIME.poolTag,keys:[],favorites:[],pending:null,draws:0,sound:true,guideSeen:false,packs:{'base:1':BASE_START},baseLimited:true,chests:0,gacha:E.newPity(),stardust:0,dupes:{},currentPack:'base:1',market:null,gifted:[],bought:[],shopPicks:[],pastLives:{},nameOverrides:{},freeUsed:[],giftDay:null,trophy:null,level:{lv:1,charge:0},parked:{},tenMode:'quick'};
  try{
    const raw=JSON.parse(localStorage.getItem(STORE));
    if(!raw)return fresh;
    if(raw.pool!==ANIME.poolTag)migratePool(raw);
    const keys=Array.isArray(raw.keys)?[...new Set(raw.keys.filter(validKey))]:[];
    const present=new Set(keys);
    const favorites=Array.isArray(raw.favorites)?[...new Set(raw.favorites.filter(key=>present.has(key)))]:[];
    const packs={};
    for(const [held,count] of Object.entries(raw.packs??{})){const key=retiredWorkPack(held);if(validPackKey(key)&&Number.isInteger(count)&&count>0)packs[key]=(packs[key]??0)+count;}
    if(raw.baseLimited!==true)packs['base:1']=BASE_START; // the basic pack used to be endless: every player starts the limited version with ten
    raw.currentPack=retiredWorkPack(raw.currentPack);
    const currentPack=validPackKey(raw.currentPack)&&packs[raw.currentPack]?raw.currentPack:(Object.keys(packs)[0]??'base:1');
    const rm=raw.market,str=v=>typeof v==='string'?v.slice(0,24):'';
    const works=rm&&Array.isArray(rm.works)?rm.works.filter(w=>Number.isInteger(w)&&ANIME.isWorkCandidate(w)).slice(0,SHOP_WORKS):[];
    const market=rm&&Array.isArray(rm.offers)&&rm.offers.length===6&&rm.offers.every(validPackKey)?{slot:str(rm.slot),offers:rm.offers.slice(),claimed:Array.isArray(rm.claimed)?rm.claimed.filter(i=>Number.isInteger(i)&&i>=0&&i<6):[],works,goldClaimLevel:readGoldClaimLevel(rm),baseAt:Number.isFinite(rm.baseAt)?rm.baseAt:0}:null;
    const rt=raw.trophy,cnt=v=>Number.isSafeInteger(v)&&v>=0?v:0,cmap=(o,max)=>Object.fromEntries(Object.entries(o&&typeof o==='object'?o:{}).filter(([k,v])=>k.length<12&&Number.isSafeInteger(v)&&v>=0&&v<max).slice(0,80));
    const trophy=rt&&typeof rt==='object'?{seen:cmap(rt.seen,20),n:rt.n&&typeof rt.n==='object'?cmap(rt.n,1e9):null,legacy:rt.n?undefined:{market:cnt(rt.market),gifts:cnt(rt.gifts),ads:cnt(rt.ads),streak:cnt(rt.streak)},kinds:Array.isArray(rt.kinds)?rt.kinds.filter(k=>typeof k==='string'&&(!!PACK_KINDS[k]||LEGACY_KINDS.has(k))).slice(0,200):[],day:typeof rt.day==='string'?rt.day.slice(0,12):''}:null;
    // a level keeps its number whatever its exp says; exp past what the level takes is cut (12-07: saves from three
    // minutes when a level took more exp were reset to level 1 by the check that was here)
    const lv=raw.level&&Number.isSafeInteger(raw.level.lv)&&raw.level.lv>=1?raw.level.lv:1;
    const charge=Number.isInteger(raw.level?.charge)&&raw.level.charge>=0?Math.min(raw.level.charge,E.levelNeed(lv)-1):0;
    const level={lv,charge,tints:Array.isArray(raw.level?.tints)?raw.level.tints.slice(0,charge).map(t=>Math.max(0,Math.min(4,t|0))):[]};
    const freeUsed=Array.isArray(raw.freeUsed)?raw.freeUsed.filter(k=>typeof k==='string'&&k.length<20).slice(0,20):[];
    const giftDay=raw.giftDay&&typeof raw.giftDay.day==='string'&&Number.isInteger(raw.giftDay.count)?{day:raw.giftDay.day.slice(0,12),count:Math.max(0,raw.giftDay.count)}:null;
    const pastLives=Object.fromEntries(Object.entries(raw.pastLives??{}).filter(([key,name])=>present.has(key)&&typeof name==='string').map(([key,name])=>[key,name.slice(0,20)]));
    const nameOverrides=Object.fromEntries(Object.entries(raw.nameOverrides??{}).filter(([key,name])=>present.has(key)&&typeof name==='string').map(([key,name])=>[key,name.slice(0,20)]));
    const gifted=Array.isArray(raw.gifted)?raw.gifted.filter(key=>present.has(key)):[];
    // cards bought outright with 星辰, and the work ten-pulls whose last purchase was 自选 (再来十连 buys those again at that price)
    const bought=Array.isArray(raw.bought)?[...new Set(raw.bought.filter(key=>present.has(key)))]:[];
    const shopPicks=Array.isArray(raw.shopPicks)?[...new Set(raw.shopPicks.filter(key=>validPackKey(key)&&key.startsWith('work:10:')))].slice(0,200):[];
    const gacha=readGacha(raw,keys,[...gifted,...bought]);
    const stardust=Number.isSafeInteger(raw.stardust)&&raw.stardust>=0?raw.stardust:0;
    const dupes=Object.fromEntries(Object.entries(raw.dupes&&typeof raw.dupes==='object'?raw.dupes:{}).filter(([key,n])=>present.has(key)&&Number.isSafeInteger(n)&&n>0));
    // a pre-drawn pack keeps all of its cards, so neither a reload nor a detour can redraw it
    const readPending=p=>validPack(p?.cards)?{cards:p.cards.slice(0,1),name:typeof p.name==='string'?p.name.slice(0,20):undefined,pack:validPackKey(p.pack)?p.pack:'base:1',
      rest:Array.isArray(p.rest)&&p.rest.length<10&&p.rest.every(c=>c&&validPack([c.key])&&Number.isInteger(c.tier))?p.rest.map(c=>({key:c.key,tier:c.tier})):undefined,
      pity:p.pity&&typeof p.pity==='object'?E.readPity(p.pity):undefined}:null; // pity: the counters the pack was drawn against
    let pending=readPending(raw.pending);
    const parked=Object.fromEntries(Object.entries(raw.parked&&typeof raw.parked==='object'?raw.parked:{}).filter(([k])=>validPackKey(k)).map(([k,p])=>[k,readPending(p)]).filter(([,p])=>p).slice(0,80));
    if(pending&&!pending.rest&&packCards(pending.pack)<=1)pending.rest=[];
    return {pool:ANIME.poolTag,keys,favorites,pending,draws:Number.isSafeInteger(raw.draws)&&raw.draws>=0?raw.draws:0,sound:raw.sound!==false,guideSeen:raw.guideSeen===true,allOpenUsed:raw.allOpenUsed===true,packs,currentPack,market,gifted,bought,shopPicks,pastLives,nameOverrides,freeUsed,giftDay,trophy,level,parked,baseLimited:true,chests:Number.isSafeInteger(raw.chests)&&raw.chests>=0?raw.chests:0,gacha,stardust,dupes,tenMode:raw.tenMode==='single'?'single':'quick'};
  }catch{
    storageIssue=true;
    return fresh;
  }
}
let save=load();
function storeSave(){
  try{localStorage.setItem(STORE,JSON.stringify(save));storageIssue=false;}
  catch{storageIssue=true;}
}
const LEVEL_CELLS=10,LEVEL_CHARGE=[1,2,5,10,50];
save.level??={lv:1,charge:0};
// 12-07 repair: the saves reset to level 1 that evening (see load) get their level back from their cards. The exp of
// every card pulled (copies included; gifts and cards bought outright give none) is about the exp the player earned:
// it misses the trophies' exp and counts the 星辰 packs' cards, which give none. A save whose level holds less than
// half of that was reset; it goes back to the level of its cards' exp. Any other save is left as it is.
(function restoreLevel(){
  const free=new Set([...(save.gifted??[]),...(save.bought??[])]);let exp=0;
  for(const key of save.keys){
    let tier;try{tier=loadPerson(key).tier;}catch{continue;}
    exp+=(LEVEL_CHARGE[tier]??0)*((free.has(key)?0:1)+(save.dupes?.[key]??0));
  }
  const have=(save.level.lv-1)*E.levelNeed(1)+save.level.charge;
  if(exp<20||have*2>=exp)return;
  const charge=exp%E.levelNeed(1);
  save.level={lv:1+Math.floor(exp/E.levelNeed(1)),charge,tints:Array(charge).fill(0)};
  storeSave();
})();

/* ===================== presentation layer: sound, motion, interface ===================== */
const motion=matchMedia('(prefers-reduced-motion: reduce)');
const shapes={
  star:'<path fill="currentColor" stroke="none" d="M12 1c.7 5.6 4.4 9.3 11 11-6.6 1.7-10.3 5.4-11 11-.7-5.6-4.4-9.3-11-11C7.6 10.3 11.300 6.600 12 1Z"/>',
  arrow:'<path d="M4 12h15m-5.500-5.500L19 12l-5.500 5.500"/>',
  back:'<path d="M20 12H5m5.500 5.500L5 12l5.500-5.500"/>',
  help:'<circle cx="12" cy="12" r="9"/><path d="M9.300 9.200a2.800 2.800 0 0 1 5.500.700c0 1.900-2.800 2.200-2.800 4.100m0 2.900h.010"/>',
  book:'<rect x="4.500" y="3.500" width="15" height="17" rx="2"/><path d="M8.500 3.500v17m3-12.500h4.500m-4.500 3.500h3.500"/>',
  heart:'<path d="M20.500 8.700c0 4.300-8.500 9.800-8.500 9.800s-8.500-5.500-8.500-9.800A4.300 4.300 0 0 1 12 7.100a4.300 4.300 0 0 1 8.500 1.600Z"/>',
  sound:'<path d="M4 9.500v5h3.500l4.500 3.800V5.700L7.500 9.500H4Zm11.500 0a4 4 0 0 1 0 5m2.700-7.300a7.500 7.500 0 0 1 0 9.600"/>',
  mute:'<path d="M4 9.500v5h3.500l4.500 3.800V5.700L7.500 9.500H4Zm12 .500 4 4m0-4-4 4"/>',
  shield:'<path d="M12 3 4 6v6c0 4.5 4 7.5 8 9 4-1.5 8-4.5 8-9V6z"/><path d="m8.5 12 2.5 2.5 4.5-5"/>',
  file:'<path d="M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6"/>',
  mail:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 10.300v5.200m0-8.100h.010"/>',
};
const icon=name=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${shapes[name]}</svg>`;
document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon));

/* ---------- sound ----------
   Every sound is synthesised live with Web Audio: no audio files.
   The palette is a bright anime-gacha one (ported from the feat/anime-v1 build): a crystal harp / music box,
   a soft FM electric piano, an airy pad, stardust sparkles, filtered noise and a sine sub, in D major,
   through a short room, a glue compressor and a limiter, so a whole ten-pull can overlap without clipping.
   The UR build-up leaves a breath of silence at 1.85-1.985 s and drops at 2.0 s; the UR cut-in is timed to it. */
let AC=null,master,duck,verbIn,verbOut,noiseBuf,glassWave,tearNodes=null;
const iosAudio=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
let audioRebuildAfterReturn=false;
function stopTear(nodes,at){for(const src of nodes.sources){try{src.stop(at);}catch{}}}
function resetAudioContext(){
  const previous=AC;
  if(tearNodes){stopTear(tearNodes);tearNodes=null;}
  AC=null;master=null;duck=null;verbIn=null;verbOut=null;noiseBuf=null;glassWave=null;
  voiceEnds.length=0;
  if(previous&&previous.state!=='closed'){try{previous.close().catch(()=>{});}catch{}}
}
function resumeAudioContext(){
  if(!save.sound||!AC||document.hidden||AC.state==='closed'||AC.state==='running')return;
  try{AC.resume().catch(()=>{});}catch{}
}
// A gentle ceiling: straight below 0.75, then rounding off towards 0.93, so nothing can ever hit 0 dBFS.
function softClipCurve(){
  const n=4096,curve=new Float32Array(n);
  for(let i=0;i<n;i++){const x=i/(n-1)*2-1,a=Math.abs(x);curve[i]=Math.sign(x)*(a<.75?a:.75+.23*Math.tanh((a-.75)/.23));}
  return curve;
}
function audio(){
  if(!save.sound||document.hidden)return null;
  // browsers refuse to start sound before the first tap (a trophy banner right after loading, for one)
  if(navigator.userActivation&&!navigator.userActivation.hasBeenActive)return null;
  if(AC?.state==='closed')resetAudioContext();
  try{
    if(!AC){
      const A=window.AudioContext||window.webkitAudioContext;
      if(!A)return null;
      AC=new A();
      // voices -> master -> duck (the breath before a drop) -> glue compressor -> limiter -> trim -> soft clip -> out
      const glue=AC.createDynamicsCompressor();
      glue.threshold.value=-18;glue.knee.value=10;glue.ratio.value=3;glue.attack.value=.004;glue.release.value=.18;
      const limit=AC.createDynamicsCompressor();
      limit.threshold.value=-8;limit.knee.value=0;limit.ratio.value=20;limit.attack.value=.001;limit.release.value=.12;
      const trim=AC.createGain();trim.gain.value=.9;
      const clip=AC.createWaveShaper();clip.curve=softClipCurve();clip.oversample='2x';
      master=AC.createGain();master.gain.value=.8;duck=AC.createGain();
      master.connect(duck);duck.connect(glue);glue.connect(limit);limit.connect(trim);trim.connect(clip);clip.connect(AC.destination);
      // a short, bright room (about 1.2 s) with the lows kept out of it
      const rate=AC.sampleRate,len=Math.floor(rate*1.2),pre=Math.floor(rate*.012),ir=AC.createBuffer(2,len,rate);
      for(let c=0;c<2;c++){
        const d=ir.getChannelData(c);
        for(let i=pre;i<len;i++){const k=i-pre;d[i]=(Math.random()*2-1)*Math.exp(-k/(rate*.2))*(k<220?k/220:1);}
      }
      const room=AC.createConvolver();room.buffer=ir;
      verbIn=AC.createBiquadFilter();verbIn.type='highpass';verbIn.frequency.value=320;
      verbOut=AC.createGain();verbOut.gain.value=.3;
      verbIn.connect(room);room.connect(verbOut);verbOut.connect(master);
      const n=AC.sampleRate*2;noiseBuf=AC.createBuffer(1,n,AC.sampleRate);
      const nd=noiseBuf.getChannelData(0);for(let i=0;i<n;i++)nd[i]=Math.random()*2-1;
      // the crystal harp's upper harmonics (2nd to 5th) in one glassy oscillator beside its pure fundamental
      glassWave=AC.createPeriodicWave(new Float32Array(6),new Float32Array([0,0,1,.42,.17,.07]));
    }
    resumeAudioContext();
    return AC;
  }catch{return null;}
}
function route(node,wet){
  node.connect(master);
  if(wet>0){const send=AC.createGain();send.gain.value=wet;node.connect(send);send.connect(verbIn);}
}
// A voice's way out: panned when the browser can, and sent to the room.
function voiceOut(wet,pan=0){
  const gain=AC.createGain();
  if(pan&&AC.createStereoPanner){const panner=AC.createStereoPanner();panner.pan.value=Math.max(-1,Math.min(1,pan));gain.connect(panner);route(panner,wet);}
  else route(gain,wet);
  return gain;
}
function run(source,t,end){source.start(t);source.stop(end);trackSoundEnd(source,end);}
function shape(gain,t,attack,decay,volume){
  gain.gain.setValueAtTime(.0001,t);
  gain.gain.exponentialRampToValueAtTime(Math.max(.0002,volume),t+attack);
  gain.gain.exponentialRampToValueAtTime(.0001,t+attack+decay);
}
// The hush right before a drop: everything, room included, falls silent; the room comes back slowly after it.
function hush(from,to){
  const all=duck.gain,room=verbOut.gain;
  for(const param of [all,room]){param.cancelScheduledValues(from-.03);param.setValueAtTime(param===all?1:.3,from-.03);param.linearRampToValueAtTime(0,from);}
  all.setValueAtTime(0,to-.006);all.linearRampToValueAtTime(1,to);
  room.setValueAtTime(0,to);room.linearRampToValueAtTime(.3,to+.35);
}
// Phones choke when hundreds of voices sound at once, so voices keep to a budget:
// when many are already ringing the harp drops its harmonics, and quiet extras are skipped.
const voiceEnds=[];
function voicesAt(t){while(voiceEnds.length&&voiceEnds[0]<t)voiceEnds.shift();return voiceEnds.length;}
function addVoice(end){let i=voiceEnds.length;while(i&&voiceEnds[i-1]>end)i--;voiceEnds.splice(i,0,end);}
const hz=n=>440*Math.pow(2,(n-69)/12);
// crystal harp / music box: a pure, ringing fundamental and a glassy shimmer of harmonics that fades fast
function harp(note,t,decay,volume,wet=.35,pan=0){
  const busy=voicesAt(t),freq=hz(note);
  if(busy>=110&&volume<.05)return;
  const end=t+decay+.05,out=voiceOut(wet,pan);
  addVoice(end);
  const osc=AC.createOscillator(),gain=AC.createGain();
  osc.type='sine';osc.frequency.value=freq;shape(gain,t,.002,decay,volume);osc.connect(gain);gain.connect(out);run(osc,t,end);
  if(busy<60&&freq<3200){
    const ring=Math.min(decay*.35,.5),glass=AC.createOscillator(),gg=AC.createGain();
    addVoice(t+ring+.05);
    glass.setPeriodicWave(glassWave);glass.frequency.value=freq;shape(gg,t,.001,ring,volume*.5);glass.connect(gg);gg.connect(out);run(glass,t,t+ring+.05);
  }
}
// soft FM electric piano: a sine carrier, its own pitch as modulator, the bite fading in a third of a second
function ep(note,t,decay,volume,wet=.3,pan=0){
  if(voicesAt(t)>=110&&volume<.05)return;
  const freq=hz(note),end=t+decay+.05;
  addVoice(end);
  const carrier=AC.createOscillator(),mod=AC.createOscillator(),depth=AC.createGain(),gain=AC.createGain();
  carrier.frequency.value=freq;mod.frequency.value=freq;
  depth.gain.setValueAtTime(freq*1.5,t);depth.gain.exponentialRampToValueAtTime(freq*.15,t+.35);
  mod.connect(depth);depth.connect(carrier.frequency);
  shape(gain,t,.004,decay,volume);carrier.connect(gain);gain.connect(voiceOut(wet,pan));
  run(carrier,t,end);run(mod,t,end);
}
// one grain of stardust: a tiny glass tick, high up
function ping(note,t,decay,volume,wet=.5,pan=0){
  if(voicesAt(t)>=90)return;
  const end=t+decay+.03;addVoice(end);
  const osc=AC.createOscillator(),gain=AC.createGain();
  osc.type='sine';osc.frequency.value=hz(note);shape(gain,t,.001,decay,volume);osc.connect(gain);gain.connect(voiceOut(wet,pan));run(osc,t,end);
}
// D major pentatonic: any handful of these sounds sweet together, in any order
const PENTA=[];for(let n=62;n<=110;n++)if([2,4,6,9,11].includes(n%12))PENTA.push(n);
const pickNote=list=>list[Math.floor(Math.random()*list.length)];
function sparkles(t,count,span,volume,{low=86,high=105,decay=.2,wet=.5}={}){
  const notes=PENTA.filter(n=>n>=low&&n<=high);
  for(let i=0;i<count;i++)ping(pickNote(notes),t+Math.random()*span,decay*(.45+Math.random()*.55),volume*(.55+Math.random()*.45),wet,Math.random()*1.6-.8);
}
// an airy pad: detuned saws, one per side, under a soft lowpass
function pad(notes,t,duration,volume,attack=duration*.3,cutoff=2600){
  const end=t+duration+.05;
  for(const [cents,pan] of [[-9,-.45],[9,.45]]){
    const filter=AC.createBiquadFilter(),gain=AC.createGain();
    filter.type='lowpass';filter.frequency.value=cutoff;filter.Q.value=.3;
    gain.gain.setValueAtTime(0,t);gain.gain.linearRampToValueAtTime(volume,t+Math.min(attack,duration*.8));gain.gain.linearRampToValueAtTime(0,t+duration);
    filter.connect(gain);gain.connect(voiceOut(.45,pan));
    for(const n of notes){const osc=AC.createOscillator();osc.type='sawtooth';osc.frequency.value=hz(n);osc.detune.value=cents;osc.connect(filter);run(osc,t,end);}
  }
}
function hiss(t,duration,volume,{type='bandpass',f0=2000,f1=f0,q=1,attack=.008,wet=.12,pan=0}={}){
  const src=AC.createBufferSource(),filter=AC.createBiquadFilter(),gain=AC.createGain();
  src.buffer=noiseBuf;filter.type=type;filter.Q.value=q;
  filter.frequency.setValueAtTime(f0,t);filter.frequency.exponentialRampToValueAtTime(f1,t+duration);
  shape(gain,t,attack,Math.max(.01,duration-attack),volume);
  src.connect(filter);filter.connect(gain);
  if(pan&&AC.createStereoPanner){const p=AC.createStereoPanner();p.pan.value=pan;gain.connect(p);route(p,wet);}else route(gain,wet);
  const offset=Math.random()*1.2;
  src.start(t,offset,duration+.1);trackSoundEnd(src,t+Math.min(duration+.1,noiseBuf.duration-offset));
}
function thump(t,f0,f1,duration,volume){
  const osc=AC.createOscillator(),gain=AC.createGain();
  osc.type='sine';osc.frequency.setValueAtTime(f0,t);osc.frequency.exponentialRampToValueAtTime(f1,t+duration);
  shape(gain,t,.005,duration,volume);osc.connect(gain);gain.connect(master);run(osc,t,t+duration+.1);
}
function tone(type,f0,f1,t,duration,volume,wet=.2,attack=.01){
  const osc=AC.createOscillator(),gain=AC.createGain(),filter=AC.createBiquadFilter();
  osc.type=type;osc.frequency.setValueAtTime(f0,t);osc.frequency.exponentialRampToValueAtTime(f1,t+duration);
  filter.type='lowpass';filter.frequency.setValueAtTime(Math.max(f0,f1)*3,t);
  shape(gain,t,attack,Math.max(.02,duration-attack),volume);osc.connect(filter);filter.connect(gain);route(gain,wet);run(osc,t,t+duration+.1);
}
// a held sine bass note under a big chord
function bass(note,t,duration,volume){
  const osc=AC.createOscillator(),gain=AC.createGain();
  osc.type='sine';osc.frequency.value=hz(note);
  gain.gain.setValueAtTime(0,t);gain.gain.linearRampToValueAtTime(volume,t+.02);gain.gain.setTargetAtTime(0,t+.02,duration/4);
  osc.connect(gain);gain.connect(master);run(osc,t,t+duration);
}
function strum(notes,t,step,decay,volume,voice=harp,wet=.4){
  notes.forEach((n,i)=>voice(n,t+i*step,decay,volume,wet,notes.length>1?(i/(notes.length-1))*1.2-.6:0));
}
// MIDI notes. Chords: I = Dmaj9, IV = Gmaj9, V = Aadd9, iii = F#m7, vi = Bm9 ("royal road" IV-V-iii-vi, then home to I)
const CHORD={
  I:{root:38,pad:[50,57,64,66,69,73],keys:[62,66,69,73,76],up:[74,76,78,81,85,86,88,90,93]},
  IV:{root:43,pad:[55,62,66,69,71],keys:[62,67,71,74,78],up:[74,78,79,83,86,90,91,95]},
  V:{root:45,pad:[57,64,69,71,73],keys:[64,69,71,73,76],up:[73,76,81,83,85,88,93,95]},
  iii:{root:42,pad:[54,61,64,69],keys:[61,64,66,69,73],up:[73,76,78,81,85,88,90,93]},
  vi:{root:47,pad:[59,66,69,73,74],keys:[62,66,69,71,73],up:[71,74,78,81,83,86,90,93]},
};
// every voice still ringing, so a skipped reveal can cut them all short
const liveVoices=[];
function trackSoundEnd(source,end){
  liveVoices.push([source,end]);
  if(liveVoices.length>320){const now=AC.currentTime;let i=0;for(const v of liveVoices)if(v[1]>now)liveVoices[i++]=v;liveVoices.length=i;}
}
// A skipped reveal: everything ringing fades out quickly, the room's tail included, and nothing scheduled plays on.
function fadeOut(seconds=.2){
  if(!AC||!master||AC.state==='closed')return;
  try{
    const now=AC.currentTime,end=now+seconds;
    for(const [param,level] of [[master.gain,.8],[duck.gain,1]]){
      param.cancelScheduledValues(now);param.setValueAtTime(param.value,now);param.linearRampToValueAtTime(0,end);param.setValueAtTime(level,end+.03);
    }
    const room=verbOut.gain;
    room.cancelScheduledValues(now);room.setValueAtTime(room.value,now);room.linearRampToValueAtTime(0,end);room.setValueAtTime(0,end+.6);room.linearRampToValueAtTime(.3,end+.9);
    for(const [source,stop] of liveVoices.splice(0)){if(stop>now){try{source.stop(end+.01);}catch{}}}
  }catch(e){console.warn('Sound fade interrupted',e);}
}
function sfx(kind,tier=0){try{playSoundEffect(kind,tier);}catch(e){console.warn('Sound effect interrupted',e);}}
// The tear can sing with the pack's best card: the game marks the pack with it while the pack opens.
function packTier(){
  const v=Number(document.getElementById('packWrap')?.dataset.tier);
  return Number.isFinite(v)?Math.max(0,Math.min(4,Math.round(v))):0;
}
const TEAR_TOP=[74,78,81,86,93],TEAR_LEVEL=[.018,.024,.03,.038,.046];
// a glassy tone that climbs with the tear: the better the best card, the higher and brighter it rings
function resonance(t,duration,tier){
  const top=hz(TEAR_TOP[tier]),voices=[[1,1,-.25],[2,.3,.25],[1.5,.45,0]].slice(0,tier>=2?3:tier>=1?2:1);
  for(const [mult,level,pan] of voices){
    const osc=AC.createOscillator(),gain=AC.createGain(),end=t+duration+.2;
    osc.type='sine';osc.frequency.setValueAtTime(top*mult/2,t);osc.frequency.exponentialRampToValueAtTime(top*mult,t+duration);
    gain.gain.setValueAtTime(.0001,t);gain.gain.exponentialRampToValueAtTime(TEAR_LEVEL[tier]*level,t+duration*.92);gain.gain.exponentialRampToValueAtTime(.0001,end-.02);
    osc.connect(gain);gain.connect(voiceOut(.4,pan));run(osc,t,end);
  }
  if(tier>=3)sparkles(t+duration*.55,tier*3,duration*.45,.016,{low:TEAR_TOP[tier],high:TEAR_TOP[tier]+12,decay:.14});
}
function playSoundEffect(kind,tier=0){
  if(!audio())return;
  try{
    const t=AC.currentTime+.015;
    if(kind==='tick'){ping(93,t,.05,.045,.12);hiss(t,.015,.025,{type:'highpass',f0:5000});}
    else if(kind==='nav'){hiss(t,.07,.025,{f0:900,f1:2600,q:.8});ep(81,t,.13,.03,.12);}
    else if(kind==='cell'){const step=[0,2,4,7,9,12,14,16,19,21][tier%10];harp(81+step,t,.22,.032,.25);ping(93+step,t,.08,.008,.3);}
    else if(kind==='fav'){harp(86,t,.28,.05,.3,-.2);harp(93,t+.09,.45,.05,.35,.2);ping(100,t+.12,.12,.012,.5,.4);}
    else if(kind==='unfav'){harp(81,t,.12,.03,.2);harp(76,t+.06,.14,.022,.2);}
    else if(kind==='claim'){ // a pack lands in your hands: a soft thud, a paper swish, three rising plinks and a twinkle
      thump(t,170,70,.2,.28);hiss(t,.2,.05,{f0:900,f1:5200,q:.8});
      harp(81,t+.05,.3,.05,.3,-.3);harp(86,t+.14,.34,.05,.3,0);harp(90,t+.23,.7,.055,.35,.3);ping(100,t+.25,.5,.018,.5,.5);
    }
    else if(kind==='flip'){
      hiss(t,.18,.05,{f0:600,f1:2600,q:.8,attack:.06});hiss(t+.34,.18,.04,{f0:2600,f1:700,q:.8,attack:.03});ping(93,t+.34,.05,.01,.3);
    }
    else if(kind==='sheet'){hiss(t,.12,.045,{type:'lowpass',f0:1200,f1:350});harp(81,t,.18,.03,.25);}
    else if(kind==='pop'){hiss(t,.07,.08,{type:'lowpass',f0:5200,f1:900});thump(t,240,110,.07,.1);}
    else if(kind==='levelUp'){ // a little fanfare: a run up the A chord, then home to a bright D major 9
      thump(t,150,48,.45,.4);hiss(t,.55,.03,{type:'highpass',f0:1800,f1:9000,attack:.4,wet:.3});
      pad(CHORD.V.pad,t,.66,.012,.25);
      [69,73,76,81,85,88,93].forEach((n,i)=>{harp(n,t+i*.07,i===6?.9:.32,.05,.35,i*.15-.45);if(i%2===0)ep(n-12,t+i*.07,.3,.018,.25);});
      const home=t+.62;
      thump(home,120,45,.4,.3);bass(38,home,1.4,.07);pad(CHORD.I.pad,home,1.4,.016,.06);
      strum(CHORD.I.keys,home,.012,1.25,.026,ep,.3);for(const n of [86,90,98])harp(n,home,1.3,.04,.45,(n-90)/12);
      sparkles(home+.05,10,.9,.018,{decay:.25});
    }
    else if(kind==='levelParty'){ // the level-up window: a cheerful tune over IV, V and home to I, with sparkles
      thump(t,140,50,.4,.35);thump(t+.98,150,46,.55,.45);
      pad(CHORD.IV.pad,t,.56,.013,.08);pad(CHORD.V.pad,t+.5,.52,.013,.06);pad(CHORD.I.pad,t+.98,1.75,.016,.08);
      bass(43,t,.5,.05);bass(45,t+.5,.48,.05);bass(38,t+.98,1.7,.07);
      [[83,0,.22],[83,.13,.22],[86,.26,.45],[88,.52,.24],[85,.65,.24],[88,.78,.3],[93,.98,1.4],[98,1.1,1.45]].forEach(([n,at,len],i)=>{
        ep(n,t+at,len,i>=6?.045:.04,.3,(i%3-1)*.25);harp(n+(i>=6?0:12),t+at,Math.min(len,.6),i>=6?.035:.022,.4,(1-i%3)*.25);
      });
      hiss(t+.7,.38,.03,{type:'highpass',f0:2500,f1:9000,attack:.25});
      sparkles(t+1.05,12,.8,.02,{decay:.3});
    }
    else if(kind==='tear'){ // the real tearing paper, and a tone that climbs toward the best card in the pack
      hiss(t,.72,.17,{f0:1100,f1:3600,q:1.1,attack:.05});
      for(let i=0;i<24;i++)hiss(t+Math.pow(i/24,.85)*.7,.035,.08+Math.random()*.1,{f0:2500+Math.random()*4000,q:3,pan:Math.random()*.8-.4});
      thump(t,160,90,.12,.07);
      // a tap-to-open pack is marked with its best card a frame after the call, so look a moment later
      const context=AC;
      setTimeout(()=>{if(AC===context&&AC.state!=='closed')try{resonance(t,.72,packTier());}catch{}},60);
    }
    else if(kind==='burst'){ // the pack pops open: a soft sub pop, a whoosh, a puff of stardust that rises with the best card
      thump(t,120,40,.45,.36+tier*.03);
      hiss(t,.42,.1,{type:'highpass',f0:600,f1:8000,attack:.02,wet:.3});
      hiss(t,.2,.08,{type:'lowpass',f0:3000,f1:300});
      sparkles(t+.03,4+tier*3,.4,.02,{low:81+tier*3,high:100+tier*2,decay:.25});
      if(tier>=2)strum([74,78,81,88].map(n=>n+12),t+.02,.025,.5,.022+tier*.004);
    }
    else if(kind==='rise'){
      hiss(t,.55,.07,{f0:500,f1:5200,q:1.2,attack:.4,wet:.3});
      [74,78,81,86].forEach((n,i)=>harp(n,t+i*.11,.45,.04));
    }
    else if(kind==='charge'){
      tone('sawtooth',82,660,t,.72,.06,.25,.5);tone('sine',164,1320,t,.72,.05,.3,.55);
      hiss(t,.72,.08,{type:'highpass',f0:900,f1:8000,attack:.6,wet:.3});
      PENTA.filter(n=>n>=74).slice(0,9).forEach((n,i)=>harp(n,t+.08+i*.07,.2,.02+.004*i));
    }
    else if(kind==='impact'){
      thump(t,150,30,tier>=4?1.3:1,tier>=4?.65:.5);
      hiss(t,.4,.14,{type:'lowpass',f0:7000,f1:160,wet:.3});hiss(t,.7,.04,{type:'highpass',f0:6000,f1:11000,attack:.02,wet:.5});
      bass(38,t,1.5,.08);strum(CHORD.I.keys,t,.01,1.5,.03,ep);for(const n of [86,90,93])harp(n,t,1.55,.04,.5);
    }
    else if(kind==='roll'){ // a drum roll that swells into a hit
      for(let i=0;i<22;i++){const k=i/21;thump(t+Math.pow(k,.8)*1.5,95+k*30,48,.14,.05+k*.17);}
      hiss(t,1.6,.05,{type:'bandpass',f0:300,f1:1600,q:.7,attack:1.4,wet:.3});
    }
    else if(kind==='bloop'){ // after a rare reveal: a light puff of stardust
      sparkles(t,3,.06,.022+tier*.002,{low:86+tier*2,high:100+tier*2,decay:.14});
    }
    else if(kind==='swell'){ // SR build-up: air rising over IV, leaving a breath before the card lands on I
      hiss(t,1.4,.045+tier*.005,{type:'bandpass',f0:280,f1:2400,q:.6,attack:1,wet:.4});
      pad(CHORD.IV.pad,t,1.75,.013,1.2,2200);
      [79,83,86,90].forEach((n,i)=>harp(n,t+.25+i*.3,.4,.022+i*.004,.45,i*.3-.45));
      sparkles(t+.7,5,.8,.012,{decay:.18});
    }
    else if(kind==='urIntro'){ // SSR: a quick rise, a breath of silence, then a drop onto a wide chord and a crystal shimmer
      hiss(t,.21,.1,{type:'highpass',f0:1500,f1:9000,attack:.18,wet:.05});
      tone('sine',220,880,t,.21,.035,.05,.15);
      hush(t+.21,t+.36);
      const hit=t+.36;
      thump(hit,110,34,1.1,.7);bass(38,hit,1.8,.08);
      pad([...CHORD.I.pad,76],hit,2.4,.017,.05,3200);
      strum(CHORD.I.keys,hit,.012,1.8,.03,ep,.35);
      for(const n of [86,90,93])harp(n,hit,1.9,.042,.5,(n-90)/8);
      for(const n of [98,105])harp(n,hit+.04,1.2,.02,.6,n===98?-.5:.5);
      hiss(hit,1.2,.035,{type:'highpass',f0:6000,f1:11000,attack:.02,wet:.5});
      const up=CHORD.IV.up;
      up.forEach((n,i)=>harp(n,t+.62+i*.052,.45,.034,.4,i/up.length*1.2-.6));
      CHORD.V.up.slice().reverse().forEach((n,i)=>harp(n,t+1.24+i*.052,.45,.03,.4,.6-i/up.length*1.2));
      hiss(t+1.5,.6,.06,{type:'highpass',f0:1200,f1:9500,attack:.52,wet:.3});
      sparkles(t+1.5,8,.9,.014,{decay:.2});
    }
    else if(kind==='urBuild'){ // UR: waves climbing IV, V, vi, each one closer, then a breath of silence before the drop
      const stop=t+1.85,waves=[[0,'IV'],[.75,'V'],[1.35,'vi']];
      waves.forEach(([w,name],k)=>{
        const at=t+w,next=k<2?t+waves[k+1][0]+.06:stop,chord=CHORD[name];
        hiss(at,Math.min(.45,next-at),.04+k*.025,{type:'bandpass',f0:300,f1:2600+k*1200,q:.6,attack:.4,wet:.15});
        thump(at+.45,95+k*10,40,k<2?.55:.05,.4+k*.12);
        pad(chord.pad,at,next-at,.012+k*.004,Math.min(.3,(next-at)*.5),2000+k*600);
        chord.up.slice(0,5+k).forEach((n,i)=>{const on=at+.05+i*(.07-k*.012);harp(n,on,Math.max(.05,Math.min(.6,stop-on-.06)),.035+k*.006,.25,i*.2-.5);});
      });
      // the last climb: a snare-like roll of noise ticks tightening into the gap
      for(let i=0;i<10;i++){const at=t+1.35+(1-Math.pow(1-i/10,1.6))*.45;hiss(at,.03,.03+i*.006,{type:'highpass',f0:3000,f1:6000,wet:.05});}
      hiss(t,1.85,.07,{type:'highpass',f0:800,f1:9000,attack:1.75,wet:.15});
      tone('sine',73.4,146.8,t,1.84,.05,.1,1.7);
      hush(stop,t+1.985);
      thump(t+2.25,100,40,.8,.45); // the groove after the drop keeps the old pulse
    }
    else if(kind==='urDrop'){ // the drop: a sub falls away under a wide, bright chord and a high crystal shimmer, then waves of runs over IV-V-iii-vi
      thump(t,90,28,1.8,1.05);thump(t+.02,60,28,1.6,.55);bass(38,t,1.4,.09);
      hiss(t,1.8,.045,{type:'highpass',f0:6000,f1:12000,attack:.02,wet:.6});
      hiss(t,.9,.08,{type:'lowpass',f0:9000,f1:400,wet:.4});
      pad([...CHORD.I.pad,76,81],t,1.15,.02,.04,3600);
      strum(CHORD.I.keys,t,.01,1.6,.034,ep,.35);
      for(const n of [86,90,93])harp(n,t,1.8,.045,.5,(n-90)/8);
      for(const [n,p] of [[98,-.6],[100,.6],[105,0]])harp(n,t+.03,1.4,.022,.6,p);
      sparkles(t+.05,18,1.1,.016,{low:93,high:110,decay:.22});
      PENTA.filter(n=>n>=74&&n<=98).reverse().forEach((n,i)=>harp(n,t+.15+i*.06,.7,.032,.45,.6-i*.12));
      ['IV','V','iii','vi'].forEach((name,wave)=>{
        const at=t+.9+wave*.95,chord=CHORD[name],len=wave<3?1.1:.8;
        pad(chord.pad,at,len,.014+wave*.002,.12,2800);bass(chord.root,at,len,.05);
        hiss(at,.9,.025+wave*.008,{type:'bandpass',f0:400,f1:3600,q:.6,attack:.45,wet:.4});
        chord.up.forEach((n,i)=>harp(n,at+i*.045,.55,.026+wave*.003,.45,i*.15-.55));
        chord.up.slice().reverse().forEach((n,i)=>harp(n,at+.5+i*.04,.45,.02,.45,.55-i*.15));
        thump(at+.42,100,42,.6,.35);
      });
    }
    else if(kind==='urShimmer'){ // the holographic skin breaking up into falling stardust
      const notes=PENTA.filter(n=>n>=86&&n<=108);
      for(let i=0;i<30;i++){const k=i/30;ping(notes[Math.max(0,Math.min(notes.length-1,Math.round((1-k)*(notes.length-1)+(Math.random()-.5)*4)))],t+k*1.25+Math.random()*.05,.08+Math.random()*.12,.016,.6,Math.random()*1.6-.8);}
      hiss(t,1.3,.035,{type:'highpass',f0:5000,f1:11000,attack:.3,wet:.6});
    }
    else if(kind==='urLand'){ // the card settles: home on a wide D major 9, crystal on top, stardust drifting off
      thump(t,110,36,1,.7);bass(38,t,2.4,.08);
      pad([...CHORD.I.pad,76],t,3.15,.018,.05,3200);
      strum([62,66,69,73,76,81],t,.03,2.2,.03,ep,.35);
      strum([74,78,81,85,88,93],t,.03,2.4,.035,harp,.5);
      for(const [n,p] of [[98,-.5],[105,.5]])harp(n,t+.2,1.6,.022,.6,p);
      hiss(t,1.4,.04,{type:'highpass',f0:6000,f1:11000,attack:.01,wet:.6});
      sparkles(t+.3,14,2.2,.016,{decay:.3});
    }
    else if(kind==='reveal'){
      if(tier===0){ // N: one light music-box note, a different one each time
        const n=pickNote([81,83,86,88,90]);
        harp(n,t,.3,.045,.25,Math.random()*.6-.3);ping(n+12,t,.08,.008,.3);hiss(t,.03,.012,{type:'highpass',f0:5000});
      }else if(tier===1){ // R: a quick sparkling add9 arpeggio
        const notes=pickNote([[74,78,81,88],[79,83,86,90],[76,81,83,88]]);
        strum(notes,t,.085,.5,.05,harp,.35);ep(notes[0]-12,t,.55,.02,.25);ep(notes[3],t+.255,.55,.018,.3);
        sparkles(t+.3,3,.25,.012,{decay:.15});
      }else if(tier===2){ // SR: home on I with a bright harp arpeggio, a soft piano dyad and a little stardust
        thump(t,110,45,.4,.25);bass(38,t,1.6,.05);
        pad(CHORD.I.pad.slice(1),t,2.45,.012,.15);
        strum([74,78,81,85,88,93],t,.07,1,.055,harp,.4);
        ep(86,t+.5,1.2,.035,.3,-.3);ep(90,t+.5,1.2,.03,.3,.3);
        hiss(t+.1,1.4,.018,{type:'highpass',f0:6000,f1:10000,attack:.4,wet:.5});
        sparkles(t+.5,6,1.1,.016,{decay:.22});
      }else{ // SSR / UR card: a sub under a rising harp run, a wide bright chord, a crystal chord above it, stardust
        const grand=tier===4,chordAt=t+(grand?.6:.48);
        thump(t,grand?95:110,32,grand?1.1:.8,grand?.5:.35);
        strum(grand?[74,76,78,81,85,86,90,93,98]:[74,78,81,85,88,93],t,grand?.058:.068,.9,.05,harp,.4);
        pad([...CHORD.I.pad,76],t,grand?5:3.4,.016,.3,3000);bass(38,chordAt,2,.07);
        strum(CHORD.I.keys,chordAt,.012,2.2,.03,ep,.35);
        for(const n of [86,90,93])harp(n,chordAt,2.2,.045,.5,(n-90)/8);
        if(grand)for(const [n,p] of [[93,-.6],[98,0],[100,.6],[105,0]])harp(n,chordAt+.55,2.4,.028,.6,p);
        hiss(t+.1,grand?3:1.8,.022,{type:'highpass',f0:7000,f1:11000,attack:.4,wet:.5});
        sparkles(t+.8,grand?26:10,grand?3.4:1.8,.018,{decay:.22});
      }
    }
  }catch{}
}
function tearStart(){
  if(!audio()||tearNodes)return;
  try{
    const src=AC.createBufferSource(),filter=AC.createBiquadFilter(),gain=AC.createGain();
    src.buffer=noiseBuf;src.loop=true;filter.type='bandpass';filter.frequency.value=1800;filter.Q.value=1.2;gain.gain.value=0;
    src.connect(filter);filter.connect(gain);gain.connect(master);src.start();
    // the climbing tone: a root and its fifth, silent until the pack moves
    const ring=AC.createGain();ring.gain.value=0;ring.connect(voiceOut(.4));
    const tones=[1,1.5].map(mult=>{const osc=AC.createOscillator();osc.type='sine';osc.frequency.value=hz(TEAR_TOP[0])/2*mult;osc.connect(ring);osc.start();return osc;});
    tearNodes={src,filter,gain,ring,tones,sources:[src,...tones]};
  }catch{}
}
function tearDrive(speed,p){
  if(!tearNodes)return;
  try{
    const t=AC.currentTime,{gain,filter,ring,tones}=tearNodes,tier=packTier();
    gain.gain.cancelScheduledValues(t);
    gain.gain.setTargetAtTime(Math.min(.28,speed*6),t,.015);
    gain.gain.setTargetAtTime(0,t+.07,.05);
    filter.frequency.setTargetAtTime(1500+p*2600,t,.03);
    const base=hz(TEAR_TOP[tier])/2*Math.pow(2,p);
    tones.forEach((osc,i)=>osc.frequency.setTargetAtTime(base*(i?1.5:1),t,.04));
    ring.gain.cancelScheduledValues(t);
    ring.gain.setTargetAtTime(TEAR_LEVEL[tier]*(.35+.65*p)*Math.min(1,speed*60),t,.05);
    ring.gain.setTargetAtTime(0,t+.12,.2);
    if(speed>.004&&Math.random()<.55)hiss(t,.03,.06+Math.random()*.07,{f0:2800+Math.random()*3600,q:3});
    if(tier>=3&&speed>.004&&Math.random()<.12*tier)ping(pickNote(PENTA.filter(n=>n>=TEAR_TOP[tier]-5&&n<=TEAR_TOP[tier]+7)),t,.12,.014,.5,Math.random()*1.2-.6);
  }catch{}
}
function tearStop(){
  if(!tearNodes)return;
  const nodes=tearNodes,{gain,ring}=nodes;tearNodes=null;
  try{
    const t=AC.currentTime;
    for(const g of [gain,ring]){g.gain.cancelScheduledValues(t);g.gain.setTargetAtTime(0,t,.04);}
    stopTear(nodes,t+.3);
  }catch{}
}

/* Recover Web Audio after a tab/app switch, phone lock, or audio interruption. */
function onAudioForeground(){
  if(!document.hidden&&save.sound)resumeAudioContext();
}
function onAudioGesture(event){
  if(!event.isTrusted||!save.sound||document.hidden)return;
  if(audioRebuildAfterReturn){
    audioRebuildAfterReturn=false;
    if(AC)resetAudioContext();
  }
  audio();
}
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){
    if(iosAudio&&AC)audioRebuildAfterReturn=true;
    tearStop();
  }else onAudioForeground();
});
window.addEventListener('pagehide',()=>{if(iosAudio&&AC)audioRebuildAfterReturn=true;});
window.addEventListener('pageshow',onAudioForeground);
window.addEventListener('focus',onAudioForeground);
// Capture before the game's sound handlers. Touch-end is important for iOS user activation.
for(const event of ['pointerdown','touchend','keydown']){
  document.addEventListener(event,onAudioGesture,{capture:true,passive:true});
}

/* ---------- particles ---------- */
const fx=byId('fx'),fxCtx=fx.getContext('2d'),flash=byId('flash');
const TIER_COLORS=[['#a9b6cc','#c9d3e3','#8e9bb3'],['#2f7bff','#6fb0ff','#1d5fe0'],['#8b4dff','#b98cff','#ff6fd0','#6a35e0'],['#ff9f0a','#ffc93c','#ff7a1a','#ffd978'],['#ff3d7f','#ff9f0a','#ffd60a','#22d39a','#2f9bff','#a855f7']];
let fxDpr=1,particles=[],rings=[],fxRunning=false,fxLast=0,fxRaf=0;
function sizeFx(){fxDpr=renderDpr();const w=Math.max(1,Math.round(innerWidth*fxDpr)),h=Math.max(1,Math.round(innerHeight*fxDpr));if(fx.width!==w||fx.height!==h){fx.width=w;fx.height=h;}}
function clearFxSurface(){fxCtx.setTransform(1,0,0,1,0,0);fxCtx.globalAlpha=1;fxCtx.globalCompositeOperation='source-over';fxCtx.clearRect(0,0,fx.width,fx.height);}
function clearTransientFx(){particles.length=0;rings.length=0;bubbles.length=0;bands.length=0;flyers.length=0;clearFxSurface();flash.classList.remove('go');if(!fxHooks.length){if(fxRaf)cancelAnimationFrame(fxRaf);fxRaf=0;fxRunning=false;fx.hidden=true;}}
function clearMouthFx(){motes.length=0;pack3d.mouthDirty=false;const c=byId('ribbons'),ctx=c.getContext('2d');ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;ctx.clearRect(0,0,c.width,c.height);c.width=c.height=1;}
let chestEffectOwner=null;
function emit(x,y,count,{colors,angle=-Math.PI/2,spread=Math.PI,speed=[80,400],life=[.5,1.2],size=[1.5,4],gravity=420,drag=2,delay=0,jitter=0,confetti=false,shape=null}){
  if(motion.matches||document.hidden)return;
  if(mobileRender)count=Math.ceil(count*.60);
  for(let i=0;i<count;i++){
    const a=angle+(Math.random()-.5)*spread,v=speed[0]+Math.random()*(speed[1]-speed[0]);
    particles.push({x:x+(Math.random()-.5)*jitter,y:y+(Math.random()-.5)*jitter*.3,vx:Math.cos(a)*v,vy:Math.sin(a)*v,age:-delay-Math.random()*.08,
      life:life[0]+Math.random()*(life[1]-life[0]),size:size[0]+Math.random()*(size[1]-size[0]),gravity,drag,color:colors[Math.floor(Math.random()*colors.length)],spin:Math.random()*TAU,star:Math.random()<.22,confetti,shape,owner:chestEffectOwner,turn:(Math.random()-.5)*14,flip:6+Math.random()*10});
  }
  const cap=mobileRender?240:600;if(particles.length>cap)particles.splice(0,particles.length-cap);
  startFx();
}
let bubbles=[],bands=[],flyers=[],fxHooks=[];
function startFx(){if(!fxRunning){fxRunning=true;fxLast=performance.now();sizeFx();fx.hidden=false;fxRaf=requestAnimationFrame(fxLoop);}}
function ring(x,y,color,radius,span,delay=0){
  if(motion.matches)return;
  rings.push({x,y,color,radius,span,age:-delay,owner:chestEffectOwner});if(rings.length>(mobileRender?12:32))rings.shift();startFx();
}
function ripples(x,y,colors,count,radius,span=1.6,gap=.28){for(let i=0;i<count;i++)ring(x,y,colors[i%colors.length],radius*(1-i*.07),span,i*gap);}
function bubble(x,y,count,{colors,spreadX=60,spreadY=16,size=[3,10],rise=[30,90],life=[1.8,3.2],window=.8}={}){
  if(motion.matches)return;
  for(let i=0;i<count;i++)bubbles.push({x:x+(Math.random()-.5)*2*spreadX,y:y+(Math.random()-.5)*2*spreadY,r:size[0]+Math.random()*(size[1]-size[0]),vy:-(rise[0]+Math.random()*(rise[1]-rise[0])),amp:3+Math.random()*9,freq:.8+Math.random()*1.4,phase:Math.random()*TAU,age:-Math.random()*window,life:life[0]+Math.random()*(life[1]-life[0]),color:colors[Math.floor(Math.random()*colors.length)]});
  const cap=mobileRender?55:130;if(bubbles.length>cap)bubbles.splice(0,bubbles.length-cap);
  startFx();
}
function band(colors,{duration=1.4,thick=.5,amp=16,alpha=.8,delay=0}={}){
  if(motion.matches)return;
  bands.push({colors,duration,thick,amp,alpha,age:-delay,phase:Math.random()*TAU});if(bands.length>(mobileRender?2:4))bands.shift();startFx();
}
function mote(x,y,r,color,alpha,star){
  if(!Number.isFinite(x)||!Number.isFinite(y)||!Number.isFinite(r)||!Number.isFinite(alpha)||r<=0||alpha<=0)return;
  fxCtx.globalAlpha=Math.min(1,alpha);fxCtx.fillStyle=color;fxCtx.beginPath();
  if(star){const k=r*2.2;fxCtx.moveTo(x,y-k);fxCtx.quadraticCurveTo(x,y,x+k,y);fxCtx.quadraticCurveTo(x,y,x,y+k);fxCtx.quadraticCurveTo(x,y,x-k,y);fxCtx.quadraticCurveTo(x,y,x,y-k);}
  else fxCtx.arc(x,y,r,0,TAU);
  fxCtx.fill();
}
// sakura petals (they flip as they fall) and prism shards: shapes turned and squashed instead of round motes
function shapeMote(p,alpha){
  if(!Number.isFinite(p.x)||!Number.isFinite(p.y)||alpha<=0)return;
  const s=p.size*2.3,turn=Math.cos(p.age*p.flip*.45+p.spin);
  fxCtx.save();fxCtx.translate(p.x,p.y);fxCtx.rotate(p.spin+p.age*p.turn*.3);fxCtx.scale(1,Math.max(.14,Math.abs(turn)));
  fxCtx.globalAlpha=Math.min(1,alpha)*(turn<0?.78:1);fxCtx.fillStyle=p.color;fxCtx.beginPath();
  if(p.shape==='petal'){
    fxCtx.moveTo(0,s);fxCtx.bezierCurveTo(s*.95,s*.35,s*.78,-s*.72,s*.3,-s);fxCtx.lineTo(0,-s*.7);fxCtx.lineTo(-s*.3,-s);fxCtx.bezierCurveTo(-s*.78,-s*.72,-s*.95,s*.35,0,s);
    fxCtx.fill();
  }else{
    fxCtx.moveTo(0,-s*1.35);fxCtx.lineTo(s*.5,s*.55);fxCtx.lineTo(-s*.36,s*.8);fxCtx.closePath();fxCtx.fill();
    fxCtx.globalAlpha*=.8;fxCtx.strokeStyle=FX.edge;fxCtx.lineWidth=.9;fxCtx.beginPath();fxCtx.moveTo(0,-s*1.35);fxCtx.lineTo(s*.5,s*.55);fxCtx.stroke();
  }
  fxCtx.restore();
}
const easeInOut=t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;
function fxLoop(now){
  fxRaf=0;
  if(mobileRender&&now-fxLast<30&&!document.hidden){fxRaf=requestAnimationFrame(fxLoop);return;}
  const ageDt=Math.max(0,(now-fxLast)/1000),dt=Math.min(.05,ageDt);fxLast=now;
  const w=innerWidth,h=innerHeight,t=now/1000;
  clearFxSurface();fxCtx.setTransform(fxDpr,0,0,fxDpr,0,0);
  bands=bands.filter(b=>(b.age+=ageDt)<b.duration);
  for(const b of bands){
    if(b.age<0)continue;
    const u=easeInOut(b.age/b.duration),th=b.thick*h,lead=h+b.amp*2-u*(h+th+b.amp*4);
    const lead_y=x=>lead+b.amp*Math.sin(x*.012+t*2.2+b.phase)+b.amp*.45*Math.sin(x*.031-t*3.1+b.phase*2);
    const trail_y=x=>lead+th+b.amp*Math.sin(x*.014-t*2+b.phase+1.3)+b.amp*.4*Math.sin(x*.027+t*2.6);
    const g=fxCtx.createLinearGradient(0,lead,0,lead+th);
    g.addColorStop(0,rgba(b.colors[0],0));
    b.colors.forEach((c,i)=>g.addColorStop(.2+.6*i/Math.max(1,b.colors.length-1),c));
    g.addColorStop(1,rgba(b.colors[b.colors.length-1],0));
    fxCtx.globalAlpha=b.alpha;fxCtx.fillStyle=g;fxCtx.beginPath();
    for(let x=0;x<=w+8;x+=8)fxCtx.lineTo(x,lead_y(x));
    for(let x=Math.ceil((w+8)/8)*8;x>=0;x-=8)fxCtx.lineTo(x,trail_y(x));
    fxCtx.closePath();fxCtx.fill();
  }
  rings=rings.filter(r=>(r.age+=ageDt)<r.span);
  for(const r of rings){
    if(r.age<0)continue;
    const p=r.age/r.span,e=1-Math.pow(1-p,4),a=Math.pow(1-p,1.5);
    fxCtx.strokeStyle=r.color;
    fxCtx.globalAlpha=a*.5;fxCtx.lineWidth=1.2;fxCtx.beginPath();fxCtx.arc(r.x,r.y,r.radius*e,0,TAU);fxCtx.stroke();
  }
  bubbles=bubbles.filter(b=>(b.age+=ageDt)<b.life);
  for(const b of bubbles){
    if(b.age<0)continue;
    const q=b.age/b.life,y=b.y+b.vy*b.age,x=b.x+Math.sin(b.age*b.freq*Math.PI+b.phase)*b.amp;
    const pop=q>.86?(q-.86)/.14:0,r=b.r*Math.min(1,b.age*3)*(1+pop*.45),a=(q<.12?q/.12:1)*(1-pop);
    if(r<=.2)continue;
    mote(x,y,Math.min(r,4.2),b.color,a*.9,b.r>7.5);
  }
  particles=particles.filter(p=>(p.age+=ageDt)<p.life);
  for(const p of particles){
    if(p.age<0)continue;
    const damp=Math.exp(-p.drag*dt);
    p.vx*=damp;p.vy=p.vy*damp+p.gravity*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;
    const t2=p.age/p.life,fade=t2<.15?t2/.15:Math.pow(1-t2,1.3),flicker=.8+.2*Math.sin(p.age*9+p.spin);
    if(p.shape==='petal'){p.x+=Math.sin(p.age*2.1+p.spin)*30*dt;shapeMote(p,Math.min(1,t2/.06)*Math.min(1,(1-t2)/.25));}
    else if(p.shape)shapeMote(p,fade*flicker);
    else mote(p.x,p.y,p.size*(1.15-.45*t2),p.color,fade*flicker,p.star);
  }
  flyers=flyers.filter(f=>(f.age+=ageDt)<f.life);
  for(const f of flyers){ // the same motes, flown along a spiral to a target
    if(f.age<0)continue;
    const k=f.age/f.life,e=k*k*(3-2*k),r=f.rad*Math.sin(Math.PI*k)*(1-k*.4),a=f.phase+f.turn*TAU*e;
    mote(f.sx*(1-e)+f.tx*e+Math.cos(a)*r,f.sy*(1-e)+f.ty*e+Math.sin(a)*r*.7,f.size*(1.2-.45*k),f.color,Math.min(1,k*6)*(k>.9?(1-k)*10:1)*(.8+.2*Math.sin(f.age*9+f.phase)),f.star);
  }
  fxHooks=fxHooks.filter(hook=>{try{return hook(dt)!==false;}catch(e){console.warn('Effect interrupted',e);recoverChargeFx();return false;}});
  fxCtx.globalAlpha=1;
  if(particles.length||rings.length||bubbles.length||bands.length||flyers.length||fxHooks.length)fxRaf=requestAnimationFrame(fxLoop);
  else{fxRunning=false;clearFxSurface();fx.hidden=true;}
}
const DOT_COLORS=MOUTH_COLORS;
function floatDots(x,y,tier,count,spread){emit(x,y,count,{colors:DOT_COLORS[tier],spread:TAU,speed:[20,140],life:[1.4,3],size:[1.4,3.8],gravity:-34,drag:1.4,jitter:spread});}
function burstFx(rect,tier){
  const x=rect.x+rect.width*.5,y=rect.y+rect.height*.14;
  flash.className='flash '+RARITIES[tier].key;void flash.offsetWidth;flash.classList.add('go');
  ripples(x,y,TIER_COLORS[tier],2+Math.min(tier,2),Math.max(innerWidth,innerHeight)*(.3+tier*.08),1.4,.22);
  emit(x,y,30+tier*22,{colors:DOT_COLORS[tier],spread:2.2,speed:[90,420+tier*60],life:[.8,1.6+tier*.2],size:[1.2,3.4],gravity:-40,drag:2.2,jitter:rect.width*.6});
}
// Effect palettes live in the stylesheet (--fx-*), read once: sakura, prism shards, and the ten-pull beam per tier.
const FX=(()=>{
  const css=getComputedStyle(document.documentElement),list=name=>css.getPropertyValue('--fx-'+name).split(',').map(c=>c.trim()).filter(Boolean);
  return {sakura:list('sakura'),prism:list('prism'),holo:list('holo'),gold:list('gold'),srBand:list('sr-band'),srBand2:list('sr-band-2'),edge:list('edge')[0]||'white',beam:[0,1,2,3,4].map(t=>list('beam-'+t))};
})();
// petals and shards come with SSR (a few) and UR (many); N and R stay clean
function petalRain(count){emit(innerWidth/2,-30-innerWidth*.18,count,{colors:FX.sakura,angle:Math.PI/2,spread:.9,speed:[60,150],life:[3.8,5.4],size:[2.6,4.4],gravity:170,drag:.85,jitter:innerWidth*1.15,shape:'petal'});}
function shardBurst(x,y,count,speed=[180,560]){emit(x,y,count,{colors:FX.prism,spread:TAU,speed,life:[.8,1.5],size:[2,3.8],gravity:300,drag:1.7,shape:'shard'});}
const dim=byId('dim'),urSplash=byId('urSplash'),frame=byId('frame'),rays=byId('rays'),beat=byId('beat');
const urCutin=byId('urCutin'),urCutinLine=urCutin.querySelector('p');
let ceremonyLive=null; // the reveal playing now, which a tap can skip
function dimTo(value){dim.style.opacity=String(value);}
function hideCutin(){urCutin.classList.remove('go','hush');}
function endCeremony(){
  revealTimers.forEach(clearTimeout);revealTimers=[];ctaRow?.classList.remove('waiting');
  clearTransientFx();dimTo(0);urSplash.classList.remove('go');rays.classList.remove('go');beat.classList.remove('go');card?.classList.remove('foil','dissolve');
  hideCutin();ceremonyLive=null;
  card?.querySelector('.card-record')?.removeAttribute('hidden');
  if(card)delete card.dataset.fcHold;
}
function cardCenter(){const r=card.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2,r];}
const ctaRow=document.querySelector('.cta-row');
// The card can be moved on from as soon as it has landed; the light show after it no longer holds the button.
const REVEAL_DONE=[650,1250,2600,4100,6400],SSR_EFFECT_END=8400,UR_EFFECT_END=10200,XR_EFFECT_END=12400;
// The UR wish line: black, manga speed lines, the wish in the middle for about a second. It goes still at the
// sound's breath (1.85 s after urBuild starts) and gives way to the drop at 2.0 s.
function urCutinAt(at,person,start=0){
  at(start+750,()=>{urCutinLine.textContent=person.wish?`「${person.wish}」`:nameOf(person);urCutin.classList.remove('hush');void urCutin.offsetWidth;urCutin.classList.add('go');});
  at(start+1850,()=>urCutin.classList.add('hush'));
}
// The drop: the UR mark, a white-hot flash, prism shards and rainbow bands.
function urDropFx(cx,cy){
  hideCutin();sfx('urDrop');
  urSplash.querySelector('b').textContent='UR';urSplash.className='ur-splash ur';void urSplash.offsetWidth;urSplash.classList.add('go');
  flash.className='flash UR';void flash.offsetWidth;flash.classList.add('go');
  shardBurst(cx,cy,26);
  band(FX.holo,{duration:3,thick:1.5,amp:28,alpha:.9});band(FX.holo.slice().reverse(),{duration:3.2,thick:.7,amp:20,alpha:.5,delay:.3});
  bubble(innerWidth/2,innerHeight+10,50,{colors:TIER_COLORS[4],spreadX:innerWidth*.55,size:[4,16],rise:[140,320],life:[2.2,3.4],window:2});
}
function ceremony(person){
  const tier=person.tier,colors=TIER_COLORS[tier],at=(ms,run)=>revealTimers.push(setTimeout(run,ms));
  ceremonyLive={tier,xr:!!person.xr};
  // an XR card lands later than a UR (its show runs ~1s longer), so the buttons wait for its own beat
  at(person.xr?7600:REVEAL_DONE[tier],()=>{ctaRow.classList.remove('waiting');ceremonyLive=null;if(!revealQueue.length)checkTrophies();});
  const present=()=>{
    cardStage.classList.remove('stack-pending');
    cardStage.classList.add('lit');
    card.classList.remove('hold');
    card.classList.add('reveal-'+tier);
    card.querySelector('.card-record')?.removeAttribute('hidden');
    delete card.dataset.fcHold;
    fitCardText();
  };
  const big=Math.max(innerWidth,innerHeight);
  if(tier===0){present();sfx('reveal',0);return;}
  if(tier===1){
    present();sfx('flip');
    at(620,()=>{sfx('reveal',1);const [x,y,r]=cardCenter();ripples(x,y,colors,2,big*.55,1.7,.32);floatDots(x,y,1,24,r.width*.8);});
    return;
  }
  const rise=(bandColors,soft)=>{ // the old SSR build-up, now used for SR
    dimTo(.5);sfx('swell',tier);
    band(bandColors[0],{duration:1.7,thick:.45,amp:18,alpha:.55});
    band(bandColors[1],{duration:1.9,thick:.28,amp:12,alpha:.42,delay:.2});
    bubble(innerWidth/2,innerHeight+10,30,{colors,spreadX:innerWidth*.5,size:[3,12],rise:[120,260],life:[2,3.2],window:1.2});
    at(700,()=>{present();sfx('flip');});
    at(2000,()=>{sfx('reveal',soft?2:3);const [x,y,r]=cardCenter();ripples(x,y,colors,4,big*.85,2.1,.3);bubble(x,r.bottom-10,22,{colors,spreadX:r.width*.7,size:[2,6],rise:[40,130],window:1.6});floatDots(x,y,tier,70,r.width*1.2);});
    for(const d of [2100,2300,2520,2800,3080])at(d,()=>sfx('bloop',tier));
    at(5400,()=>dimTo(0));
  };
  if(tier===2){rise([FX.srBand,FX.srBand2],true);return;}
  const splash=(text,cls)=>{urSplash.querySelector('b').textContent=text;urSplash.className='ur-splash '+cls;void urSplash.offsetWidth;at(380,()=>urSplash.classList.add('go'));};
  if(tier===3){ // gold: a quick rise, a breath, the drop; the card lands with a few petals and shards
    dimTo(.7);sfx('urIntro');
    band(FX.gold,{duration:2.7,thick:1.35,amp:26,alpha:.86});
    band(FX.gold.slice().reverse(),{duration:2.9,thick:.6,amp:18,alpha:.45,delay:.25});
    bubble(innerWidth/2,innerHeight+10,60,{colors,spreadX:innerWidth*.55,size:[4,16],rise:[140,320],life:[2.2,3.4],window:2});
    splash('SSR','ssr');
    at(2600,()=>{present();sfx('flip');});
    at(4100,()=>{sfx('reveal',4);const [x,y,r]=cardCenter();ripples(x,y,colors,6,big,2.5,.26);bubble(x,r.bottom,22,{colors,spreadX:r.width*.8,size:[2,6],rise:[40,150],window:2});floatDots(x,y,3,80,r.width*1.4);shardBurst(x,y,8);petalRain(14);});
    for(const d of [4200,4380,4560,4820,5100,5440])at(d,()=>sfx('bloop',3));
    at(5600,()=>{const end=performance.now()+2400;const drift=()=>{if(performance.now()>end||screen!=='result')return;floatDots(Math.random()*innerWidth,innerHeight*(.3+Math.random()*.6),3,2,40);revealTimers.push(setTimeout(drift,140));};drift();});
    at(SSR_EFFECT_END,()=>dimTo(0));
    return;
  }
  // XR: the crossover tier. The UR ceremony's bones, but brighter and longer — a platinum starfall rises, the XR mark
  // drops in white-hot, and the card lands under a double storm of petals, shards and rainbow bands.
  if(person.xr){
    dimTo(.95);sfx('urBuild');
    rays.classList.remove('go');void rays.offsetWidth;rays.classList.add('go');
    const cx=innerWidth/2,cy=innerHeight*.45,pulse=(k,scale)=>{ripples(cx,cy,[FX.holo[k%6]],1,big*scale,.9,0);beat.classList.remove('go');void beat.offsetWidth;beat.classList.add('go');};
    [0,550,1000,1350,1650].forEach((d,i)=>at(d+350,()=>pulse(i,.3+i*.09)));
    for(let i=0;i<10;i++)at(800+Math.pow(i/10,.6)*1400,()=>floatDots(cx+(Math.random()-.5)*innerWidth*.7,cy+(Math.random()-.5)*innerHeight*.45,4,3,26));
    urCutinAt(at,person);
    at(2600,()=>{ // the XR drop: platinum flash, the XR splash, prism shards, rainbow bands and a starfall
      hideCutin();sfx('urDrop');
      urSplash.querySelector('b').textContent='XR';urSplash.className='ur-splash ur xr';void urSplash.offsetWidth;urSplash.classList.add('go');
      flash.className='flash UR';void flash.offsetWidth;flash.classList.add('go');
      shardBurst(cx,cy,34);
      band(FX.holo,{duration:3.4,thick:1.9,amp:34,alpha:.95});
      band(FX.holo.slice().reverse(),{duration:3.6,thick:.9,amp:24,alpha:.55,delay:.35});
      band(FX.gold,{duration:3.2,thick:.5,amp:16,alpha:.4,delay:.6});
      bubble(innerWidth/2,innerHeight+10,70,{colors:[...FX.holo,...FX.gold],spreadX:innerWidth*.6,size:[4,18],rise:[150,360],life:[2.4,3.8],window:2.4});
    });
    for(let i=0;i<5;i++)at(3400+i*800+380,()=>pulse(i+4,.28));
    at(4600,()=>{card.classList.add('foil');present();});
    at(5700,()=>{
      sfx('urShimmer');card.classList.add('dissolve');
      const r=card.getBoundingClientRect(),start=performance.now(),dur=1500;
      const shed=()=>{const k=(performance.now()-start)/dur;if(k>1||screen!=='result')return;
        const y=r.top+r.height*k;for(let i=0;i<9;i++)emit(r.left+r.width*Math.random(),y,1,{colors:Math.random()<.5?FX.holo:FX.gold,angle:-Math.PI/2,spread:1.5,speed:[50,190],life:[.8,1.6],size:[1.2,3.4],gravity:-70,drag:1.6});
        revealTimers.push(setTimeout(shed,30));};
      shed();
    });
    at(7300,()=>{
      sfx('urLand');card.classList.remove('foil','dissolve');
      const [x,y,r]=cardCenter();ripples(x,y,colors,7,big*1.25,2.6,.22);floatDots(x,y,4,110,r.width*1.6);shardBurst(x,y,30);petalRain(60);
      at(900,()=>{petalRain(34);shardBurst(x,y,14);});
      for(let k=0;k<4;k++)at(k*220,()=>emit(innerWidth/2,-12,36,{colors:FX.holo,spread:TAU,speed:[30,170],life:[2.8,4.2],size:[2,4.6],gravity:150,drag:1.1,jitter:innerWidth*.6}));
    });
    at(8200,()=>{const end=performance.now()+3200;const drift=()=>{if(performance.now()>end||screen!=='result')return;floatDots(Math.random()*innerWidth,innerHeight*(.25+Math.random()*.6),4,3,44);petalRain(4);revealTimers.push(setTimeout(drift,120));};drift();});
    at(XR_EFFECT_END,()=>{dimTo(0);rays.classList.remove('go');});
    return;
  }
  // UR: a beat builds, goes black with the wish line, drops into the UR mark, then the card arrives sheathed in
  // holographic foil that breaks into light, under a storm of petals and shards
  dimTo(.9);sfx('urBuild');
  rays.classList.remove('go');void rays.offsetWidth;rays.classList.add('go');
  const cx=innerWidth/2,cy=innerHeight*.45,pulse=(k,scale)=>{ripples(cx,cy,[FX.holo[k%6]],1,big*scale,.9,0);beat.classList.remove('go');void beat.offsetWidth;beat.classList.add('go');};
  [0,750,1350,1800].forEach((d,i)=>at(d+450,()=>pulse(i,.35+i*.1)));
  for(let i=0;i<8;i++)at(1000+Math.pow(i/8,.7)*1000,()=>floatDots(cx+(Math.random()-.5)*innerWidth*.6,cy+(Math.random()-.5)*innerHeight*.4,4,3,30));
  urCutinAt(at,person);
  at(2000,()=>urDropFx(cx,cy));
  for(let i=0;i<4;i++)at(2900+i*950+420,()=>pulse(i+4,.3));
  at(4000,()=>{card.classList.add('foil');present();});
  at(5100,()=>{
    sfx('urShimmer');card.classList.add('dissolve');
    const r=card.getBoundingClientRect(),start=performance.now(),dur=1300;
    const shed=()=>{const k=(performance.now()-start)/dur;if(k>1||screen!=='result')return;
      const y=r.top+r.height*k;for(let i=0;i<7;i++)emit(r.left+r.width*Math.random(),y,1,{colors:FX.holo,angle:-Math.PI/2,spread:1.4,speed:[40,160],life:[.7,1.4],size:[1.2,3],gravity:-60,drag:1.6});
      revealTimers.push(setTimeout(shed,30));};
    shed();
  });
  at(6400,()=>{
    sfx('urLand');card.classList.remove('foil','dissolve');
    const [x,y,r]=cardCenter();ripples(x,y,colors,6,big*1.1,2.4,.24);floatDots(x,y,4,80,r.width*1.4);shardBurst(x,y,24);petalRain(44);at(800,()=>petalRain(24));
    for(let k=0;k<3;k++)at(k*240,()=>emit(innerWidth/2,-12,30,{colors:FX.holo,spread:TAU,speed:[30,150],life:[2.6,3.8],size:[2,4.2],gravity:150,drag:1.1,jitter:innerWidth*.55}));
  });
  at(7200,()=>{const end=performance.now()+2600;const drift=()=>{if(performance.now()>end||screen!=='result')return;floatDots(Math.random()*innerWidth,innerHeight*(.3+Math.random()*.6),4,2,40);revealTimers.push(setTimeout(drift,140));};drift();});
  at(UR_EFFECT_END,()=>{dimTo(0);rays.classList.remove('go');});
}
// A tap anywhere during a reveal jumps to the card fully shown; the sound fades out with no tail.
function skipReveal(){
  const live=ceremonyLive;
  if(!live||screen!=='result')return false;
  endCeremony();
  fadeOut(.18);
  cardStage.classList.remove('stack-pending');cardStage.classList.add('lit');
  card.classList.remove('hold','foil','dissolve');card.classList.add('reveal-'+live.tier,'skipped');
  if(!revealQueue.length)checkTrophies();
  return true;
}
// One tap skips; the press that skips must not also press the button under it.
let skipClickUntil=0;
document.addEventListener('pointerdown',e=>{
  if(!e.isPrimary||e.button>0||dialog.open)return;
  if(screen==='result'&&ceremonyLive&&skipReveal()||screen==='grid'&&tenTap(e))skipClickUntil=performance.now()+600;
},{capture:true});
document.addEventListener('click',e=>{if(performance.now()<skipClickUntil){skipClickUntil=0;e.preventDefault();e.stopImmediatePropagation();}},{capture:true});
document.addEventListener('keydown',e=>{
  if(e.repeat||![' ','Enter','Escape'].includes(e.key)||dialog.open)return;
  if(screen==='result'&&ceremonyLive&&skipReveal()||screen==='grid'&&tenTap(e)){e.preventDefault();e.stopImmediatePropagation();return;}
  // Escape on a card opened from the ten-pull grid goes back to the grid
  if(e.key==='Escape'&&screen==='result'&&resultSource==='grid'&&ten){e.preventDefault();sfx('nav');showTen();}
},{capture:true});
function setupTwinkles(){
  card.querySelectorAll('.twinkles i').forEach(star=>{
    const place=()=>{
      star.style.left=(6+Math.random()*88).toFixed(1)+'%';star.style.top=(4+Math.random()*92).toFixed(1)+'%';
      star.style.setProperty('--s',(9+Math.random()*13).toFixed(1)+'px');star.style.setProperty('--d',(1.5+Math.random()*1.9).toFixed(2)+'s');
    };
    place();star.style.setProperty('--delay',(-Math.random()*3).toFixed(2)+'s');
    star.addEventListener('animationiteration',place);
  });
}
/* ---------- interface ---------- */
const safe=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const badge=tier=>tier?`<span class="rarity ${RARITIES[tier].key}">${RARITIES[tier].key}</span>`:'';
function cardGrade({tier,score},key=''){
  const grade=RARITIES[tier].key;
  return `<button type="button" class="rarity card-grade ${grade}" data-score-rank="${key}" aria-label="${grade} ${score}，查看卡片排名">${grade}<strong>${score}</strong></button>`;
}
const serial=p=>`<span class="serial">NO. ${String(p.id).padStart(6,'0')}${p.xr?' · XR':''}</span>`; // the Bangumi character id
const GENDER_NAMES={F:'女',M:'男'};
// a card's picture (or placeholder) inside a .portrait or .thumb box
const cardArt=(p,size,lazy=false)=>AnimeFace.markup(p.anime,{size,lazy});
const mountArt=root=>AnimeFace.mount(root,id=>{
  // XR cards live outside the pool; their placeholder draws from the XR shape (js/xr-cards.js)
  if(window.XR_CARDS&&XR_CARDS.isXR(id)){const c=XR_CARDS.byId(id);return c?{id:c.id,work:c.work,name:c.name}:null;}
  return ANIME.card(id);
});
const views={home:byId('homeView'),result:byId('resultView'),binder:byId('binderView'),market:byId('marketView'),trophy:byId('trophyView'),grid:byId('gridView')};
const stage=byId('stage'),pouch=byId('pouch'),card=byId('personCard'),cardStage=byId('cardStage'),dialog=byId('dialog'),packWrap=byId('packWrap');
let screen='home',viewed=null,resultSource='home',binderReturn=null,opening=false,binderFilter=false,binderTier=null,binderMedia=null,binderEra=null,binderPage=0,returnFocus=null;
const BINDER_PAGE=20;
// 按组合: binderMode 'works' shows the work list (binderWork null) or one work's cards
let binderSort='new'; // 全部 and 已收藏: 'new' = latest first, 'hot' = most popular first (with the popularity rank shown)
let binderMode='cards',binderWork=null,worksQuery='',worksPage=0,workPage=0,worksScroll=0;
const WORKS_PAGE=30;
const tierFilter=byId('tierFilter'),tierOfKey=new Map();
tierFilter.innerHTML=RARITIES.map((rarity,tier)=>`<button type="button" class="rarity ${rarity.key}" data-tier="${tier}" aria-pressed="false">${rarity.key}</button>`).join('')+'<button type="button" class="rarity XR" data-tier="5" aria-pressed="false">XR</button>';
// the binder sorts by media and by the decade of the work (the original sorted by region and era)
const BINDER_ERAS=Object.entries(AnimePool.ERA_PACKS).map(([key,[from,to]])=>({key,from,to,label:from===null?'90年前':String(from).slice(2)+'年代'}));
const binderEraOf=year=>year==null?-1:BINDER_ERAS.findIndex(({from,to})=>(from===null||year>=from)&&(to===null||year<to));
const binderGroups=byId('binderGroups');
binderGroups.innerHTML=`<div class="group-filter" data-group="media">${ANIME.mediaUsed.map(([m,name])=>`<button type="button" data-media="${m}" aria-pressed="false">${name}</button>`).join('')}</div><div class="group-filter" data-group="era">${BINDER_ERAS.map((era,i)=>`<button type="button" data-era="${i}" aria-pressed="false">${era.label}</button>`).join('')}</div>`;
binderGroups.addEventListener('click',event=>{
  const button=event.target.closest('button');if(!button)return;
  sfx('tick');binderPage=0;
  if(button.dataset.media!==undefined){const m=Number(button.dataset.media);binderMedia=binderMedia===m?null:m;}
  else{const e=Number(button.dataset.era);binderEra=binderEra===e?null:e;}
  renderBinder();
});
function keyTier(key){
  if(!tierOfKey.has(key))tierOfKey.set(key,loadPerson(key).tier);
  return tierOfKey.get(key);
}
const savedPending=()=>save.pending?loadPerson(save.pending.cards[0]):null;
let pending=savedPending(),revealQueue=[],revealGains=[],revealTotal=1; // revealGains: the 星辰 each card still to show gave
let progress=0,tearFrame=0;
const dragThreshold=6;
let grip=null,clickBlocked=false;

const mainViewport=document.querySelector('#frame>main'),sharedDock=byId('sharedDock');
const tabIds={home:'homeButton',binder:'binderButton',trophy:'trophyButton',market:'marketButton'};
const tabScroll={home:0,binder:0,trophy:0,market:0};let gridScroll=0;
function updateSharedDock(target){
  const isTab=Object.prototype.hasOwnProperty.call(tabIds,target);
  document.documentElement.classList.toggle('tab-layout',isTab);
  // the ten-pull grid (up to 50 cards) scrolls inside the frame like the tabs: phones would not always scroll the page
  document.documentElement.classList.toggle('grid-layout',target==='grid');
  sharedDock.hidden=!isTab;
  for(const [key,id] of Object.entries(tabIds)){
    const button=byId(id),active=key===target;
    button.classList.toggle('selected',active);
    if(active)button.setAttribute('aria-current','page');else button.removeAttribute('aria-current');
  }
}
function show(target){
  const previous=screen;
  if(target!==previous&&Object.prototype.hasOwnProperty.call(tabIds,previous))tabScroll[previous]=mainViewport.scrollTop;
  if(previous==='grid'&&target==='result')gridScroll=mainViewport.scrollTop; // a card opened from the grid comes back to the same place
  if(target!==screen){clearTransientFx();if(screen==='home'){clearTrophyText();swap3d.finish?.();clearMouthFx();if(typeof cancelChestFlights==='function')cancelChestFlights();}if(screen==='result')endCeremony();}
  if(screen==='home'&&target!=='home'){
    views.home.classList.add('home-entered');
    for(const slot of tray.children)slot.classList.remove('tray-new','landed');
    clearTimeout(labelWarmTimer);
  }
  if(target==='home'&&screen!=='home'){pack3d.spin=1;pack3d.flyStart=0;}
  screen=target;document.body.dataset.screen=target;
  for(const key of Object.keys(views))views[key].hidden=key!==target;
  updateSharedDock(target);
  if(target!==previous){window.scrollTo(0,0);mainViewport.scrollTop=target==='grid'?(previous==='result'?gridScroll:0):tabScroll[target]??0;}
  if(target==='home')wakePack();
  kickMini();
}
function updateSound(){
  const button=byId('soundButton');
  const label=save.sound?'关闭音效':'开启音效';
  button.innerHTML=icon(save.sound?'sound':'mute');
  button.setAttribute('aria-label',label);button.title=label;
}
let freshTimer=0;
function counters(){
  const count=`已开启 <strong>${number(save.draws)}</strong> 包<span class="home-stardust" aria-label="星辰余额">${STAR_ICON}<b data-stardust></b> 星辰</span>`;
  const suffix=storageIssue?' · 当前浏览器未能保存进度':'';
  byId('homeCount').innerHTML=count+suffix;
  renderStardust();
  {const fresh=!save.draws&&!save.keys.length,body=document.body.classList; // a new player's home fills in two seconds after the first pack opens
    if(fresh)body.add('fresh');else if(body.contains('fresh')&&!freshTimer)freshTimer=setTimeout(()=>body.remove('fresh'),2000);}
}
function updateFavoriteButton(button,active){
  const label=active?'取消收藏':'收藏这张卡';
  button.setAttribute('aria-pressed',String(active));
  button.setAttribute('aria-label',label);
  button.title=label;
}
function favoriteState(){
  const button=byId('favoriteButton');
  updateFavoriteButton(button,!!viewed&&save.favorites.includes(personKey(viewed)));
}
function toggleFavorite(key,button){
  const index=save.favorites.indexOf(key);
  const active=index===-1;
  if(active){
    save.favorites.push(key);sfx('fav');
    if(button){
      button.classList.remove('pop');void button.offsetWidth;button.classList.add('pop');
      const r=button.getBoundingClientRect();
      emit(r.x+r.width/2,r.y+r.height/2,12,{colors:['#ff8fb4','#ffd0e0','#ffffff'],spread:TAU,speed:[40,170],life:[.35,.75],size:[.8,1.8],gravity:120,drag:2.4});
    }
  }else{save.favorites.splice(index,1);sfx('unfav');}
  storeSave();counters();
  return active;
}
const exceededPercent=(rank,total=TOTAL)=>((total-rank)*100/total).toFixed(2);
const radarSlope=Math.sqrt(3)/2;
const RADAR_DIRECTIONS=[[0,-1],[radarSlope,-.5],[radarSlope,.5],[0,1],[-radarSlope,.5],[-radarSlope,-.5]];
const RADAR_LABELS=[[50,5.5],[87,31],[87,69],[50,94.5],[13,69],[13,31]];
const RADAR_ATTRIBUTE_ORDER=[0,1,2,3,5,4];
function radarMarkup(attributes){
  const axesAttributes=RADAR_ATTRIBUTE_ORDER.map(index=>attributes[index]);
  const peak=Math.max(...axesAttributes.map(item=>item.score));
  const full=peak>100?45:58;
  const reach=score=>score<=100?full*Math.max(0,score)/100:full+(58-full)*Math.min(1,(score-100)/80);
  const point=(axis,score)=>{
    const [x,y]=RADAR_DIRECTIONS[axis],radius=reach(score);
    return [(120+x*radius).toFixed(2),(80+y*radius).toFixed(2)];
  };
  const ring=value=>RADAR_DIRECTIONS.map((_,i)=>point(i,value).join(',')).join(' ');
  const grids=[25,50,75,100].map(value=>`<polygon class="radar-grid${value===100?' radar-limit':''}" points="${ring(value)}"/>`).join('');
  const axes=RADAR_DIRECTIONS.map((_,i)=>{
    const [x,y]=point(i,Math.max(100,axesAttributes[i].score));
    return `<line class="radar-axis" x1="120" y1="80" x2="${x}" y2="${y}"/>`;
  }).join('');
  const vertices=axesAttributes.map(({score},i)=>point(i,score));
  const dots=vertices.map(([x,y],i)=>`<circle class="radar-dot ${RARITIES[axesAttributes[i].tier].key}" cx="${x}" cy="${y}" r="${axesAttributes[i].tier?3.4:2.4}"/>`).join('');
  const buttons=axesAttributes.map(({name,score,tier},i)=>{
    const [x,y]=RADAR_LABELS[i];
    const rarity=RARITIES[tier].key,level=tier?`，${rarity}级`:'';
    return `<button type="button" class="radar-label ${rarity}" data-attribute="${RADAR_ATTRIBUTE_ORDER[i]}" style="--label-x:${x}%;--label-y:${y}%" aria-label="${name}，${score} 分${level}，查看排名"><span>${name}</span><span class="radar-readout"><b>${score}</b>${badge(tier)}</span></button>`;
  }).join('');
  return `<div class="attributes"><div class="radar" role="group" aria-label="六项属性雷达图"><svg viewBox="0 0 240 160" aria-hidden="true">${grids}${axes}<polygon class="radar-shape" points="${vertices.map(vertex=>vertex.join(',')).join(' ')}"/>${dots}</svg>${buttons}</div></div>`;
}
function fitCardText(){fitCardBody();markCutName();}
function fitCardBody(){
  const content=card.querySelector('.record-content');
  if(!content?.clientHeight)return;
  const last=content.lastElementChild;
  const pad=parseFloat(getComputedStyle(content).paddingBottom)||0;
  // the room is measured each time: it grows when the picture gives way
  const fits=()=>last.offsetTop+last.offsetHeight<=content.clientHeight-pad+2;
  const setScale=step=>card.style.setProperty('--card-font-scale',Math.max(.66,step/25));
  card.style.removeProperty('--card-font-scale');
  card.style.removeProperty('--portrait-h');
  // Measure the content's natural height without the radar row taking up unused space.
  card.classList.add('measuring-text');
  // the taller anime picture gives way first, down to the original pixel scene's height, then the text shrinks
  for(const height of [0,60,54,49]){
    if(height)card.style.setProperty('--portrait-h',height+'cqi');
    if(fits()){
      card.classList.remove('measuring-text');
      return;
    }
  }
  // on a very small card the picture may go below the original's height too, so nothing is cut off at the smallest text
  // a UR picture keeps its 3:4 shape: it gets narrower instead of shorter
  const ur=card.classList.contains('UR');
  card.style.removeProperty('--ur-art-w');
  for(const [height,width] of [[49,92],[43,78],[37,66],[31,56]]){ // the last step: a 3-line UR name on a 320x568 phone
    card.style.setProperty('--portrait-h',height+'cqi');
    if(ur)card.style.setProperty('--ur-art-w',width+'cqi');
    let low=16,high=25;
    while(high-low>1){
      const step=Math.floor((low+high)/2);
      setScale(step);
      if(fits())low=step;
      else high=step;
    }
    setScale(low);
    if(fits())break;
  }
  card.classList.remove('measuring-text');
}
let revealTimers=[];
const tagMarkup=tag=>{const rarity=RARITIES[tag.tier].key;return `<button class="ability-tag ${rarity}" data-ability="${tag.i}"><b>${rarity}</b><span>${safe(tag.name)}</span></button>`;};
const TAGS_PER_ROW=3;
function allTags(){
  if(!viewed)return;
  openDialog('天赋',`<div class="tag-row all-tags">${viewed.tags.map(tagMarkup).join('')}</div>`);
}
const UR_MOTES=Array.from({length:16},(_,i)=>{const r=randomFor(77+i,0x51);return `<i class="${r()<.35?'star':''}" style="--x:${(4+r()*92).toFixed(1)}%;--d:${(5+r()*5).toFixed(2)}s;--t:${(-r()*10).toFixed(2)}s;--s:${(.6+r()*.9).toFixed(2)};--h:${Math.floor(r()*360)}deg;--w:${((r()-.5)*24).toFixed(1)}px"></i>`;}).join('');
const nameOf=p=>p.name;
// Long names get a smaller size (up to three lines); a name still cut off opens in full on tap. A word joiner keeps "·" on the line before.
const nameClass=name=>{const n=[...name].length;return n>14?' class="name-xl"':n>8?' class="name-l"':'';};
function markCutName(){
  const h=byId('personName');if(!h)return;
  h.classList.remove('cut');
  // compare the clamped height with the height the whole name would take
  const clamped=h.getBoundingClientRect().height;
  h.style.webkitLineClamp='unset';h.style.display='block';
  const full=h.getBoundingClientRect().height;
  h.style.webkitLineClamp='';h.style.display='';
  const cut=full>clamped+4;
  h.classList.toggle('cut',cut);
  if(cut)h.setAttribute('role','button');else h.removeAttribute('role');
}
// `gain` is the 星辰 a just-drawn card gave because the player already had it (0 for a new card)
function renderPerson(p,source,animate=false,gain=0){
  viewed=p;resultSource=source;
  const XR=p.xr&&window.XR_CARDS&&XR_CARDS.isXR(p.id); // the three XR crossover cards
  {const owner=save.pastLives?.[personKey(p)],line=byId('pastLine');line.hidden=!owner;line.textContent=owner?owner+'的前世是：':'';}
  endCeremony();
  const reveal=animate&&!motion.matches;
  const shown=p.tier===4?1:TAGS_PER_ROW; // the UR card is narrower and its picture taller: one talent row, the rest behind 查看更多
  const tags=p.tags.slice(0,shown).map(tagMarkup).join('')+(p.tags.length>shown?`<button class="ability-more" data-more-tags>查看更多<b>${p.tags.length}</b></button>`:'');
  const a=p.anime,grade=XR?'XR':RARITIES[p.tier].key;
  // 原名 · 组合 on the first line, 年份 · 媒介 · 性别 on the second
  const cut=(text,max)=>{const chars=[...text];return chars.length>max?chars.slice(0,max-1).join('')+'…':text;};
  const first=[a.ja&&a.ja!==a.name?cut(a.ja,20):'',cut(a.work,20)].filter(Boolean).map(safe).join(' · ');
  const second=[a.year?a.year+'年':'',a.mediaName,GENDER_NAMES[a.gender]??''].filter(Boolean).map(safe).join(' · ');
  // SR and better show their wish; N and R show the Bangumi summary, filled in once its shard has loaded
  const wish=p.wish?`<p class="wish"><b>愿望</b>「${safe(p.wish)}」</p>`:`<p class="wish summary" data-summary="${p.id}" hidden><b>简介</b><span></span></p>`;
  cardStage.className='card-stage '+grade+(reveal?'':' lit');
  card.className=`card rarity-frame ${grade}${XR?' XR':''}${reveal?' hold':''}`;
  renderCardStack(source==='home'&&revealTotal>1?revealTotal:0,reveal);
  card.innerHTML=`<div class="card-body">${[1,2,3].map(z=>`<i class="edge" style="--z:-${z}px"></i>`).join('')}${reveal&&p.tier?'<div class="card-back" aria-hidden="true"></div>':''}<span class="fc-shadow" aria-hidden="true"></span><div class="card-inner">${reveal&&(p.tier===4||XR)?'<div class="foil-skin" aria-hidden="true"><i></i></div>':''}${p.tier===3?`<div class="twinkles" aria-hidden="true">${'<i></i>'.repeat(11)}</div>`:''}${p.tier===4||XR?`<div class="ur-motes" aria-hidden="true">${UR_MOTES}</div>`:''}${XR?'<div class="xr-aura" aria-hidden="true"></div>':''}<div class="portrait portrait-full">${cardArt(p,p.tier===4||XR?[480,640]:[560,760])}<div class="portrait-meta">${serial(p)}</div><span class="rarity portrait-grade ${grade}">${grade}</span>${gain?`<span class="dupe-tag">重复 · +${gain} 星辰</span>`:''}${XR?'<span class="xr-badge" aria-hidden="true">XR</span>':''}<div class="portrait-scrim"><b${nameClass(nameOf(p))}>${safe(nameOf(p))}</b><span>${first}${a.year?` · ${a.year}年`:''}</span></div></div><span class="fc-glare" aria-hidden="true"></span></div>
    <div class="card-record"${reveal&&p.tier?' hidden':''}><div class="record"><div class="record-content"><div class="name-row"><span class="rarity name-grade ${grade}">${grade}</span><h2 id="personName" tabindex="-1"${nameClass(nameOf(p))} title="${safe(nameOf(p))}">${safe(nameOf(p)).replaceAll('·','⁠·')}</h2><span class="card-score" aria-label="${p.score} 分">${p.score}</span></div><p class="origin">${first}${second?'<br>'+second:''}</p>
    <dl class="life"><div><dt>人气排名</dt><dd>第<strong>${number(a.rank)}</strong>名</dd></div><div><dt>团内排名</dt><dd><strong>${number(a.workRank)}</strong> / ${number(a.workSize)}</dd></div><div><dt>出道年份</dt><dd>${a.year?`<strong>${a.year}</strong>年`:'未详'}</dd></div></dl>
    ${wish}
    ${radarMarkup(p.attributes)}
    <div class="tags-heading"><strong>天赋</strong></div>${tags?`<div class="tag-row${shown===2?' two':''}">${tags}</div>`:`<p class="no-rare">无</p>`}</div></div><span class="fc-glare" aria-hidden="true"></span></div></div>`;
  // the interactive flip (js/flip-card.js) waits until the reveal ceremony has landed the card
  if(reveal&&p.tier)card.dataset.fcHold='1';else delete card.dataset.fcHold;
  // a new card always starts face-up, whatever face the previous one was left on
  card.__fc?.reset();
  if(reveal&&p.tier)prepareCardBackArt(p.tier);
  mountArt(card);
  fillSummary(card,p);
  byId('resultBackLabel').textContent=source==='binder'?'返回图鉴':source==='gift'?'返回':source==='grid'?(ten?.summary?'返回结果':'返回十连'):source==='shop'?'返回商店':'返回开包';
  updateAgain(source);
  ctaRow.hidden=source==='binder'||source==='gift'||source==='grid'||source==='shop';
  byId('shareRow').hidden=source!=='binder';
  favoriteState();counters();show('result');
  fitCardText();
  byId('personName').focus({preventScroll:true});
  setupTwinkles();
  ctaRow.classList.toggle('waiting',reveal);
  if(reveal)ceremony(p);
  else if(source==='home'&&!revealQueue.length)checkTrophies();
}
// N and R cards: the summary box fills in when its shard arrives (a Japanese summary is marked as such)
function fillSummary(root,p){
  const box=root.querySelector('[data-summary]');if(!box)return;
  AnimeFace.summary(p.id).then(text=>{
    if(!box.isConnected||!text)return;
    box.querySelector('b').textContent=AnimeFace.isJapanese(text)?'日文简介':'简介';
    box.querySelector('span').textContent=text;
    box.hidden=false;
    if(root===card)fitCardText();
  }).catch(()=>{});
}
if(typeof ResizeObserver==='function')new ResizeObserver(fitCardText).observe(card);
else addEventListener('resize',fitCardText);
document.fonts?.addEventListener('loadingdone',fitCardText);
function tiltCard(event){
  const bounds=card.getBoundingClientRect();
  const x=clamp((event.clientX-bounds.x)/bounds.width,0,1),y=clamp((event.clientY-bounds.y)/bounds.height,0,1);
  clearTimeout(restTimer);card.classList.remove('rest');card.classList.add('tilting');
  card.style.setProperty('--ry',((x-.5)*13).toFixed(2)+'deg');
  card.style.setProperty('--rx',((.5-y)*8).toFixed(2)+'deg');
  card.style.setProperty('--mx',(120-x*150).toFixed(1)+'%');
}
let restTimer=0;
function resetTilt(){
  if(!card.classList.contains('tilting'))return;
  card.classList.remove('tilting');card.classList.add('rest');
  for(const name of ['--rx','--ry','--mx'])card.style.removeProperty(name);
  clearTimeout(restTimer);restTimer=setTimeout(()=>card.classList.remove('rest'),460);
}
card.addEventListener('pointermove',event=>{if(!mobileRender&&!motion.matches&&screen==='result'&&!event.buttons&&!cardStage.classList.contains('advancing')&&!card.dataset.fc)tiltCard(event);});
for(const type of ['pointerleave','pointerup','pointercancel'])card.addEventListener(type,resetTilt);
// Interactive flip card (js/flip-card.js): the front is the full-bleed picture, the back the record.
// Attached once; renderPerson re-creates the faces, so the engine looks them up as it runs.
FlipCard.attach(card,{axis:'y',tiltMax:10,hoverScale:1.02,
  canFlip:()=>!card.dataset.fcHold&&screen==='result'&&!cardStage.classList.contains('advancing')&&!!card.querySelector('.card-record:not([hidden])')});

const PACK_GLOW=[[.72,.78,.9],[.25,.5,1],[.6,.35,1],[1,.62,.15],[1,.55,.8]];
function setTear(value){
  progress=clamp(value,0,1);
  const p=progress;
  packWrap.classList.toggle('torn',p>0);
  packWrap.style.setProperty('--tear',(p*100).toFixed(3)+'%');
  const tier=glowTier();
  const glow=Math.min(tier>=2?1:.72,p*3.2);
  packWrap.dataset.tier=String(tier);
  packWrap.style.setProperty('--shine',glow.toFixed(3));
  pack3d.glow=PACK_GLOW[tier];
  wakePack();
}
function tearPoint(){
  const rect=pouch.getBoundingClientRect();
  return [rect.x+rect.width*progress,rect.y+rect.height*.125];
}
// The tier comes from the odds at the player's level now, raised to the pity floor when a pity is due
// (anime-economy.js); a pack drawn ahead (parked) keeps its cards when the level moves on. The card is any card of
// that tier in the pack, owned or not. `pity` is the counter set the draw moves on (a copy while a pack is pre-drawn).
// `slot` is the card's place in its pack: a ten-card pack forces an SSR or better on its last card if it has none yet.
// A famous pack's own tier shape: UR at `urChance`, the rest spread over the regular tiers by how many cards each has
// (drawFamous picks any regular card uniformly). A pity floor cuts the tiers below it and keeps this shape above it.
function famousWeights(key,odds){
  const n=ANIME.tierCounts(key),regular=odds.regularTiers.reduce((s,t)=>s+n[t],0);
  return n.map((count,t)=>t===4?(count?odds.urChance:0):regular&&odds.regularTiers.includes(t)?(1-odds.urChance)*count/regular:0);
}
function drawFromPack(key,pity=E.readPity(save.gacha,save.gacha.urSeen),slot={index:0,size:1,best:0}){
  const kind=packKind(key);
  // a pity fires only in a pack that has its tier (it waits otherwise); the ten-pull rule's SSR becomes the pack's best
  // tier when it has no SSR (anime-economy.js pityFloor, packFloor)
  const there=ANIME.tiersIn(key),floor=E.packFloor(E.pityFloor(pity,slot.size===E.TEN?slot:null,there),there),odds=E.levelOdds(save.level.lv);
  let id;
  if(kind.famous&&!floor)id=ANIME.drawFamous(key,kind.famous);
  else if(kind.famous)id=ANIME.draw(key,E.rollTier(famousWeights(key,kind.famous),floor,Math.random,odds));
  else{
    // a new player's very first card is always an N
    const first=!kind.filter&&!save.draws&&!save.keys.length&&slot.index===0&&!floor;
    // A forced tier set (a pity or the ten-pull rule) splits by the level odds over the forced tiers this pack has: a
    // work pack with SR but no SSR/UR gives one of its own SRs, never a card of another work.
    const weights=E.packWeights(kind.weights,ANIME.tiersIn(key),floor,odds);
    id=ANIME.draw(key,first?0:E.rollTier(weights,floor,Math.random,odds));
  }
  const person=loadPerson(id);
  E.advancePity(pity,person.tier);
  return person;
}
// Every card of a pack is decided before tearing, so the tear can glow with the pack's best card. The pity counters
// move on a copy here; finishPack moves the saved ones over the same cards.
function drawPack(key){
  const total=packCards(key),pity={...save.gacha},people=[];
  for(let index=0;index<total;index++){
    const best=Math.max(0,...people.map(p=>p.tier));
    people.push(drawFromPack(key,pity,{index,size:total,best}));
  }
  return people;
}
// XR: every pack created rolls its own shot at an XR card (js/xr-cards.js, 1%). It takes the pack's FIRST slot — a
// ten-pull keeps its other nine cards, the XR simply reveals first among them. EVERY path that opens a pack rolls:
// hand-tearing in createPending, and here for 十连's packs after the first and 全开's every pack, so the odds panel's
// "任意卡包开启时都有 1% 概率" holds however the pack is opened (until kpop31 the batch paths skipped the roll, so an
// XR could only ever come out of a pack torn by hand).
function drawPackWithXr(key){
  const people=drawPack(key);
  const xrHit=window.XR_CARDS?XR_CARDS.roll():null;
  if(xrHit!==null){
    const xr=XR_CARDS.person(xrHit);
    if(xr)people[0]=xr;
  }
  return people;
}
// Bookkeeping for one drawn card (anime-economy.js collect): the pity counters move; a new card joins the collection,
// one already owned turns into 星辰. Returns the 星辰 it gave (0 for a new card).
function collectCard(who){
  const gain=E.collect(save,personKey(who),who.tier);
  if(gain)save.trophy.n.stardust=(save.trophy.n.stardust??0)+gain;
  return gain;
}
const pendingTier=()=>Math.max(pending?.tier??0,...(save.pending?.rest??[]).map(card=>card.tier??0));
// Every light shown while a pack opens follows its best card (a 基础包十连: the best of its ten).
let tenGlow=null;
const glowTier=()=>tenGlow??pendingTier();
// Name packs. Past-life: the same name always leads to the same person, for every player. Namesake: a random person who carries the name.
const NAME_PACKS={past:['前世回忆包','测一测你的前世是谁'],namesake:['同名之缘包','找到名字里和你有相同汉字的角色']};
const namePackKind=()=>(k=>NAME_PACKS[k]?k:null)(save.currentPack.split(':')[0]);
const isPastPack=()=>namePackKind()==='past';
let pastName=save.pending?.name??'';
function pastLife(name){
  let a=0x811c9dc5,b=0x9e3779b1;
  for(const ch of name.normalize('NFKC')){const c=ch.codePointAt(0);a=Math.imul(a^c,0x01000193)>>>0;b=Math.imul(b+c^b>>>15,0x85ebca6b)>>>0;}
  a=Math.imul(a^a>>>16,0xc2b2ae35)>>>0;b=Math.imul(b^b>>>13,0x27d4eb2f)>>>0;
  // the name fixes the tier (unless a pity is due) and the character of each tier: the same name meets the same characters
  const r=randomFor(a,b),tier=E.rollTier(NAME_PACK_WEIGHTS,E.pityFloor(save.gacha),r);
  return loadPerson(ANIME.drawPast(name,tier));
}
// A character whose name shares a Chinese character with the typed name, at the pack's odds; tiers the name's
// characters lack are dropped, like a work pack's, and a forced tier they lack becomes their highest one.
function namesake(name){
  const there=ANIME.namesakeTiers(name),own=NAME_PACK_WEIGHTS.map((w,t)=>there[t]?w:0);
  const floor=E.pityFloor(save.gacha,null,there);
  return loadPerson(ANIME.drawNamesake(name,E.rollTier(!floor&&own.some(w=>w>0)?own:NAME_PACK_WEIGHTS,floor)));
}
// Asks for the name before the pack can be torn. Returns true while the pack is still waiting for it.
function needsPastName(){
  const kind=namePackKind();
  if(!kind||pending&&save.pending?.name)return false;
  if(pastName&&!pending)return false;
  openDialog(NAME_PACKS[kind][0],`<p class="gift-lead">${NAME_PACKS[kind][1]}</p><input class="gift-input" id="pastInput" maxlength="20" autocomplete="off" placeholder="你的名字"><div class="share-actions"><button type="button" class="claim" data-past>确定</button></div><p class="gift-message" id="pastMessage"></p>`);
  return true;
}
dialog.addEventListener('click',event=>{
  if(!event.target.closest('[data-past]'))return;
  const name=byId('pastInput').value.trim();if(!name)return;
  if(namePackKind()==='namesake'&&!ANIME.hasHan(name)){byId('pastMessage').textContent='请输入带汉字的名字';return;}
  pastName=name;pending=null;save.pending=null;dialog.close();
});
const pitySnapshot=p=>({sr:p.sr,ssr:p.ssr,ur:p.ur,urSeen:p.urSeen});
function parkPending(){ // set the pre-drawn pack aside, untouched, until the player comes back to it
  if(!pending||!save.pending)return;
  (save.parked??={})[save.pending.pack??'base:1']=save.pending;pending=null;save.pending=null;
}
function createPending(){
  if(pending&&(save.pending?.pack??'base:1')!==save.currentPack)parkPending();
  if(pending)return;
  const parked=save.parked?.[save.currentPack];
  if(parked){
    delete save.parked[save.currentPack];
    if(parked.name)pastName=parked.name;
    // A parked pack keeps its cards unless a pity is involved (anime-economy.js keepParked): it holds a card a pity
    // forced, or a pity would now fall due inside it. Only then is it drawn again, so one pity never pays out in every
    // parked pack and a due pity is never missed, while peeking at packs and opening the better one rerolls nothing.
    const tiers=[ANIME.card(parked.cards[0])?.tier??0,...(parked.rest??[]).map(card=>card.tier)];
    if(E.keepParked(parked.pity,save.gacha,tiers)){save.pending=parked;pending=savedPending();storeSave();counters();return;}
  }
  const pity=pitySnapshot(save.gacha);
  if(isPastPack()){
    pending=pastLife(pastName);
    save.pending={cards:[personKey(pending)],pack:save.currentPack,name:pastName,rest:[],pity};
    storeSave();counters();return;
  }
  if(namePackKind()==='namesake'){
    pending=namesake(pastName);
    save.pending={cards:[personKey(pending)],pack:save.currentPack,name:pastName,rest:[],pity};
    storeSave();counters();return;
  }
  const people=drawPackWithXr(save.currentPack);
  pending=people[0];
  save.pending={cards:[personKey(pending)],pack:save.currentPack,rest:people.slice(1).map(who=>({key:personKey(who),tier:who.tier})),pity};
  storeSave();
  counters();
}
function cancelTearFrame(){
  if(tearFrame)cancelAnimationFrame(tearFrame);
  tearFrame=0;
}
function springBack(){
  cancelTearFrame();
  if(progress===0||motion.matches){setTear(0);return;}
  const start=performance.now();
  const distance=progress;
  const frequency=16;
  function tick(now){
    const time=Math.max(0,(now-start)/1000);
    const left=distance*(1+frequency*time)*Math.exp(-frequency*time);
    if(left<.0015||time>.56){
      tearFrame=0;
      setTear(0);
      return;
    }
    setTear(left);
    tearFrame=requestAnimationFrame(tick);
  }
  tearFrame=requestAnimationFrame(tick);
}
function dismissGuide(){
  if(save.guideSeen)return;
  save.guideSeen=true;
  packWrap.classList.add('has-interacted');
  storeSave();
}
function beginGrip(event){
  if(opening||swapping||dialog.open||screen!=='home'||grip||event.button!==0||!event.isPrimary)return;
  if(!hasPack())return; // nothing left to open
  if(chestBusy&&shownCount(save.currentPack)<1)cancelChestFlights();
  if(needsPastName()){clickBlocked=true;return;}
  cancelTearFrame();
  clickBlocked=false;
  dismissGuide();
  const control=event.currentTarget;
  const width=control.getBoundingClientRect().width;
  grip={id:event.pointerId,x:event.clientX,y:event.clientY,start:progress,control,active:false,
    travel:clamp(width*.72,92,170)};
  control.setPointerCapture(event.pointerId);
  control.classList.add('dragging');
  packWrap.classList.add('gripped');
  wakePack();
  audio();
}
function clearGrip(){
  const {control,id}=grip;
  grip=null;
  tearStop();
  control.classList.remove('dragging');
  packWrap.classList.remove('gripped');
  if(control.hasPointerCapture(id))control.releasePointerCapture(id);
}
function gripProgress(clientX){
  const distance=grip.start*grip.travel+clientX-grip.x;
  return distance>=grip.travel-3?1:clamp(distance/grip.travel,0,1);
}
function moveGrip(event){
  if(grip?.id!==event.pointerId||opening)return;
  const dx=event.clientX-grip.x,dy=event.clientY-grip.y;
  if(Math.hypot(dx,dy)>=dragThreshold)clickBlocked=true;
  if(!grip.active){
    if(Math.abs(dx)<dragThreshold||Math.abs(dx)<Math.abs(dy)*.58)return;
    if(dx<0&&grip.start===0)return;
    grip.active=true;
    createPending();
    tearStart();
  }
  const value=gripProgress(event.clientX);
  const delta=value-progress;
  tearDrive(Math.abs(delta),value);
  if(delta>.004){
    const [x,y]=tearPoint();
    emit(x,y,delta>.03?3:1,{colors:TIER_COLORS[glowTier()],angle:-Math.PI/2.4,spread:1.9,speed:[40,220],life:[.3,.7],size:[.7,1.9],gravity:380,drag:2.2});
  }
  if(value>=1){
    cancelTearFrame();
    setTear(1);
    clearGrip();
    finishPack();
    return;
  }
  cancelTearFrame();
  tearFrame=requestAnimationFrame(()=>{
    tearFrame=0;
    setTear(value);
  });
}
function endGrip(event){
  if(grip?.id!==event.pointerId)return;
  const released=event.type==='pointerup';
  const tap=released&&!grip.active&&Math.hypot(event.clientX-grip.x,event.clientY-grip.y)<10;
  if(!tap)clickBlocked=true;
  if(released&&grip.active)setTear(gripProgress(event.clientX));
  clearGrip();
  if(progress>=1){cancelTearFrame();finishPack();}
  else if(tap){clickBlocked=false;autoTear(event);}
  else springBack();
}
function autoTear(event){
  if(opening||swapping||grip||dialog.open||screen!=='home'||(event.detail>0&&clickBlocked))return;
  if(!hasPack())return;
  if(needsPastName())return;
  dismissGuide();
  cancelTearFrame();
  createPending();
  animateTear();
}
function animateTear(done=finishPack){
  sfx('tear');
  opening=true;
  pouch.setAttribute('aria-busy','true');
  const from=progress;
  const started=performance.now();
  const duration=(motion.matches?240:760)*(1-from);
  let sparkAt=0;
  function animate(now){
    try{
    const linear=duration>0?clamp((now-started)/duration,0,1):1;
    const step=linear<.5?2*linear*linear:1-Math.pow(-2*linear+2,2)/2;
    setTear(from+(1-from)*step);
    if(now-sparkAt>28){
      sparkAt=now;
      const [x,y]=tearPoint();
      emit(x,y,2,{colors:TIER_COLORS[glowTier()],angle:-Math.PI/2.4,spread:1.9,speed:[50,240],life:[.3,.7],size:[.7,1.9],gravity:380,drag:2.2});
    }
    if(linear<1){
      tearFrame=requestAnimationFrame(animate);
      return;
    }
    tearFrame=0;
    opening=false;
    done();
    }catch(e){console.warn('Pack animation interrupted',e);recoverPackInput();}
  }
  tearFrame=requestAnimationFrame(animate);
}
pouch.addEventListener('click',autoTear);
pouch.addEventListener('pointerdown',beginGrip);
pouch.addEventListener('pointermove',moveGrip);
pouch.addEventListener('pointerup',endGrip);
pouch.addEventListener('pointercancel',endGrip);
pouch.addEventListener('lostpointercapture',endGrip);
function prepareNext(){
  if(opening)return;
  endCeremony();closeTen();
  revealQueue=[];revealGains=[];
  renderCardStack(0);
  show('home');
  syncCurrentPack();checkTrophies();if(trophyReady){dockToQueue();updateMarketDot();}setTimeout(playCharge,350);
  cancelTearFrame();
  setTear(0);
  if(!mobileRender)pouch.focus({preventScroll:true});
}
function recoverPackInput(){
  cancelTearFrame();opening=false;clickBlocked=false;tenGlow=null;
  if(grip){try{clearGrip();}catch{grip=null;}}
  stage.classList.remove('opening');pack3d.flyStart=0;pouch.removeAttribute('aria-busy');
  try{setTear(0);}catch(e){console.warn('Pack visual recovery interrupted',e);}
}
function finishPack(){
  if(opening||progress<1||!pending||!hasPack())return;
  opening=true;
  pouch.setAttribute('aria-busy','true');
  let person=pending;
  revealQueue=[];
  const packKey=save.pending?.pack??save.currentPack,total=packCards(packKey);
  const rest=save.pending?.rest;
  revealGains=[];
  const collect=who=>revealGains.push(collectCard(who));
  if(save.pending?.name&&packKey.split(':')[0]==='past'){(save.pastLives??={})[personKey(person)]=save.pending.name;pastName='';}
  if(save.pending?.name&&packKey.split(':')[0]==='namesake'){if(ANIME.sharesName(person.id,save.pending.name))(save.nameOverrides??={})[personKey(person)]=save.pending.name;pastName='';} // recorded for the trophy; the card keeps its name
  save.draws++;trophyDay();
  collect(person);
  if(rest)for(const card of rest){const who=loadPerson(card.key);collect(who);revealQueue.push(who);}
  else for(let n=1;n<total;n++){const who=drawFromPack(packKey,{...save.gacha},{index:n,size:total,best:Math.max(person.tier,...revealQueue.map(p=>p.tier))});collect(who);revealQueue.push(who);}
  revealTotal=1+revealQueue.length;
  if(save.packs[packKey]){save.packs[packKey]--;if(!save.packs[packKey]){delete save.packs[packKey];save.currentPack=ownedPacks()[0]??'base:1';}}
  save.pending=null;
  // a pack bought with 星辰 gives no exp (anime-economy.js packGivesExp); it still counts for the trophies
  {const people=[person,...revealQueue];trophyOnPack(packKey,people);if(E.packGivesExp(packKey))addCharge(people.map(p=>p.tier));}
  storeSave();counters();
  const rect=pouch.getBoundingClientRect();
  stage.classList.add('opening');
  pack3d.flyStart=performance.now();wakePack();
  const best=Math.max(person.tier,...revealQueue.map(who=>who.tier));
  window.setTimeout(()=>{
    stage.classList.remove('opening');
    pack3d.flyStart=0;
    pending=null;
    opening=false;
    pouch.removeAttribute('aria-busy');
    try{setTear(0);}catch(e){console.warn('Pack reset interrupted',e);}
    try{
      if(total===10&&save.tenMode!=='single'){const cards=[person,...revealQueue.splice(0)],gains=revealGains.splice(0);openTen(packKey,cards,gains);}
      else renderPerson(person,'home',true,revealGains.shift()??0);
    }catch(e){console.warn('Card presentation interrupted',e);recoverPackInput();}
  },motion.matches?45:470);
  try{burstFx(rect,best);sfx('burst',best);}catch(e){console.warn('Pack burst interrupted',e);}
}
function updateBinderCount(){
  byId('binderCount').textContent=`已收录 ${number(save.keys.length)} 张卡 · ${number(save.favorites.length)} 张已收藏`;
}
// The pager under the binder: clamps the page, draws the buttons and returns the page.
function renderPager(page,count,size){
  const pages=Math.max(1,Math.ceil(count/size));page=Math.max(0,Math.min(page,pages-1));
  const pager=byId('binderPager');pager.hidden=pages<=1;
  pager.innerHTML=`<button type="button" data-page="-1" aria-label="上一页" ${page?'':'disabled'}><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3 5 8l5 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></button><span><b>${page+1}</b> / ${pages}</span><button type="button" data-page="1" aria-label="下一页" ${page<pages-1?'':'disabled'}><svg viewBox="0 0 16 16" aria-hidden="true"><path d="m6 3 5 5-5 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></button>`;
  return page;
}
// One owned card in the binder grid.
function binderTile(p,i,favored){
  const key=personKey(p),active=favored.has(key);
  const label=active?'取消收藏':'收藏这张卡';
  const XR=p.xr&&XR_CARDS.isXR(p.id),grade=XR?'XR':RARITIES[p.tier].key;
  return `<article class="binder-card rarity-frame ${grade}" style="--i:${Math.min(i,12)}">
      <button type="button" class="binder-open" data-person="${key}">
        <span class="thumb${XR?' xr-thumb':''}">${cardArt(p,[336,520],true)}${XR?'<span class="xr-mini" aria-hidden="true">XR</span>':''}</span>
        <span class="binder-meta"><strong>${safe(nameOf(p))}</strong><small>${safe(p.anime.work)}${p.anime.year?' · '+p.anime.year:''}</small></span>
      </button>
      <div class="portrait-meta binder-portrait-meta">${serial(p)}${cardGrade(p,key)}</div>${save.dupes[key]?`<span class="dupe-count" aria-label="抽到过 ${save.dupes[key]+1} 次">×${save.dupes[key]+1}</span>`:''}
      <button type="button" class="binder-favorite favorite" data-favorite="${key}" aria-pressed="${active}" aria-label="${label}" title="${label}">${icon('heart')}</button>
    </article>`;
}
// A card the player has not met: a silhouette with its rarity, no name (like 指定兑换's SSR and UR).
function veiledTile(p,i){
  const XR=p.xr&&XR_CARDS.isXR(p.id),grade=XR?'XR':RARITIES[p.tier].key;
  return `<article class="binder-card binder-veiled rarity-frame ${grade}" style="--i:${Math.min(i,12)}" aria-label="未收集的 ${grade}">
      <div class="binder-open"><span class="thumb pick-veiled">${cardArt(p,[336,520],true)}<span class="pv-mark" aria-hidden="true">?</span><span class="rarity ${grade}">${grade}</span>${XR?'<span class="xr-mini" aria-hidden="true">XR</span>':''}</span>
      <span class="binder-meta"><strong>???</strong><small>${safe(p.anime.work)}${p.anime.year?' · '+p.anime.year:''}</small></span></div>
    </article>`;
}
// 按组合: every work with cards, its search text and tier totals (built once).
let binderWorkRows=null;
const binderWorks=()=>binderWorkRows??=ANIME.worksWithCards().map(w=>{
  const info=ANIME.workInfo(w),totals=ANIME.workTierTotals(w);
  return {w,info,totals,total:info.size,text:searchKey(info.title)};
});
const workMeta=info=>[info.mediaName,info.year].filter(Boolean).join(' · ');
const workBar=(owned,total)=>`<span class="work-bar" aria-hidden="true"><i style="width:${total?Math.round(owned/total*1000)/10:0}%"></i></span>`;
// The work list: works with owned cards first (most owned, then most complete), then the rest by popularity.
function renderWorksList(){
  const list=byId('worksList'),owned=ANIME.ownedByWork(save.keys),q=searchKey(worksQuery);
  const rows=binderWorks().filter(row=>!q||row.text.includes(q)).map(row=>({...row,mine:owned.get(row.w)??null}));
  rows.sort((a,b)=>(b.mine?.owned??0)-(a.mine?.owned??0)||(b.mine?b.mine.owned/b.total:0)-(a.mine?a.mine.owned/a.total:0)||a.w-b.w);
  const started=owned.size;
  byId('worksCount').textContent=q?`找到 ${number(rows.length)} 个组合`:`已收集 ${number(started)} / ${number(rows.length)} 个组合`;
  worksPage=renderPager(worksPage,rows.length,WORKS_PAGE);
  if(!rows.length){list.innerHTML='<p class="empty">没有找到组合</p>';return;}
  list.innerHTML=rows.slice(worksPage*WORKS_PAGE,(worksPage+1)*WORKS_PAGE).map(({w,info,total,mine},i)=>{
    const n=mine?.owned??0,meta=workMeta(info),p=mine?loadPerson(mine.best):null;
    const thumb=p?`<span class="work-thumb">${cardArt(p,[120,160],true)}</span>`:'<span class="work-thumb work-thumb-empty" aria-hidden="true">?</span>';
    return `<button type="button" class="work-row${n?'':' work-row-new'}${n===total?' work-row-done':''}" data-work="${w}" style="--i:${Math.min(i,12)}">${thumb}<span class="wr-main"><b class="wr-title">${safe(info.title)}</b>${meta?`<small class="wr-meta">${safe(meta)}</small>`:''}${workBar(n,total)}</span><span class="wr-count" aria-label="已收集 ${n} / ${total}"><b>${number(n)}</b>/${number(total)}</span></button>`;
  }).join('');
  mountArt(list);
}
// One work: its head (owned / total, per tier) and its cards in the binder grid, owned first.
function renderWorkDetail(){
  const w=binderWork,info=ANIME.workInfo(w),totals=ANIME.workTierTotals(w);
  const mine=ANIME.ownedByWork(save.keys).get(w),have=mine?.tiers??[0,0,0,0,0],n=mine?.owned??0,meta=workMeta(info);
  byId('workHead').innerHTML=`<button type="button" class="work-back" id="workBack"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3 5 8l5 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>全个组合</button>
    <h3 class="wh-title">${safe(info.title)}</h3>${meta?`<p class="wh-meta">${safe(meta)}</p>`:''}
    <div class="wh-progress"><span class="wh-count">已收集 <b>${number(n)}</b> / ${number(info.size)}</span>${workBar(n,info.size)}</div>
    <div class="wh-tiers">${[4,3,2,1,0].filter(t=>totals[t]).map(t=>`<span class="tier-count${have[t]===totals[t]?' done':''}"><span class="rarity ${RARITIES[t].key}">${RARITIES[t].key}</span>${number(have[t])}/${number(totals[t])}</span>`).join('')}</div>`;
  const ownedSet=new Set(save.keys),ids=ANIME.workCardIds(w); // highest tier first
  const order=[...ids.filter(id=>ownedSet.has(String(id))),...ids.filter(id=>!ownedSet.has(String(id)))];
  workPage=renderPager(workPage,order.length,BINDER_PAGE);
  const favored=new Set(save.favorites),list=byId('binderList');
  list.innerHTML=order.slice(workPage*BINDER_PAGE,(workPage+1)*BINDER_PAGE).map((id,i)=>{
    const p=loadPerson(id);return ownedSet.has(String(id))?binderTile(p,i,favored):veiledTile(p,i);
  }).join('');
  mountArt(list);
}
function renderBinder(){
  const works=binderMode==='works';
  byId('allTab').setAttribute('aria-pressed',String(!works&&!binderFilter));
  byId('favoritesTab').setAttribute('aria-pressed',String(!works&&binderFilter));
  byId('worksTab').setAttribute('aria-pressed',String(works));
  tierFilter.hidden=binderGroups.hidden=byId('binderSort').hidden=works;
  byId('worksTools').hidden=!works||binderWork!==null;
  byId('worksList').hidden=!works||binderWork!==null;
  byId('workHead').hidden=!works||binderWork===null;
  byId('binderList').hidden=works&&binderWork===null;
  if(works){
    updateBinderCount();
    if(binderWork===null){byId('binderList').innerHTML='';renderWorksList();}
    else{byId('worksList').innerHTML='';renderWorkDetail();}
    return;
  }
  byId('worksList').innerHTML='';byId('workHead').innerHTML='';
  const list=byId('binderList');
  const favored=new Set(save.favorites);
  let keys=binderFilter?save.keys.filter(key=>favored.has(key)):save.keys;
  if(binderTier!==null)keys=keys.filter(key=>keyTier(key)===binderTier);
  if(binderMedia!==null)keys=keys.filter(key=>ANIME.card(key)?.media===binderMedia);
  if(binderEra!==null)keys=keys.filter(key=>binderEraOf(ANIME.card(key)?.year)===binderEra);
  for(const [group,value,attr] of [['media',binderMedia,'media'],['era',binderEra,'era']]){
    const row=binderGroups.querySelector(`[data-group="${group}"]`);row.classList.toggle('active',value!==null);
    row.querySelectorAll('button').forEach(button=>button.setAttribute('aria-pressed',String(Number(button.dataset[attr])===value)));
  }
  tierFilter.classList.toggle('active',binderTier!==null);
  tierFilter.querySelectorAll('button').forEach(button=>button.setAttribute('aria-pressed',String(Number(button.dataset.tier)===binderTier)));
  // XR cards the player has not met still show in the binder as veiled tiles, so the tier exists to aim for.
  // The XR filter (binderTier===5) shows only XR cards: owned ones plus the veiled rest.
  const ownedKeys=new Set(save.keys);
  const xrOwned=window.XR_CARDS?[417,418,419].filter(id=>ownedKeys.has(String(id))).map(id=>XR_CARDS.person(id)):[];
  const xrVeiled=(!binderFilter&&binderTier===null&&binderMedia===null&&binderEra===null&&window.XR_CARDS)
    ?[417,418,419].filter(id=>!ownedKeys.has(String(id))).map(id=>XR_CARDS.person(id)):[];
  if(binderTier===5){
    const xrAll=xrOwned.concat(xrVeiled);
    updateBinderCount();
    binderPage=renderPager(binderPage,xrAll.length,BINDER_PAGE);
    if(!xrAll.length){list.innerHTML='<p class="empty">没有符合条件的卡</p>';return;}
    list.innerHTML=xrAll.slice(binderPage*BINDER_PAGE,(binderPage+1)*BINDER_PAGE).map((p,i)=>ownedKeys.has(String(p.id))?binderTile(p,i,favored):veiledTile(p,i)).join('');
    mountArt(list);return;
  }
  updateBinderCount();
  binderPage=renderPager(binderPage,keys.length+xrVeiled.length,BINDER_PAGE);
  if(keys.length+xrVeiled.length===0){
    list.innerHTML=`<p class="empty">${binderFilter?'暂无收藏':binderTier!==null||binderMedia!==null||binderEra!==null?'没有符合条件的卡':'暂无卡片'}</p>`;
    return;
  }
  byId('binderSort').querySelectorAll('button').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.sort===binderSort)));
  let people;
  if(binderSort==='hot')people=keys.slice().sort((a,b)=>ANIME.rank(a)-ANIME.rank(b)).slice(binderPage*BINDER_PAGE,(binderPage+1)*BINDER_PAGE).map(loadPerson);
  else{const end=keys.length-binderPage*BINDER_PAGE;people=keys.slice(Math.max(0,end-BINDER_PAGE),end).reverse().map(loadPerson);}
  // the veiled XR tiles ride the last page of the list, whatever the sort
  const room=BINDER_PAGE-people.length;
  if(room>0&&xrVeiled.length)people=people.concat(xrVeiled.slice(0,room));
  list.innerHTML=people.map((p,i)=>ownedKeys.has(String(p.id))?binderTile(p,i,favored):veiledTile(p,i)).join('');
  mountArt(list);
}
function showBinder(){
  renderBinder();show('binder');
}
let dialogBack=null;
function openDialog(title,html,back=null){
  dialogBack=back;
  const heading=byId('dialogTitle');
  heading.textContent=title;
  byId('dialogBody').innerHTML=html;
  if(!dialog.open){
    returnFocus=document.activeElement;
    dialog.showModal();
    heading.focus({preventScroll:true});
    sfx('sheet');
  }
  dialog.scrollTop=0;
}
function rankPanel(tier,value,place){
  const rarity=RARITIES[tier];
  const head=tier?`<div class="rank-head">${badge(tier)}<span>${rarity.label}</span></div>`:'';
  return `<div class="rank-panel ${rarity.key}">${head}<strong>${value}</strong><small>${place}</small></div>`;
}
function attributeDetails(index){
  const item=viewed?.attributes[index];
  if(!item)return;
  openDialog(item.name,rankPanel(item.tier,`${item.score} 分`,`第 ${number(item.place)} 名 / ${number(item.total)} 张卡`)+`<p>超过了 ${exceededPercent(item.place,item.total)}% 的角色。</p>`);
}
function abilityDetails(i,back=null){
  const tag=viewed?.tags.find(item=>item.i===i);
  if(!tag)return;
  openDialog('天赋',rankPanel(tag.tier,safe(tag.name),`${safe(viewed.name)}的天赋`),back);
}
const cardStack=byId('cardStack');
// Card backs are painted once per look. The face-down stack shows the neutral silver-blue back; the card being
// revealed shows its own rarity's back (N/R silver-blue, SR purple, SSR gold, UR rainbow). A UR card is narrower (1:2.5).
const cardBacks=new Map();
function cardBackUrl(key,ratio){
  const id=key+'@'+ratio;
  if(!cardBacks.has(id))cardBacks.set(id,new Promise(resolve=>{
    const c=document.createElement('canvas');c.height=1600;c.width=Math.round(1600/ratio);
    drawCardBack(c,key);
    c.toBlob(blob=>resolve(blob?`url(${URL.createObjectURL(blob)})`:null));
  }).then(url=>{if(!url)cardBacks.delete(id);return url;}));
  return cardBacks.get(id);
}
function prepareStackBack(tier=0){
  const ratio=tier===4?2.5:2;
  cardBackUrl('base',ratio).then(url=>{if(url&&cardStage.classList.contains('UR')===(ratio===2.5))cardStage.style.setProperty('--card-back-art',url);});
}
function prepareCardBackArt(tier){
  const ratio=tier===4?2.5:2,back=card.querySelector('.card-back');
  prepareStackBack(tier);
  cardBackUrl(BACK_OF_TIER[tier],ratio).then(url=>{if(url&&back?.isConnected)back.style.setProperty('--card-back-art',url);});
}
// Paint the backs in idle time, one at a time, before the first reveal needs them.
function warmCardBacks(){
  const todo=[['base',2],['sr',2],['ssr',2],['ur',2.5],['base',2.5]];
  const next=()=>{const job=todo.shift();if(job)cardBackUrl(...job).then(()=>window.requestIdleCallback?requestIdleCallback(next):setTimeout(next,200));};
  next();
}
function renderCardStack(total,faceDown=false){
  const hasStack=total>1,behind=hasStack?revealQueue.length:0;
  cardStage.classList.toggle('with-stack',hasStack);
  cardStage.classList.toggle('stack-pending',hasStack&&faceDown);
  if(!hasStack){
    cardStage.style.removeProperty('--stack-overhang');
    cardStack.replaceChildren();
    return;
  }
  prepareStackBack(viewed?.tier);
  const stepX=Math.min(8,28/(total-1)),stepY=Math.min(12,40/(total-1));
  cardStage.style.setProperty('--stack-step-x',`${stepX}px`);
  cardStage.style.setProperty('--stack-step-y',`${stepY}px`);
  cardStage.style.setProperty('--stack-overhang',`${behind*stepY}px`);
  const sheets=Array.from({length:behind},(_,i)=>{
    const sheet=document.createElement('div');
    sheet.className='stack-sheet';
    sheet.style.setProperty('--stack-depth',behind-i);
    return sheet;
  });
  cardStack.replaceChildren(...sheets);
}

function canAdvanceResult(){
  return screen==='result'&&resultSource!=='binder'&&!dialog.open&&
    !ctaRow.classList.contains('waiting')&&!cardStage.classList.contains('advancing');
}
function resetCardSwipe(settle=false){
  card.classList.toggle('swipe-reset',settle);
  card.classList.remove('swiping');
  for(const property of ['--swipe-x','--swipe-y','--swipe-angle'])card.style.removeProperty(property);
}
async function advanceResult(direction=-1){
  if(!canAdvanceResult())return;
  if(!revealQueue.length&&resultSource!=='home'){sfx('tick');resultSource==='grid'?showTen():resultSource==='shop'?backToShop():prepareNext();return;}
  cardStage.classList.add('advancing');
  sfx(revealQueue.length?'flip':'tick');
  try{
    if(!motion.matches&&typeof card.animate==='function'){
      const start=getComputedStyle(card).transform;
      const exit=direction*(innerWidth+card.offsetWidth)/2;
      const slide=card.animate([
        {transform:start,opacity:1},
        {transform:`translate3d(${exit}px,16px,0) rotate(${direction*13}deg)`,opacity:0},
      ],{duration:220,easing:'cubic-bezier(.18,.65,.37,1)',fill:'forwards'});
      try{await slide.finished;}catch{}finally{slide.cancel();}
    }
  }finally{
    resetCardSwipe();
    cardStage.classList.remove('advancing');
    if(screen==='result'){
      if(revealQueue.length)renderPerson(revealQueue.shift(),'home',true,revealGains.shift()??0);
      else prepareNext();
    }
  }
}
byId('againButton').addEventListener('click',()=>advanceResult());
{
  const view=views.result;
  let gesture=null,blockClickUntil=0;
  view.addEventListener('pointerdown',e=>{
    if(!e.isPrimary||e.button!==0||!canAdvanceResult())return;
    blockClickUntil=0;
    resetCardSwipe();
    gesture={id:e.pointerId,x:e.clientX,y:e.clientY,horizontal:false};
  },{passive:true});
  window.addEventListener('pointermove',e=>{
    if(gesture?.id!==e.pointerId)return;
    const dx=e.clientX-gesture.x,dy=e.clientY-gesture.y;
    if(!gesture.horizontal){
      if(Math.max(Math.abs(dx),Math.abs(dy))<9)return;
      if(Math.abs(dx)<=Math.abs(dy)*1.25){gesture=null;return;}
      gesture.horizontal=true;
    }
    if(motion.matches)return;
    card.classList.add('swiping');
    card.style.setProperty('--swipe-x',`${dx}px`);
    card.style.setProperty('--swipe-y',`${dy*.25}px`);
    card.style.setProperty('--swipe-angle',`${clamp(dx*.075,-12,12)}deg`);
  },{passive:true});
  const endSwipe=e=>{
    if(gesture?.id!==e.pointerId)return;
    const {x,y,horizontal}=gesture,dx=e.clientX-x,dy=e.clientY-y;
    gesture=null;
    const horizontalRelease=e.type==='pointerup'&&Math.abs(dx)>Math.abs(dy)*1.5;
    if(horizontal||horizontalRelease&&Math.abs(dx)>50)blockClickUntil=performance.now()+400;
    if(horizontalRelease&&Math.abs(dx)>50&&canAdvanceResult())advanceResult(Math.sign(dx));
    else resetCardSwipe(horizontal);
  };
  window.addEventListener('pointerup',endSwipe,{passive:true});
  window.addEventListener('pointercancel',endSwipe,{passive:true});
  view.addEventListener('click',e=>{
    if(e.detail&&performance.now()<blockClickUntil){e.preventDefault();e.stopImmediatePropagation();}
  },true);
}
byId('resultBack').addEventListener('click',()=>{sfx('nav');resultSource==='binder'?showBinder():resultSource==='grid'?showTen():resultSource==='shop'?backToShop():prepareNext();});
byId('homeButton').addEventListener('click',()=>{if(opening||chestBusy||screen==='home')return;sfx('nav');prepareNext();});
byId('binderButton').addEventListener('click',()=>{
  if(opening||chestBusy||screen==='binder')return;
  sfx('nav');showBinder();
});
byId('binderSort').addEventListener('click',event=>{
  const button=event.target.closest('[data-sort]');if(!button||button.dataset.sort===binderSort)return;
  sfx('tick');binderSort=button.dataset.sort;binderPage=0;renderBinder();
});
byId('allTab').addEventListener('click',()=>{sfx('tick');binderMode='cards';binderFilter=false;binderPage=0;renderBinder();});
byId('favoritesTab').addEventListener('click',()=>{sfx('tick');binderMode='cards';binderFilter=true;binderPage=0;renderBinder();});
byId('worksTab').addEventListener('click',()=>{
  if(binderMode==='works'&&binderWork===null)return;
  sfx('tick');binderMode='works';binderFilter=false;binderWork=null;renderBinder();
});
byId('worksSearch').addEventListener('input',event=>{worksQuery=event.target.value;worksPage=0;renderWorksList();});
byId('worksList').addEventListener('click',event=>{
  const row=event.target.closest('[data-work]');if(!row)return;
  sfx('tick');worksScroll=mainViewport.scrollTop;binderWork=Number(row.dataset.work);workPage=0;renderBinder();
  mainViewport.scrollTop=0;tabScroll.binder=0;
});
byId('workHead').addEventListener('click',event=>{
  if(!event.target.closest('#workBack'))return;
  sfx('tick');binderWork=null;renderBinder();mainViewport.scrollTop=worksScroll;
});
tierFilter.addEventListener('click',event=>{
  const button=event.target.closest('[data-tier]');
  if(!button)return;
  const tier=Number(button.dataset.tier);
  sfx('tick');binderTier=binderTier===tier?null:tier;binderPage=0;renderBinder();
});
byId('binderPager').addEventListener('click',event=>{
  const b=event.target.closest('[data-page]');if(!b||b.disabled)return;
  sfx('tick');const step=Number(b.dataset.page);
  if(binderMode!=='works')binderPage+=step;else if(binderWork===null)worksPage+=step;else workPage+=step;
  renderBinder();mainViewport.scrollTop=0;tabScroll.binder=0;
});
byId('binderList').addEventListener('click',event=>{
  const favorite=event.target.closest('[data-favorite]');
  if(favorite){
    const active=toggleFavorite(favorite.dataset.favorite,favorite);
    if(binderMode==='cards'&&binderFilter&&!active){
      renderBinder();
      byId('favoritesTab').focus({preventScroll:true});
    }else{
      updateFavoriteButton(favorite,active);
      updateBinderCount();
    }
    return;
  }
  const entry=event.target.closest('[data-person]');
  if(entry){sfx('flip');renderPerson(loadPerson(entry.dataset.person),'binder');}
});
byId('favoriteButton').addEventListener('click',event=>{
  if(!viewed)return;
  toggleFavorite(personKey(viewed),event.currentTarget);
  favoriteState();
});
byId('soundButton').addEventListener('click',()=>{
  save.sound=!save.sound;storeSave();updateSound();counters();
  if(save.sound)sfx('tick');
  else if(AC)AC.suspend().catch(()=>{});
});
function cardTarget(event){
  if(event.target.closest('button'))return event.target;
  const x=event.clientX,y=event.clientY;
  let best=null,area=Infinity;
  for(const button of card.querySelectorAll('button')){
    const r=button.getBoundingClientRect();
    if(x>=r.left-3&&x<=r.right+3&&y>=r.top-3&&y<=r.bottom+3&&r.width*r.height<area){best=button;area=r.width*r.height;}
  }
  return best??event.target;
}
card.addEventListener('click',event=>{
  const target=cardTarget(event);
  if(target.closest('[data-more-tags]')){allTags();return;}
  if(target.closest('h2.cut')){openDialog('角色名',`<p class="full-name">${safe(viewed.name)}</p>`);return;}
  const tag=target.closest('[data-ability]');
  if(tag)abilityDetails(Number(tag.dataset.ability));
  const attribute=target.closest('[data-attribute]');
  if(attribute)attributeDetails(Number(attribute.dataset.attribute));
});
dialog.addEventListener('click',event=>{
  if(event.target!==dialog)return;
  const bounds=dialog.getBoundingClientRect();
  if(event.clientX<bounds.left||event.clientX>bounds.right||event.clientY<bounds.top||event.clientY>bounds.bottom){if(dialogBack){const back=dialogBack;dialogBack=null;back();}else dialog.close();}
});
dialog.addEventListener('click',event=>{const tag=event.target.closest('#dialogBody [data-ability]');if(tag){const fromList=!!event.target.closest('.all-tags');abilityDetails(Number(tag.dataset.ability),fromList?allTags:null);}});
// A detail opened from the full talent list steps back to the list instead of closing.
dialog.addEventListener('cancel',event=>{if(dialogBack){event.preventDefault();const back=dialogBack;dialogBack=null;back();}});
dialog.addEventListener('close',()=>{if(returnFocus?.isConnected)returnFocus.focus({preventScroll:true});});

if(!initPack3d())showPackFallback();
document.fonts?.load('750 16px Archive','1000亿分之一').then(()=>{paintPackTextures();wakePack();}).catch(()=>{});
sizeFx();fx.hidden=true;
addEventListener('resize',()=>{sizeFx();wakePack();});
stage.addEventListener('pointerdown',wakePack,{capture:true});stage.addEventListener('pointerenter',wakePack);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)wakePack();});
packWrap.classList.toggle('has-interacted',save.guideSeen);
setTear(progress);updateSound();counters();

/* ---------- next / next card button ---------- */
function updateAgain(source){
  const label=byId('againLabel'),dots=byId('againDots');
  byId('resultBack').style.visibility=source==='home'?'hidden':''; // cards from a pack move on with the button below or a swipe
  const multiCard=source==='home'&&revealTotal>1;
  byId('againButton').classList.toggle('pack-progress',multiCard);
  const progress=byId('resultProgress');
  progress.hidden=!multiCard;
  if(multiCard){
    const shown=revealTotal-revealQueue.length;
    progress.textContent=`${shown} / ${revealTotal}`;
    label.textContent=revealQueue.length?'下一张':'下一包';
    dots.innerHTML=Array.from({length:revealTotal},(_,i)=>`<i class="${i<shown?'on':''}"></i>`).join('');
    return;
  }
  label.textContent='下一包';dots.innerHTML='';
}

/* ---------- ten-pull show: every ten-card pack opens here unless 逐张 is on ----------
   A beam in the colour of the pack's best card, ten backs flying into a 2×5 grid, then the cards flip one after
   another. SSR and UR stop the flips and wait for a tap: SSR gets a gold burst and a short close-up, UR the full
   cut-in (black, speed lines, the wish line) and a rainbow explosion. Skipping turns the rest over at once, with a
   short highlight on each SSR and UR. Face-up cards open their full card; back returns to the grid.
   Motion is transforms and opacity only; particles go to the shared canvas. */
const gridView=byId('gridView'),tenCards=byId('tenCards'),tenBeam=byId('tenBeam'),tenFeature=byId('tenFeature');
const tenSkip=byId('tenSkip'),tenAgain=byId('tenAgain'),tenBack=byId('tenBack'),tenHint=byId('tenHint');
const TEN={beam:700,fly:520,stagger:62,flip:120,settle:180};
const TEN_BACK_RATIO=1.55; // tile height / width
let ten=null;
function tenTimer(ms,run){const id=setTimeout(()=>{ten?.timers.delete(id);run();},ms);ten.timers.add(id);return id;}
function tenClearTimers(){if(!ten)return;for(const id of ten.timers)clearTimeout(id);ten.timers.clear();}
const tenTile=i=>tenCards.children[i];
function tenTileMarkup(p,i,gain){
  const XR=p.xr&&XR_CARDS.isXR(p.id),grade=XR?'XR':RARITIES[p.tier].key,name=nameOf(p);
  return `<button type="button" class="ten-card ${grade}${ten.up[i]?' up':' down'}" data-ten="${i}" role="listitem" style="--i:${i}" aria-label="${ten.up[i]?safe(grade+' '+name):'未翻开'}">`+
    `<span class="tc-flip"><span class="tc-face rarity-frame ${grade}"><span class="tc-art">${cardArt(p,[240,320])}${gain?`<span class="tc-dupe">+${gain} 星辰</span>`:''}${XR?'<span class="xr-mini" aria-hidden="true">XR</span>':''}</span>`+
    `${p.tier>=3?'<span class="tc-holo" aria-hidden="true"></span>':''}<span class="rarity tc-grade ${grade}">${grade}</span><span class="tc-name">${safe(name)}</span></span>`+
    `<span class="tc-back" aria-hidden="true"><b>${p.tier>=3?'点击揭晓':''}</b></span></span><span class="tc-glow" aria-hidden="true"></span></button>`;
}
function renderTen(){
  tenCards.innerHTML=ten.cards.map((p,i)=>tenTileMarkup(p,i,ten.gains[i])).join('');
  mountArt(tenCards);
  // each tile wears its own tier's back, painted once per tier and cached
  for(const tier of new Set(ten.cards.map(p=>p.tier)))cardBackUrl(BACK_OF_TIER[tier],TEN_BACK_RATIO).then(url=>{if(url)tenCards.style.setProperty('--tc-back-'+tier,url);});
  tenCards.classList.toggle('many',ten.cards.length>E.TEN); // ten 3- or 5-card packs
  byId('tenTitle').textContent=ten.summary?ten.summary.title:packKind(ten.pack).name+(ten.base?sameLabel(ten.cards.length/packCards(ten.pack)):'');
  gridView.classList.toggle('ten-summary',!!ten.summary);
  const sum=byId('runSum');sum.hidden=!ten.summary;sum.innerHTML=ten.summary?allSumMarkup(ten.summary):'';
  tenButtons();
}
// what 再来十连 would open: another of the same pack, or (for the 星辰 shop's packs) one bought with 星辰
function tenAgainOffer(){
  if(!ten)return null;
  if(ten.base){const left=shownCount(ten.pack);return left>=E.TEN?{pack:ten.pack,cost:0,left,base:true,label:'再来'+sameLabel(sameCount(ten.pack))}:null;} // the next ten (or more) of these packs
  const pack=ten.pack;
  if(save.packs[pack]>0)return {pack,cost:0,left:save.packs[pack]};
  const cost=shopPackPrice(pack);
  return cost&&(save.stardust??0)>=cost?{pack,cost,left:0}:null;
}
function tenButtons(){
  const done=ten?.phase==='done',offer=done&&!ten.summary?tenAgainOffer():null;
  gridView.classList.toggle('ten-done',done);
  tenSkip.hidden=done;
  tenAgain.hidden=!offer;
  if(offer)byId('tenAgainLabel').innerHTML=offer.cost?`再来十连<small>${STAR_ICON}${offer.cost}</small>`:`${offer.label??'再来十连'}<small>×${offer.left}</small>`;
  tenHint.textContent=!ten?'':ten.phase==='wait'?'点一下揭晓':done?'点卡片查看详情':'点一下跳过';
}
// `summary`: the 全开 result, every card face up under its totals (no show).
function openTen(pack,cards,gains,base=false,summary=null){
  closeTen();
  ten={pack,base,cards,gains,up:cards.map(()=>!!summary),timers:new Set(),phase:summary?'done':'beam',next:0,waiting:-1,show:null,best:Math.max(0,...cards.map(p=>p.tier)),focus:0,summary};
  gridView.classList.remove('ten-done','ten-back');
  gridView.classList.toggle('ten-pre',!summary);
  renderTen();
  show('grid');
  if(summary){ten.doneAt=performance.now();sfx('fav');tenAmbience();checkTrophies();return;}
  if(motion.matches){ten.up.fill(true);ten.phase='done';gridView.classList.remove('ten-pre');renderTen();checkTrophies();return;}
  tenBeamIn();
}
// 1. the beam: a pillar of light in the best card's colour, motes rising up it
function tenBeamIn(){
  const best=ten.best,cx=innerWidth/2,colors=FX.beam[best];
  tenBeam.className='ten-beam '+RARITIES[best].key;void tenBeam.offsetWidth;tenBeam.classList.add('go');
  sfx('charge');
  for(let k=0;k<6;k++)tenTimer(k*90,()=>emit(cx,innerHeight+8,best>=3?14:9,{colors,angle:-Math.PI/2,spread:.16,speed:[420,900],life:[.6,1.1],size:[1.2,3.2],gravity:-120,drag:.9,jitter:innerWidth*.08}));
  tenTimer(TEN.beam-120,()=>{
    sfx('burst',best);ring(cx,innerHeight*.45,colors[0],Math.max(innerWidth,innerHeight)*.55,1.1);
    if(best>=3)shardBurst(cx,innerHeight*.45,best===4?22:10,[160,480]);
  });
  tenTimer(TEN.beam,tenFlyIn);
}
// 2. the fly-in: ten backs leave the beam and land in the grid, one after another, with a little bounce
function tenFlyIn(){
  ten.phase='fly';
  tenBeam.classList.add('out');
  gridView.classList.remove('ten-pre');
  const tiles=[...tenCards.children],rects=tiles.map(t=>t.getBoundingClientRect()); // every read before any write
  const cx=innerWidth/2,cy=innerHeight*.45;
  const stagger=TEN.stagger*Math.min(1,E.TEN/tiles.length); // 30 or 50 cards land in the time ten would
  tiles.forEach((tile,i)=>{
    const r=rects[i],dx=cx-(r.x+r.width/2),dy=cy-(r.y+r.height/2),turn=(i%5-2)*9;
    const delay=i*stagger;
    tile.animate([
      {transform:`translate(${dx}px,${dy}px) scale(.3) rotate(${turn}deg)`,opacity:0},
      {opacity:1,offset:.2},
      {transform:'translate(0,-6px) scale(1.07) rotate(0deg)',offset:.72},
      {transform:'translate(0,2px) scale(.97)',offset:.88},
      {transform:'none',opacity:1},
    ],{duration:TEN.fly,delay,easing:'cubic-bezier(.22,.7,.3,1)',fill:'backwards'});
    tenTimer(delay+TEN.fly*.72,()=>{sfx('cell',i);const q=tile.getBoundingClientRect();emit(q.x+q.width/2,q.bottom,4,{colors:FX.beam[ten.cards[i].tier],angle:-Math.PI/2,spread:2.6,speed:[30,110],life:[.3,.6],size:[.8,1.8],gravity:200,drag:2});});
  });
  tenTimer((tiles.length-1)*stagger+TEN.fly+TEN.settle,()=>{tenBeam.className='ten-beam';ten.phase='flip';tenFlipNext();});
}
// 3. the flips: one every 0.12 s; an SSR or UR stops them until it is tapped
function tenFlipNext(){
  if(!ten||ten.phase!=='flip')return;
  while(ten.next<ten.cards.length&&ten.up[ten.next])ten.next++;
  const i=ten.next;
  if(i>=ten.cards.length){tenDone();return;}
  if(ten.cards[i].tier>=3){
    ten.phase='wait';ten.waiting=i;
    const tile=tenTile(i);tile.classList.add('waiting');tile.setAttribute('aria-label',RARITIES[ten.cards[i].tier].key+'，点击揭晓');
    sfx('bloop',ten.cards[i].tier);tenButtons();
    return;
  }
  tenFlip(i);
  tenTimer(ten.cards.length>E.TEN?TEN.flip/2:TEN.flip,tenFlipNext);
}
function tenFlip(i,quiet=false){
  const p=ten.cards[i],tile=tenTile(i);
  ten.up[i]=true;
  tile.classList.remove('down','waiting');tile.classList.add('up');
  tile.setAttribute('aria-label',RARITIES[p.tier].key+' '+nameOf(p));
  if(quiet)return;
  sfx(p.tier>=2?'bloop':'pop',p.tier);
  if(p.tier===2){ // SR: a ring of violet light
    tile.classList.remove('sr-glow');void tile.offsetWidth;tile.classList.add('sr-glow');
    const r=tile.getBoundingClientRect();
    emit(r.x+r.width/2,r.y+r.height/2,12,{colors:TIER_COLORS[2],spread:TAU,speed:[40,140],life:[.35,.7],size:[1.2,2.6],gravity:-20,drag:2.2,jitter:r.width*.4});
  }
}
// The close-up shared by the SSR and UR shows: the card large in the middle, then it flies back into its tile.
function tenFeatureIn(p){
  const grade=RARITIES[p.tier].key;
  const box=tenFeature.querySelector('.tf-card');
  box.getAnimations?.().forEach(a=>a.cancel());
  box.className='tf-card rarity-frame '+grade;
  box.innerHTML=`<div class="tf-art">${cardArt(p,[480,640])}</div><div class="tf-name"><span class="rarity ${grade}">${grade}</span><b>${safe(nameOf(p))}</b></div><small class="tf-work">${safe(p.anime.work)}</small>`;
  mountArt(box);
  tenFeature.className='ten-feature shade '+grade;void tenFeature.offsetWidth;tenFeature.classList.add('go');
}
function tenFeatureOut(i,then){
  const box=tenFeature.querySelector('.tf-card'),tile=tenTile(i);
  if(!tile||typeof box.animate!=='function'){tenFeatureClear();then();return;}
  const a=box.getBoundingClientRect(),b=tile.getBoundingClientRect();
  const k=b.width/a.width,dx=b.x+b.width/2-(a.x+a.width/2),dy=b.y+b.height/2-(a.y+a.height/2);
  tenFeature.classList.add('leaving');
  box.animate([{transform:'none',opacity:1},{transform:`translate(${dx}px,${dy}px) scale(${k})`,opacity:.25}],{duration:380,easing:'cubic-bezier(.5,0,.75,.4)',fill:'forwards'});
  tenTimer(380,()=>{tenFeatureClear();then();});
}
function tenFeatureClear(){
  tenFeature.className='ten-feature';
  const box=tenFeature.querySelector('.tf-card');box.getAnimations?.().forEach(a=>a.cancel());box.innerHTML='';
}
// a burst at a tile when its card lands face up: gold for SSR, a rainbow for UR
function tenTileBurst(i,big=true){
  const p=ten.cards[i],tile=tenTile(i),r=tile.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
  tile.classList.remove('landed');void tile.offsetWidth;tile.classList.add('landed');
  if(p.tier===4){ripples(x,y,FX.holo,big?4:2,Math.max(innerWidth,innerHeight)*(big?.7:.4),1.6,.18);shardBurst(x,y,big?22:12);emit(x,y,big?40:20,{colors:FX.holo,spread:TAU,speed:[60,320],life:[.7,1.4],size:[1.4,3.4],gravity:-30,drag:2,jitter:r.width*.5});petalRain(big?18:10);}
  else{ripples(x,y,FX.gold,big?3:2,Math.max(innerWidth,innerHeight)*(big?.5:.3),1.4,.2);emit(x,y,big?36:18,{colors:FX.gold,spread:TAU,speed:[60,300],life:[.6,1.3],size:[1,2.8],gravity:60,drag:2,jitter:r.width*.5});shardBurst(x,y,big?8:5);if(big)petalRain(8);}
}
function tenShow(i){
  const p=ten.cards[i],tile=tenTile(i);
  ten.phase='show';ten.waiting=-1;ten.show={i};tenButtons();
  tile.classList.remove('waiting');tile.classList.add('charging');
  const cx=innerWidth/2,cy=innerHeight*.45,big=Math.max(innerWidth,innerHeight);
  const finish=after=>tenTimer(after,()=>tenFeatureOut(i,()=>{tile.classList.remove('charging');tenFlip(i,true);tenTileBurst(i);ten.show=null;ten.phase='flip';ten.next=i+1;tenTimer(TEN.flip*2,tenFlipNext);}));
  if(p.tier===3){ // SSR: a quick gold rise, a breath, then the gold burst and a short close-up
    sfx('urIntro');
    band(FX.gold,{duration:1.5,thick:.8,amp:20,alpha:.45});
    tenTimer(360,()=>{
      tenFeatureIn(p);
      flash.className='flash SSR';void flash.offsetWidth;flash.classList.add('go');
      ripples(cx,cy,FX.gold,3,big*.7,1.6,.2);
      emit(cx,cy,60,{colors:FX.gold,spread:TAU,speed:[80,420],life:[.8,1.6],size:[1,3],gravity:40,drag:2,jitter:60});
      shardBurst(cx,cy,10);petalRain(12);
    });
    finish(1900);
    return;
  }
  // UR: the whole single-pull build: the beat, the black cut-in with the wish line, then the drop and a rainbow explosion
  sfx('urBuild');
  tenFeature.className='ten-feature UR';void tenFeature.offsetWidth;tenFeature.classList.add('shade');
  const at=(ms,run)=>tenTimer(ms,run);
  [0,750,1350,1800].forEach((d,k)=>at(d+450,()=>ripples(cx,cy,[FX.holo[k%6]],1,big*(.35+k*.1),.9,0)));
  urCutinAt(at,p);
  at(2000,()=>{
    hideCutin();sfx('urDrop');
    flash.className='flash UR';void flash.offsetWidth;flash.classList.add('go');
    tenFeatureIn(p);
    ripples(cx,cy,FX.holo,6,big*1.1,2.2,.16);shardBurst(cx,cy,30);
    emit(cx,cy,90,{colors:FX.holo,spread:TAU,speed:[120,620],life:[.9,1.8],size:[1.4,3.8],gravity:30,drag:1.8,jitter:40});
    band(FX.holo,{duration:2.4,thick:.8,amp:24,alpha:.5});
    petalRain(40);at(700,()=>petalRain(20));
  });
  finish(3900);
}
// skipping: whatever is playing stops, the sound fades, every card turns over; SSR and UR still get a short highlight
function tenSkipAll(){
  if(!ten||ten.phase==='done'||ten.phase==='highlight')return;
  tenClearTimers();fadeOut(.18);
  hideCutin();tenBeam.className='ten-beam';tenFeatureClear();clearTransientFx();
  gridView.classList.remove('ten-pre');
  for(const tile of tenCards.children){for(const a of tile.getAnimations?.()??[])a.finish();tile.classList.remove('waiting','charging');}
  const rare=[];
  ten.cards.forEach((p,i)=>{if(ten.up[i])return;if(p.tier>=3)rare.push(i);else tenFlip(i,true);});
  if(!rare.length){tenDone();return;}
  ten.phase='highlight';tenButtons();
  rare.forEach((i,k)=>tenTimer(160+k*520,()=>{tenFlip(i,true);tenTileBurst(i,false);sfx('impact',ten.cards[i].tier);}));
  tenTimer(160+rare.length*520+200,tenDone);
}
function tenFinishHighlights(){
  tenClearTimers();
  ten.cards.forEach((p,i)=>{if(!ten.up[i])tenFlip(i,true);});
  tenDone();
}
function tenDone(){
  if(!ten)return;
  ten.phase='done';ten.next=ten.cards.length;ten.doneAt=performance.now();
  tenButtons();tenAmbience();checkTrophies();
}
// after the reveal: SSR and UR tiles keep a slow drift of petals and shards around them
function tenAmbience(){
  if(motion.matches||!ten||!ten.cards.some(p=>p.tier>=3))return;
  const mine=ten;let wait=0;
  fxHooks.push(dt=>{
    if(ten!==mine||screen!=='grid'||mine.phase!=='done')return false;
    if((wait-=dt)>0)return true;
    wait=mobileRender?.34:.22;
    const rare=mine.cards.map((p,i)=>p.tier>=3?i:-1).filter(i=>i>=0),i=rare[Math.floor(Math.random()*rare.length)],tier=mine.cards[i].tier;
    const r=tenTile(i)?.getBoundingClientRect();if(!r||r.bottom<0||r.top>innerHeight)return true;
    const x=r.x+Math.random()*r.width,y=r.y+Math.random()*r.height*.9;
    if(Math.random()<.5)emit(x,y,1,{colors:FX.sakura,angle:Math.PI/2,spread:1.2,speed:[10,40],life:[1.6,2.4],size:[1.6,2.4],gravity:30,drag:1,shape:'petal'});
    else emit(x,y,1,{colors:tier===4?FX.prism:FX.gold,spread:TAU,speed:[8,30],life:[1.2,2],size:[1.2,2.2],gravity:-24,drag:1,shape:tier===4?'shard':null});
    return true;
  });
  startFx();
}
// A tap on the grid screen while the show is playing: skip, play the waiting card, or cut a show short.
function tenTap(e){
  if(!ten||e.target?.closest?.('.ten-actions'))return false;
  switch(ten.phase){
    case 'beam':case 'fly':case 'flip':tenSkipAll();return true;
    case 'wait':tenShow(ten.waiting);return true;
    case 'show':{const i=ten.show.i;tenClearTimers();fadeOut(.15);hideCutin();clearTransientFx();tenFeatureClear();
      tenTile(i).classList.remove('charging');tenFlip(i,true);tenTileBurst(i,false);ten.show=null;ten.phase='flip';ten.next=i+1;tenTimer(TEN.flip,tenFlipNext);return true;}
    case 'highlight':tenFinishHighlights();return true;
  }
  return false;
}
function closeTen(){
  if(!ten)return;
  if(ten.phase!=='done')fadeOut(.18); // a show left halfway must not keep playing
  tenClearTimers();ten=null;
  hideCutin();tenBeam.className='ten-beam';tenFeatureClear();clearTransientFx();
  tenCards.innerHTML='';tenHint.textContent='';byId('runSum').hidden=true;gridView.classList.remove('ten-summary');
}
// back from a card opened out of the grid: the grid as it was, the card that was open settling back in
function showTen(){
  if(!ten){prepareNext();return;}
  gridView.classList.remove('ten-pre');
  renderTen();show('grid');
  const tile=tenTile(ten.focus);
  if(tile){tile.classList.add('returning');tile.focus({preventScroll:true});}
  tenAmbience();
}
tenCards.addEventListener('click',event=>{
  const tile=event.target.closest('[data-ten]');
  if(!tile||!ten||screen!=='grid'||ten.phase!=='done')return;
  const i=Number(tile.dataset.ten);
  ten.focus=i;sfx('flip');
  const open=()=>{if(ten&&screen==='grid')renderPerson(ten.cards[i],'grid',false,ten.gains[i]);};
  if(motion.matches||typeof tile.animate!=='function'){open();return;}
  tile.animate([{transform:'none'},{transform:'scale(1.35)',opacity:0}],{duration:170,easing:'cubic-bezier(.4,0,.8,.6)'}).finished.then(open,open);
});
tenSkip.addEventListener('click',()=>{if(!ten)return;if(ten.phase==='highlight')tenFinishHighlights();else tenSkipAll();});
tenBack.addEventListener('click',()=>{if(screen!=='grid')return;sfx('nav');closeTen();prepareNext();});
tenAgain.addEventListener('click',()=>{
  if(screen!=='grid')return;
  // 再来十连 takes the place of 跳过: a second tap meant for 跳过 must not buy or open another pack
  if(performance.now()-(ten?.doneAt??0)<450)return;
  const offer=tenAgainOffer();if(!offer)return;
  if(offer.cost)addShopPack(offer.pack,offer.cost); // a 星辰 shop pack: buy the next one, the same kind at the same price
  save.currentPack=offer.pack;storeSave();
  sfx('nav');closeTen();prepareNext();checkTrophies();
  tenChain=offer.pack;tenChainBase=!!offer.base;setTimeout(tenChainGo,200);
});
// 再来十连 tears the next pack (or the next ten base packs) on the home screen; a level-up window that opens first is
// closed before it goes on
let tenChain=null,tenChainBase=false;
function tenChainGo(){
  const pack=tenChain;
  if(!pack)return;
  if(screen!=='home'||save.currentPack!==pack){tenChain=null;return;}
  if(opening){tenChain=null;return;} // the player tore it already
  if(!levelDialog.hidden||swapping)return; // waits for the level-up window
  tenChain=null;
  if(tenChainBase){tenChainBase=false;baseTen();}else autoTear({detail:0});
}
// 逐张: a ten-card pack plays card by card instead; the choice is kept in the save
const tenModeButton=byId('tenMode');
function renderTenMode(){
  const single=save.tenMode==='single';
  tenModeButton.hidden=packCards(save.currentPack)!==10||!hasPack();
  tenModeButton.setAttribute('aria-pressed',String(single));
}
tenModeButton.addEventListener('click',event=>{
  event.stopPropagation();
  save.tenMode=save.tenMode==='single'?'quick':'single';storeSave();sfx('tick');renderTenMode();
});
// 十连 of the pack on top: with ten or more of it up, one tap opens ten of them in the ten-pull show (逐张 does not
// apply). Any pack of 1, 3 or 5 cards (not a name pack, which needs a typed name, nor a 10-card pack, a ten-pull
// already); ten 3- or 5-card packs give 30 or 50 cards. Each pack is still its own pack, as if the ten were opened one
// by one: its own draw against the pity counters as they stand then (so no ten-pull SSR rule), exp, level-ups and
// chests (none for a 星辰 pack), 星辰 for a duplicate, the per-pack trophy counts. Its exp lands pack by pack, so a level
// reached on one already raises the odds of the next. The pack already drawn (left half torn, or parked and kept) is
// the first of the ten, so no card is drawn twice. All ten are settled in the save before the tear plays: a reload
// during it loses only the show.
const BASE_PACK='base:1',baseTenButton=byId('baseTen');
const packTenReady=(key=save.currentPack)=>packCards(key)<E.TEN&&!ANIME.isNamePack(key)&&shownCount(key)>=E.TEN;
// How many one tap opens: ten, or for a 1-card pack up to the level's cap (anime-economy.js sameCap). Not above what is held.
const sameCount=(key=save.currentPack)=>packCards(key)===1?Math.min(shownCount(key),E.sameCap(save.level.lv)):E.TEN;
const sameLabel=n=>n===E.TEN?'十连':n+'连';
function renderBaseTen(){
  const ready=packTenReady();
  baseTenButton.hidden=!ready;
  if(ready){const n=sameCount();baseTenButton.textContent=sameLabel(n);baseTenButton.setAttribute('aria-label',`${packKind(save.currentPack).name}${sameLabel(n)}，一次开 ${n} 包`);}
}
function baseTen(){
  if(opening||swapping||grip||progress>0||dialog.open||!levelDialog.hidden||screen!=='home'||!packTenReady())return;
  const key=save.currentPack,count=sameCount(key);
  dismissGuide();cancelTearFrame();
  createPending();
  if(!pending||save.pending?.pack!==key)return;
  const cards=[],gains=[];
  const open=people=>{
    save.draws++;trophyDay();
    for(const who of people){gains.push(collectCard(who));cards.push(who);}
    trophyOnPack(key,people);if(E.packGivesExp(key))addCharge(people.map(p=>p.tier));
  };
  const first=[pending,...(save.pending.rest??[]).map(card=>loadPerson(card.key))];
  pending=null;save.pending=null;
  if(first.length<packCards(key))first.push(...drawPack(key).slice(first.length)); // an old pre-drawn pack kept only its first card
  open(first);
  for(let n=1;n<count;n++)open(drawPackWithXr(key)); // every pack of the 连开 rolls its own XR shot, like the first
  save.packs[key]-=count;
  if(!save.packs[key]){delete save.packs[key];save.currentPack=ownedPacks()[0]??BASE_PACK;}
  storeSave();counters();
  tenGlow=Math.max(...cards.map(p=>p.tier));baseTenButton.hidden=true;
  animateTear(()=>finishBaseTen(key,cards,gains));
}
function finishBaseTen(key,cards,gains){
  opening=true;pouch.setAttribute('aria-busy','true');
  const rect=pouch.getBoundingClientRect(),best=tenGlow??0;
  stage.classList.add('opening');pack3d.flyStart=performance.now();wakePack();
  window.setTimeout(()=>{
    stage.classList.remove('opening');pack3d.flyStart=0;opening=false;tenGlow=null;pouch.removeAttribute('aria-busy');
    try{setTear(0);}catch(e){console.warn('Pack reset interrupted',e);}
    try{openTen(key,cards,gains,true);}catch(e){console.warn('Card presentation interrupted',e);recoverPackInput();}
  },motion.matches?45:470);
  try{burstFx(rect,best);sfx('burst',best);}catch(e){console.warn('Pack burst interrupted',e);}
}
baseTenButton.addEventListener('click',event=>{event.stopPropagation();sfx('nav');baseTen();});

/* ---------- entries ---------- */
const ENTRY_ICONS={
  home:`<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="m3 10 9-7 9 7M5.5 9v11h13V9M9.5 20v-6h5v6"/></svg>`,
  binder:`<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="6.5" width="11" height="14" rx="1.8" transform="rotate(-8 9 13.5)"/><rect x="9.5" y="4" width="11" height="14" rx="1.8" transform="rotate(8 15 11)" fill="#1c1630"/><path d="M15.2 8.2l.9 1.9 2 .3-1.5 1.4.4 2-1.8-1-1.8 1 .4-2-1.5-1.4 2-.3z" stroke-width="1.1"/></svg>`,
  market:`<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5l1.6-5h12.8l1.6 5"/><path d="M4 9.5a2.67 2.67 0 0 0 5.33 0 2.67 2.67 0 0 0 5.34 0 2.67 2.67 0 0 0 5.33 0"/><path d="M5.5 12.5V20h13v-7.5"/><path d="M10 20v-4.5h4V20"/></svg>`,
  trophy:`<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M7.5 4h9v5a4.500 4.500 0 0 1-9 0z"/><path d="M7.500 5.500H4.500c0 3 1.200 4.600 3.400 5M16.500 5.500h3c0 3-1.200 4.600-3.400 5"/><path d="M12 13.500V17"/><path d="M8.500 20h7M9.500 17h5v3h-5z"/></svg>`,
  gift:`<svg viewBox="0 0 24 24" aria-hidden="true" fill="none"><rect x="4" y="10" width="16" height="11" rx="2" fill="#dd737d" stroke="#a34658" stroke-width=".8"/><rect x="2.5" y="7.5" width="19" height="4.5" rx="1.3" fill="#ee9b91" stroke="#a34658" stroke-width=".8"/><path d="M10 7.5h4V21h-4z" fill="#f6d57f"/><path d="M12 7.5C8 7.5 5.3 5.9 6.8 3.9 8.3 1.9 11 5 12 7.5Zm0 0c4 0 6.7-1.6 5.2-3.6C15.7 1.9 13 5 12 7.5Z" stroke="#c79538" stroke-width="1.6" stroke-linejoin="round"/><path d="M5.3 9h13.4" stroke="#fff" stroke-opacity=".35" stroke-linecap="round"/></svg>`,
};
for(const el of document.querySelectorAll('[data-entry]'))el.innerHTML=ENTRY_ICONS[el.dataset.entry];

/* ---------- market: the shelf resets every five minutes ---------- */
const dayKey=(d=new Date())=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const SHELF_INTERVAL=5*60*1000;
const shelfSlot=now=>Math.floor(now/SHELF_INTERVAL);
const slotKey=now=>'5m#'+shelfSlot(now);
const SHELF_WEIGHTS=[[30,'normal'],[12,'blue'],[6,'purple'],[2,'gold']];
// The kinds a shelf tier draws from, uniformly; the work packs fill as many slots as the 28 country packs did, each
// slot any work with a pack (shelfPack).
const WORK_SLOTS=AnimePool.COUNTRY_KEYS.length,SHELF_WORK={normal:'work',blue:'workRare'};
function shelfKinds(shelf){
  const list=Object.keys(PACK_KINDS).filter(k=>PACK_KINDS[k].shelf===shelf&&!AnimePool.WORK_KINDS.has(k)&&packHasCards(k));
  if(SHELF_WORK[shelf]&&ANIME.workCandidates().length)for(let i=0;i<WORK_SLOTS;i++)list.push(SHELF_WORK[shelf]);
  return list;
}
// A shelf or chest pack of a kind, at its shelf's size; a work pack gets a work.
function shelfPack(kind,cat){
  const n=cat==='normal'?(Math.random()<.5?3:5):cat==='blue'?3:kind==='mega'?10:1;
  return AnimePool.WORK_KINDS.has(kind)?`${kind}:${n}:${pick(ANIME.workCandidates(),Math.random)}`:`${kind}:${n}`;
}
const SHELF_TIER={normal:0,blue:1,purple:2,gold:3};
const shelfOf=key=>packKind(key).shelf??'normal';
function rollShelf(){
  const offers=[],used=new Set(),seen=key=>key.replace(/:\d+/,''); // the kind (and work) without the card count
  for(let i=0;i<6;i++){
    const cat=weighted(SHELF_WEIGHTS,Math.random);
    const pool=shelfKinds(cat),unused=pool.filter(k=>AnimePool.WORK_KINDS.has(k)||!used.has(k));
    if(!pool.length){offers.push('base:'+(Math.random()<.5?3:5));continue;} // no pack of this tier has cards
    // Reuse a kind once this tier has run out of distinct packs; a work slot tries for a work not on the shelf yet.
    const kind=pick(unused.length?unused:pool,Math.random);
    let key=shelfPack(kind,cat);
    for(let tries=0;tries<5&&used.has(seen(key));tries++)key=shelfPack(kind,cat);
    used.add(seen(key));
    offers.push(key);
  }
  return offers;
}
// three 组合十连 for the 星辰 shop, picked again with each shelf
function rollShopWorks(){
  const list=ANIME.workCandidates();
  for(let i=list.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[list[i],list[j]]=[list[j],list[i]];}
  return list.slice(0,SHOP_WORKS);
}
function restock(market){
  market.offers=rollShelf();market.claimed=[];market.works=rollShopWorks();
}
function marketState(now=Date.now()){
  const slot=slotKey(now);
  const m=save.market??={slot:'',offers:[],claimed:[],works:[],goldClaimLevel:0,baseAt:0};
  if(m.slot!==slot||m.offers.length!==6){m.slot=slot;restock(m);storeSave();}
  else if(m.works?.length!==SHOP_WORKS){m.works=rollShopWorks();storeSave();}
  return m;
}
// Legacy saves claimed one gold pack per ten levels, so recover the last milestone earned.
function readGoldClaimLevel(m){
  if(Number.isSafeInteger(m.goldClaimLevel)&&m.goldClaimLevel>=0)return m.goldClaimLevel;
  return Number.isSafeInteger(m.goldClaims)&&m.goldClaims>=0?m.goldClaims*10:0;
}
function goldNeed(m){
  const last=m.goldClaimLevel??0;
  // Milestones are anchored at the start of each band. Old claims remain valid.
  if(last<10)return 10;
  if(last<100)return Math.min(100,20*(Math.floor(last/20)+1));
  if(last<250)return Math.min(250,100+30*(Math.floor((last-100)/30)+1));
  if(last<500)return Math.min(500,250+50*(Math.floor((last-250)/50)+1));
  return 500+100*(Math.floor((last-500)/100)+1);
}
const goldTaken=m=>save.level.lv<goldNeed(m);
// basic packs, taken again two minutes after each claim: 5, and more at higher levels (anime-economy.js baseGift)
const BASE_GIFT='base:1',BASE_CD=2*60*1000;
const baseLeft=m=>Math.max(0,(m.baseAt??0)+BASE_CD-Date.now());
function updateMarketDot(){
  const m=marketState(),free=(goldTaken(m)?0:1)+(baseLeft(m)?0:1)+m.offers.length-m.claimed.length,button=byId('marketButton');
  let badge=button.querySelector('.entry-badge');
  if(!badge){badge=document.createElement('i');badge.className='entry-badge';button.querySelector('.entry-icon').appendChild(badge);}
  badge.textContent=free;badge.hidden=!free;button.classList.toggle('nudge',free>0);
}
setInterval(()=>{if(screen==='home')updateMarketDot();},60000);
let marketTimer=0;
function tickMarket(){
  const now=Date.now(),m=marketState(now);
  if(byId('marketGrid').dataset.slot!==m.slot){renderMarket(m);return;}
  const shelfEnd=(shelfSlot(now)+1)*SHELF_INTERVAL;
  const pad=s=>[Math.floor(s/3600),Math.floor(s%3600/60),s%60].map(v=>String(v).padStart(2,'0')).join(':');
  byId('marketTimer').innerHTML=`货架重置 <b>${pad(Math.ceil((shelfEnd-now)/1000))}</b>`;
  const left=baseLeft(m),box=byId('baseOffer');
  if(box&&box.classList.contains('taken')!==(left>0))renderBaseOffer();
  else if(left)byId('baseTimer').innerHTML=`重置 <b>${pad(Math.ceil(left/1000))}</b>`;
}
const MARKET_FREE='goldFamous:1';
const FREE_CLAIM_LABEL='免费领取<i class="entry-badge" aria-hidden="true">1</i>';
function renderBaseOffer(){
  const left=baseLeft(marketState());let box=byId('baseOffer');
  if(!box){box=document.createElement('div');box.id='baseOffer';byId('marketFree').after(box);}
  const oldCanvas=box.querySelector('canvas');
  if(oldCanvas)unmountMiniPack(oldCanvas);
  box.className='offer free base'+(left?' taken':'');
  box.innerHTML=`<div class="offer-pack"><canvas data-mini="${BASE_GIFT}" aria-hidden="true"></canvas></div><div class="free-side"><div class="offer-name">${packKind(BASE_GIFT).name}<span> ×${E.baseGift(save.level.lv)}</span></div><p class="market-timer free-timer" id="baseTimer">${left?'':'&nbsp;'}</p><button type="button" class="claim" data-base ${left?'disabled':''}>${left?'已领取':FREE_CLAIM_LABEL}</button></div>`;
  mountMiniPack(box.querySelector('canvas'),BASE_GIFT,1.1,.05);
}
function renderMarket(state=marketState()){
  const gold=goldTaken(state),free=byId('marketFree'),grid=byId('marketGrid');
  free.querySelectorAll('canvas').forEach(unmountMiniPack);
  grid.querySelectorAll('canvas').forEach(unmountMiniPack);
  free.innerHTML=`<div class="offer free famous-offer${gold?' locked':''}"><div class="offer-pack"><canvas data-mini="${MARKET_FREE}" aria-hidden="true"></canvas></div><div class="free-side"><div class="offer-name">${packKind(MARKET_FREE).name}</div><p class="market-timer free-timer" id="freeTimer">${goldNeed(state)}级可免费领取</p><button type="button" class="claim" data-free ${gold?'disabled':''}>${FREE_CLAIM_LABEL}</button></div></div>`;
  mountMiniPack(free.querySelector('canvas'),MARKET_FREE,.4,-.05);
  renderBaseOffer();
  grid.dataset.slot=state.slot;
  grid.innerHTML=state.offers.map((key,i)=>{
    const taken=state.claimed.includes(i),kind=packKind(key);
    return `<div class="offer shelf-${shelfOf(key)}${kind.famous?' famous-offer':''}${taken?' taken':''}" style="--i:${i}"><div class="offer-pack"><canvas data-mini="${key}" aria-hidden="true"></canvas></div><div class="offer-name">${kind.name}</div><button type="button" class="claim" data-claim="${i}" ${taken?'disabled':''}>${taken?'已领取':'领取'}</button></div>`;
  }).join('');
  grid.querySelectorAll('[data-mini]').forEach((c,i)=>mountMiniPack(c,c.dataset.mini,i*1.3,i%2?.06:-.06));
  renderShop(state);
  tickMarket();
  updateMarketDot();
}
/* ---------- 星辰 shop: duplicates turn into 星辰, which buy ten-pulls and cards (ROUND2 §3, §3.5) ----------
   随机十连 and the three rotating 组合十连 at 100, 自选组合十连 (any work ten-pull candidate) at 150, and 指定兑换: one
   card the player does not have, SR 150 / SSR 400 / UR 1,200. Cards bought with 星辰 give no exp; a ten-pull still moves
   the pity counters, a card bought outright does not (anime-economy.js). */
const SHOP_RANDOM='base:10',shopWorkKey=w=>'work:10:'+w;
const price=cost=>`${STAR_ICON}${number(cost)}`;
function renderStardust(){
  const balance=save.stardust??0,text=number(balance);
  for(const el of document.querySelectorAll('[data-stardust]'))el.textContent=text;
  for(const button of document.querySelectorAll('[data-cost]'))button.disabled=balance<Number(button.dataset.cost);
}
// What another of a 星辰 shop pack costs right now (0 when the shop does not sell it): the random ten-pull, a work
// bought as 自选 at the 自选 price, a rotating work at 100 while it is still on the shelf.
function shopPackPrice(pack){
  if(pack===SHOP_RANDOM)return E.SHOP.random;
  if(!pack.startsWith('work:10:'))return 0;
  const w=Number(pack.slice(8));
  if(save.shopPicks?.includes(pack))return ANIME.isPickWork(w)?pickWorkCost(w):0;
  return (marketState().works??[]).includes(w)?E.SHOP.shelfWork:0;
}
const pickWorkCost=w=>E.pickWorkPrice(ANIME.workHasRare(w));
// Pays for a ten-pull and puts it with the player's packs. `picked`: bought as 自选 (再来十连 then charges that price).
function addShopPack(pack,cost,picked=save.shopPicks?.includes(pack)){
  save.stardust-=cost;save.packs[pack]=(save.packs[pack]??0)+1;
  save.trophy.n.exchange=(save.trophy.n.exchange??0)+1;
  if(pack.startsWith('work:10:')){
    save.shopPicks=(save.shopPicks??[]).filter(key=>key!==pack);
    if(picked)save.shopPicks.push(pack);
  }
}
const CHEVRON='<svg class="sp-go" viewBox="0 0 16 16" aria-hidden="true"><path d="m6 3 5 5-5 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const SHOP_ICONS={
  works:'<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="5" width="10" height="14" rx="1.8"/><path d="M16.5 7.5h2a1.5 1.5 0 0 1 1.5 1.5v8.5"/><circle cx="16.5" cy="15.5" r="3" fill="var(--panel)"/><path d="m18.7 17.7 2 2"/></svg>',
  cards:'<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="3.5" width="14" height="17" rx="2"/><path d="M12 7.2c.4 2.4 1.7 3.7 4.1 4.1-2.4.4-3.7 1.7-4.1 4.1-.4-2.4-1.7-3.7-4.1-4.1 2.4-.4 3.7-1.7 4.1-4.1Z" fill="currentColor" stroke="none"/></svg>',
};
function renderShop(state=marketState()){
  const shop=byId('marketShop');
  shop.querySelectorAll('canvas').forEach(unmountMiniPack);
  const offers=[[SHOP_RANDOM,'随机十连','random'],...(state.works??[]).map(w=>[shopWorkKey(w),packKind(shopWorkKey(w)).name.replace(/包$/,'')+'十连','work:'+w])];
  const cardPrices=[0,1,2,3,4].map(t=>`<span class="sp-tier"><span class="rarity ${RARITIES[t].key}">${RARITIES[t].key}</span>${number(E.cardPrice(t))}</span>`).join('');
  shop.innerHTML=`<div class="shop-head"><h3>星辰商店</h3><p class="shop-balance">${STAR_ICON}<b data-stardust></b></p></div><p class="shop-note">重复的卡会换成星辰。十连至少 1 张 SSR 或以上，星辰换来的卡不加经验</p>
    <div class="shop-grid">${offers.map(([key,name,id],i)=>`<div class="offer shop-offer${i?'':' shop-random'}" style="--i:${i}"><div class="offer-pack"><canvas data-mini="${key}" aria-hidden="true"></canvas></div><div class="offer-name" title="${safe(name)}">${safe(name)}</div><button type="button" class="claim" data-shop="${id}" data-cost="${E.SHOP.random}">${price(E.SHOP.random)} 兑换</button></div>`).join('')}</div>
    <div class="shop-picks">
      <button type="button" class="shop-pick" data-open="works" style="--i:4"><span class="sp-icon">${SHOP_ICONS.works}</span><span class="sp-text"><b>自选组合十连</b><small>任选一个组合，抽它的十张卡；只有 N、R 的组合 ${number(E.SHOP.pickWorkPlain)}</small></span><span class="sp-price">${price(E.SHOP.pickWork)}</span>${CHEVRON}</button>
      <button type="button" class="shop-pick" data-open="cards" style="--i:5"><span class="sp-icon">${SHOP_ICONS.cards}</span><span class="sp-text"><b>指定兑换</b><small class="sp-tiers">${cardPrices}</small></span>${CHEVRON}</button>
    </div>`;
  shop.querySelectorAll('[data-mini]').forEach((c,i)=>mountMiniPack(c,c.dataset.mini,i*1.1,i%2?.06:-.06));
  renderStardust();
}
/* ---------- 全开: every pack in hand opened at once ----------
   All packs but the name packs (they need a typed name) and the ten-card packs (bought with 星辰, opened as 十连) are
   drawn and settled pack by pack as if torn by hand: each its own draw against the pity counters as they stand then,
   星辰 for a duplicate, exp, level-ups and chests, the trophy counts; a level reached on one pack already raises the
   odds of the next. Chests that a level brings stay chests: the player opens them. Fee and limits: anime-economy.js
   allOpenPlan. The result is the summary grid (every card face up under the totals); the level-up window and the
   trophies wait for home. */
// var and function declarations: renderPile runs before this point while the page starts
var allButton=byId('allOpen'),ALL_TILES=60;
function allPacks(){return ownedPacks().filter(key=>!ANIME.isNamePack(key)&&packCards(key)<E.TEN&&!E.isStardustPack(key)&&shownCount(key)>0);}
function allTotal(){return allPacks().reduce((n,key)=>n+shownCount(key),0);}
function renderAllOpen(){if(allButton)allButton.hidden=allTotal()<2;}
function allReady(){return !opening&&!swapping&&!grip&&progress===0&&levelDialog.hidden&&screen==='home'&&!chestBusy&&allTotal()>=1;}
function allPlan(){return E.allOpenPlan(allTotal(),save.stardust??0,!save.allOpenUsed);}
allButton.addEventListener('click',event=>{
  event.stopPropagation();
  if(!allReady()||dialog.open)return;
  sfx('nav');
  const n=allTotal(),plan=allPlan(),free=!save.allOpenUsed,named=ownedPacks().some(key=>ANIME.isNamePack(key));
  const notes=[free?'第一次全开免费；之后每包 1 星辰，一次最多收 '+E.ALL_OPEN_CAP+' 星辰':'每包 1 星辰，一次最多收 '+E.ALL_OPEN_CAP+' 星辰','和手撕一样加经验、掉宝箱；宝箱留给你自己开'];
  if(n>E.ALL_OPEN_MAX)notes.push(`一次最多开 ${E.ALL_OPEN_MAX} 包，剩下的下次再开`);
  else if(plan.packs<n&&plan.packs>0)notes.unshift(`星辰只够开 ${number(plan.packs)} 包，剩下的留到下次`);
  if(!plan.packs)notes.unshift('星辰不够：每包 1 星辰');
  notes.push(named?'名字包要先输入名字、十连包要单独开，都不在里面':'名字包和十连包不在里面');
  const label=plan.cost?`花 ${number(plan.cost)} 星辰，开 ${number(plan.packs)} 包`:`免费开 ${number(plan.packs)} 包`;
  const go=plan.packs?`<div class="share-actions"><button type="button" class="claim" data-all-go>${label}</button></div>`:'';
  openDialog('全开',`<p class="gift-lead">能全开的包一共 ${number(n)} 包</p>${go}${notes.map(t=>`<p class="quick-note">${t}</p>`).join('')}`);
});
dialog.addEventListener('click',event=>{if(!event.target.closest('[data-all-go]'))return;dialog.close();startAllOpen();});
function startAllOpen(){
  const plan=allPlan();
  if(!allReady()||!plan.packs)return;
  dismissGuide();cancelTearFrame();tenChain=null;
  levelFrom??=levelShown.lv; // the level-up window shows the whole climb once the player is home
  const sum={title:'全开',packs:0,tiers:[0,0,0,0,0],fresh:[0,0,0,0,0],stardust:0,spent:plan.cost,lv:[save.level.lv,0],chests:save.chests??0};
  const cards=[],gains=[];
  for(const key of allPacks()){
    let left=Math.min(shownCount(key),plan.packs-sum.packs);
    if(left<=0)break;
    if(save.parked?.[key])delete save.parked[key]; // a parked pre-drawn pack is drawn again (no pity paid twice)
    for(;left>0;left--){
      let people;
      if(pending&&save.pending&&(save.pending.pack??BASE_PACK)===key){ // the pack already drawn (left half torn) comes first
        people=[pending,...(save.pending.rest??[]).map(card=>loadPerson(card.key))];
        pending=null;save.pending=null;
        if(people.length<packCards(key))people.push(...drawPack(key).slice(people.length));
      }else people=drawPackWithXr(key); // every 全开 pack rolls its own XR shot, like a hand-torn pack
      save.draws++;trophyDay();
      for(const who of people){
        const gain=collectCard(who);cards.push(who);gains.push(gain);
        sum.tiers[who.tier]++;if(!gain)sum.fresh[who.tier]++;sum.stardust+=gain;
      }
      trophyOnPack(key,people);
      if(E.packGivesExp(key))for(const who of people)gainExp(who.tier);
      if(!--save.packs[key])delete save.packs[key];
      sum.packs++;
    }
  }
  if(!sum.packs)return;
  save.stardust-=plan.cost;save.allOpenUsed=true;
  if(!save.packs[save.currentPack])save.currentPack=ownedPacks()[0]??BASE_PACK;
  sum.lv[1]=save.level.lv;sum.chests=(save.chests??0)-sum.chests;
  storeSave();counters();shownFromSave();renderLevel();syncCurrentPack();renderStardust();
  // the grid: every SR or better and the new cards, each card once, best first, at most ALL_TILES
  const seen=new Set(),picks=[];
  cards.forEach((p,i)=>{const key=personKey(p);if(seen.has(key)||p.tier<2&&gains[i])return;seen.add(key);picks.push(i);});
  picks.sort((a,b)=>cards[b].tier-cards[a].tier||a-b);
  const shown=picks.slice(0,ALL_TILES);
  sfx('charge');
  openTen(null,shown.map(i=>cards[i]),shown.map(i=>gains[i]),false,{...sum,more:picks.length-shown.length});
}
function allSumMarkup(s){
  const total=s.tiers.reduce((a,b)=>a+b,0);
  const tiers=[4,3,2,1,0].filter(t=>s.tiers[t]||t>=3).map(t=>`<span class="rs-tier"><span class="rarity ${RARITIES[t].key}">${RARITIES[t].key}</span><b>${number(s.tiers[t])}</b>${s.fresh[t]?`<i>新 ${number(s.fresh[t])}</i>`:''}</span>`).join('');
  const more=[s.spent?`花了 ${number(s.spent)} 星辰`:'免费',`重复的卡换回 ${number(s.stardust)} 星辰`];
  // levels and chests are shown by the level-up window at home, with the trophies' exp included
  return `<p class="rs-lead">开了 <b>${number(s.packs)}</b> 包 · ${number(total)} 张卡</p><div class="rs-tiers">${tiers}</div><p class="rs-more">${more.join(' · ')}</p>${s.more?`<p class="rs-note">另有 ${number(s.more)} 张新卡已收进图鉴</p>`:''}`;
}
function buyTenPull(button){
  const state=marketState(),id=button.dataset.shop;
  let key=SHOP_RANDOM;
  if(id.startsWith('work:')){
    const w=Number(id.slice(5));
    if(!state.works.includes(w)){renderShop(state);return;} // the shelf moved on while the button was showing
    key=shopWorkKey(w);
  }
  const cost=key===SHOP_RANDOM?E.SHOP.random:E.SHOP.shelfWork;
  if((save.stardust??0)<cost)return;
  addShopPack(key,cost,false);
  storeSave();sfx('claim');checkTrophies();
  const offer=animateMarketClaim(button,2);
  setTimeout(()=>offer.classList.remove('claiming'),520);
  renderStardust();updateMarketDot();
}

// ---- the two pickers (a dialog each): 自选组合十连 and 指定兑换 ----
const PICK_PAGE=24;
let picker=null; // {kind:'works'|'cards', query, tier (cards: null = every tier on sale), shown}
const searchKey=text=>String(text??'').normalize('NFKC').toLowerCase().replace(/[\s·・:：~～〜!！?？,，.。'"“”「」『』()（）\-]/g,'');
let workIndex=null,cardIndex=null;
function shopWorks(){ // every 自选 work (10+ cards), most popular first, with its tier counts
  return workIndex??=ANIME.pickWorks().map(w=>{
    const info=ANIME.workInfo(w),counts=ANIME.tierCounts(shopWorkKey(w));
    return {w,info,counts,top:ANIME.workTopCard(shopWorkKey(w)),text:searchKey(info.title)};
  });
}
// An SSR or UR on sale is a card the player has not met: it shows as a silhouette with only its work, and its name
// is not searchable, until it is bought (the purchase plays its reveal).
const veiled=tier=>tier>=3;
function shopCards(){ // every card on sale (every tier), most popular first
  return cardIndex??=ANIME.idsOfTiers([0,1,2,3,4]).map(id=>{
    const c=ANIME.card(id);
    return {id,tier:c.tier,text:(veiled(c.tier)?'':searchKey(c.name)+'\n'+searchKey(c.ja)+'\n')+searchKey(c.work)};
  });
}
const tierCountsMarkup=counts=>counts.map((n,t)=>n?`<span class="tier-count"><span class="rarity ${RARITIES[t].key}">${RARITIES[t].key}</span>${number(n)}</span>`:'').join('');
function openPicker(kind){
  picker={kind,query:'',tier:null,shown:PICK_PAGE};
  const tools=kind==='works'
    ?`<p class="pick-note">${number(shopWorks().length)} 个组合任选一个 · 十张里至少 1 张 SSR 或以上（组合里没有的话，给它最好的一档）</p>`
    :`<div class="pick-tiers" role="group" aria-label="稀有度">${[null,4,3,2,1,0].map(t=>`<button type="button" data-pick-tier="${t??''}" aria-pressed="${t===null}">${t===null?'全部':`<span class="rarity ${RARITIES[t].key}">${RARITIES[t].key}</span>${number(E.cardPrice(t))}`}</button>`).join('')}</div>`;
  openDialog(kind==='works'?'自选组合十连':'指定兑换',`<div class="pick-tools"><div class="pick-search-row"><input type="search" class="gift-input pick-search" id="pickSearch" autocomplete="off" spellcheck="false" placeholder="${kind==='works'?'搜索组合名':'搜索组合或爱豆'}" aria-label="搜索"><span class="pick-balance" aria-label="星辰余额">${STAR_ICON}<b data-stardust></b></span></div>${tools}<p class="pick-count" id="pickCount" aria-live="polite"></p></div><div class="${kind==='works'?'pick-works':'pick-cards'}" id="pickList"></div><button type="button" class="pick-more" id="pickMore" hidden>显示更多</button>`);
  byId('dialog').classList.add('picker');
  renderPicker();
}
function pickerMatches(){
  const q=searchKey(picker.query);
  if(picker.kind==='works')return shopWorks().filter(row=>!q||row.text.includes(q));
  const owned=new Set(save.keys);
  return shopCards().filter(row=>!owned.has(String(row.id))&&(picker.tier===null||row.tier===picker.tier)&&(!q||row.text.includes(q)));
}
function renderPicker(append=false){
  if(!picker||!dialog.open)return;
  const list=byId('pickList');if(!list)return;
  const rows=pickerMatches(),from=append?list.children.length:0,page=rows.slice(from,picker.shown);
  let html;
  if(picker.kind==='works'){
    html=page.map(({w,info,counts,top})=>{
      const p=top?loadPerson(top):null,meta=[info.mediaName,info.year].filter(Boolean).join(' · ');
      return `<div class="pick-work">${p?`<span class="pick-thumb">${cardArt(p,[120,160],true)}</span>`:''}<div class="pw-main"><b class="pw-title">${safe(info.title)}</b><span class="pw-meta">${meta?safe(meta)+' · ':''}<span class="pw-size">共 ${number(info.size)} 张</span></span><span class="pw-tiers">${tierCountsMarkup(counts)}</span></div><button type="button" class="claim pick-buy" data-pick="${w}" data-cost="${pickWorkCost(w)}" aria-label="${safe(info.title)}，${pickWorkCost(w)} 星辰">${price(pickWorkCost(w))}</button></div>`;
    }).join('');
    byId('pickCount').textContent=picker.query?`找到 ${number(rows.length)} 个组合`:'';
  }else{
    html=page.map(({id})=>{
      const p=loadPerson(id),grade=RARITIES[p.tier].key,cost=E.cardPrice(p.tier);
      if(veiled(p.tier))return `<div class="pick-card rarity-frame ${grade}"><span class="pick-thumb pick-veiled">${cardArt(p,[180,240],true)}<span class="pv-mark" aria-hidden="true">?</span><span class="rarity ${grade}">${grade}</span></span><b class="pc-name">???</b><small class="pc-work" title="${safe(p.anime.work)}">${safe(p.anime.work)}</small><button type="button" class="claim pick-buy" data-buy="${id}" data-cost="${cost}" aria-label="兑换《${safe(p.anime.work)}》的一张 ${grade}，${cost} 星辰">${price(cost)}</button></div>`;
      return `<div class="pick-card rarity-frame ${grade}"><span class="pick-thumb">${cardArt(p,[180,240],true)}<span class="rarity ${grade}">${grade}</span></span><b class="pc-name" title="${safe(p.name)}">${safe(p.name)}</b><small class="pc-work" title="${safe(p.anime.work)}">${safe(p.anime.work)}</small><button type="button" class="claim pick-buy" data-buy="${id}" data-cost="${cost}" aria-label="兑换 ${safe(p.name)}，${cost} 星辰">${price(cost)}</button></div>`;
    }).join('');
    byId('pickCount').textContent=rows.length?`${number(rows.length)} 张未拥有`:'';
  }
  if(!rows.length)html=`<p class="empty pick-empty">${picker.kind==='works'?'没有找到组合':picker.query?'没有找到未拥有的卡':'这一档的卡都已拥有'}</p>`;
  if(append)list.insertAdjacentHTML('beforeend',html);else{list.innerHTML=html;}
  mountArt(list);
  byId('pickMore').hidden=rows.length<=picker.shown;
  renderStardust();
}
// 自选组合十连: pay, put the pack in front and tear it at once, so the ten-pull show plays straight away
function buyPickedWork(w){
  const pack=shopWorkKey(w),cost=pickWorkCost(w);
  if(!ANIME.isPickWork(w)||(save.stardust??0)<cost)return;
  addShopPack(pack,cost,true);
  save.currentPack=pack;storeSave();sfx('claim');
  picker=null;dialog.close();
  prepareNext();checkTrophies();
  tenChain=pack;setTimeout(tenChainGo,200);
}
// 指定兑换: the first tap arms the button, the second buys; then the card's own single reveal plays
function buyCard(button){
  const id=button.dataset.buy,p=loadPerson(id),key=personKey(p);
  const deal=E.cardDeal({tier:p.tier,owned:save.keys.includes(key),balance:save.stardust??0});
  if(!deal.ok){renderPicker();return;}
  if(!button.classList.contains('armed')){
    for(const other of byId('pickList').querySelectorAll('.armed')){other.classList.remove('armed');other.innerHTML=price(Number(other.dataset.cost));}
    button.classList.add('armed');button.textContent='确认兑换';sfx('tick');return;
  }
  save.stardust-=deal.cost;
  E.collect(save,key,p.tier,{draw:false}); // not a draw: the pity counters stay; no exp
  (save.bought??=[]).push(key);
  storeSave();counters();sfx('claim');
  picker=null;dialog.close();
  revealQueue=[];revealGains=[];
  renderPerson(p,'shop',true);
}
function backToShop(){ // from a card bought outright, back to the shop where the player was
  endCeremony();renderCardStack(0);openMarket();
}
dialog.addEventListener('click',event=>{
  if(!picker)return;
  const tier=event.target.closest('[data-pick-tier]');
  if(tier){
    picker.tier=tier.dataset.pickTier===''?null:Number(tier.dataset.pickTier);picker.shown=PICK_PAGE;
    for(const b of byId('dialogBody').querySelectorAll('[data-pick-tier]'))b.setAttribute('aria-pressed',String(b===tier));
    sfx('tick');renderPicker();byId('pickList').scrollIntoView?.({block:'nearest'});return;
  }
  if(event.target.closest('#pickMore')){picker.shown+=PICK_PAGE;sfx('tick');renderPicker(true);return;}
  const pick=event.target.closest('[data-pick]');
  if(pick&&!pick.disabled){buyPickedWork(Number(pick.dataset.pick));return;}
  const buy=event.target.closest('[data-buy]');
  if(buy&&!buy.disabled)buyCard(buy);
});
dialog.addEventListener('input',event=>{
  if(!picker||event.target.id!=='pickSearch')return;
  picker.query=event.target.value;picker.shown=PICK_PAGE;renderPicker();
});
dialog.addEventListener('close',()=>{picker=null;dialog.classList.remove('picker');});
function animateMarketClaim(button,tier){
  const offer=button.closest('.offer');
  offer.classList.add('claiming');
  const r=offer.querySelector('.offer-pack').getBoundingClientRect();
  floatDots(r.x+r.width/2,r.y+r.height/2,tier,26,r.width*.4);
  return offer;
}
function claimGoldPack(button,state){
  if(goldTaken(state))return;
  state.goldClaimLevel=goldNeed(state);
  save.packs[MARKET_FREE]=(save.packs[MARKET_FREE]??0)+1;
  storeSave();sfx('claim');trophyBump('market');
  const offer=animateMarketClaim(button,SHELF_TIER.gold);
  button.disabled=true;
  byId('freeTimer').textContent=goldNeed(state)+'级可免费领取';
  setTimeout(()=>{
    offer.classList.remove('claiming');
    const locked=goldTaken(state);
    offer.classList.toggle('locked',locked);
    button.disabled=locked;
  },520);
  updateMarketDot();
}
function showMarket(){
  if(opening||chestBusy||screen==='market')return;
  sfx('nav');openMarket();
}
function openMarket(){
  renderMarket();show('market');
  clearInterval(marketTimer);marketTimer=setInterval(()=>{if(screen==='market')tickMarket();else clearInterval(marketTimer);},1000);
}
byId('marketButton').addEventListener('click',showMarket);
byId('marketView').addEventListener('click',event=>{
  const button=event.target.closest('[data-claim],[data-free],[data-base],[data-shop],[data-open]');
  if(!button||button.disabled)return;
  if('shop' in button.dataset){buyTenPull(button);return;}
  if('open' in button.dataset){openPicker(button.dataset.open);return;}
  const state=marketState();
  if('free' in button.dataset){claimGoldPack(button,state);return;}
  if('base' in button.dataset){
    if(baseLeft(state))return;
    state.baseAt=Date.now();save.packs[BASE_GIFT]=(save.packs[BASE_GIFT]??0)+E.baseGift(save.level.lv);
    storeSave();sfx('claim');trophyBump('market');
    const offer=animateMarketClaim(button,0);
    button.disabled=true;button.textContent='已领取';
    setTimeout(()=>{offer.classList.add('taken');tickMarket();},520);
    updateMarketDot();return;
  }
  // The button may still represent the old shelf if a timer was delayed in the background.
  if(button.closest('#marketGrid').dataset.slot!==state.slot){renderMarket(state);return;}
  const i=Number(button.dataset.claim),key=state.offers[i];
  if(!key||state.claimed.includes(i))return;
  state.claimed.push(i);
  const k=key.split(':')[0];
  // Remember claimed name packs for saves carried back to the ad-supported build.
  if((k==='past'||k==='namesake')&&!save.freeUsed.includes(k))save.freeUsed.push(k);
  save.packs[key]=(save.packs[key]??0)+1;
  storeSave();sfx('claim');trophyBump('market');
  const offer=animateMarketClaim(button,SHELF_TIER[shelfOf(key)]??0);
  button.disabled=true;button.textContent='已领取';setTimeout(()=>offer.classList.add('taken'),520);
  updateMarketDot();
});

/* ---------- pack tray: the other packs wait in a shallow groove under the pack ---------- */
const tray=byId('tray'),trayWrap=byId('trayWrap');
tray.addEventListener('scroll',trayEdges,{passive:true});
addEventListener('resize',trayEdges);
tray.addEventListener('wheel',event=>{
  if(tray.scrollWidth<=tray.clientWidth+1||Math.abs(event.deltaX)>=Math.abs(event.deltaY))return;
  event.preventDefault();
  tray.scrollBy({left:event.deltaY*(event.deltaMode===1?16:1)});
},{passive:false});
{
  let drag=null;
  tray.addEventListener('pointerdown',event=>{
    if(event.pointerType!=='mouse'||event.button!==0||tray.scrollWidth<=tray.clientWidth+1)return;
    drag={x:event.clientX,left:tray.scrollLeft,moved:false};
  });
  addEventListener('pointermove',event=>{
    if(!drag)return;
    const dx=event.clientX-drag.x;
    if(!drag.moved&&Math.abs(dx)<6)return;
    drag.moved=true;tray.classList.add('dragging');tray.scrollLeft=drag.left-dx;
  });
  addEventListener('pointerup',()=>{
    if(!drag)return;
    if(drag.moved){ // a drag is not a pick: the click it ends with is swallowed
      const block=event=>{event.stopPropagation();event.preventDefault();};
      tray.addEventListener('click',block,{capture:true});setTimeout(()=>tray.removeEventListener('click',block,{capture:true}),0);
    }
    tray.classList.remove('dragging');drag=null;
  });
}
var chestIncoming={}; // packs out of a chest that are still in the air
const shownCount=key=>Math.max(0,(save.packs[key]??0)-(chestIncoming[key]??0));
const packCountLabel=key=>'×'+shownCount(key);
function ownedPacks(){const keys=Object.keys(save.packs).filter(key=>save.packs[key]>0);return keys.includes('base:1')?['base:1',...keys.filter(k=>k!=='base:1')]:keys;}
const hasPack=()=>save.packs[save.currentPack]>0;
function renderTray(){
  const others=ownedPacks().filter(key=>key!==save.currentPack),wanted=new Set(others);
  const existing=new Map([...tray.children].map(slot=>[slot.dataset.pack,slot]));
  let added=false;
  trayWrap.hidden=false;trayWrap.classList.toggle('tray-none',!others.length);
  // A removed pack is the only canvas we discard. Existing canvases keep their GPU-rendered pixels.
  for(const [key,slot] of existing){if(wanted.has(key))continue;
    const canvas=slot.querySelector('canvas');unmountMiniPack(canvas);slot.remove();existing.delete(key);
  }
  for(let i=0;i<others.length;i++){
    const key=others[i];let slot=existing.get(key);
    if(!slot){
      slot=document.createElement('button');slot.type='button';slot.className='tray-pack tray-new';slot.setAttribute('role','listitem');slot.dataset.pack=key;
      slot.setAttribute('aria-label',packKind(key).name+' '+packCards(key)+'张');
      slot.innerHTML=`<span class="tray-art"><canvas data-mini="${key}" aria-hidden="true"></canvas></span><b class="tray-count"></b>`;
      // Existing slots never restart their entrance. New ones keep the original animation.
      slot.addEventListener('animationend',e=>{if(e.target===slot&&e.animationName==='tray-pack-in')slot.classList.remove('tray-new');});
      slot.addEventListener('animationend',e=>{if(e.target===slot&&e.animationName==='tray-landed')slot.classList.remove('landed');});
      tray.insertBefore(slot,tray.children[i]||null);
      mountMiniPack(slot.querySelector('canvas'),key,i*1.7,i%2?.07:-.07);added=true;
    }else if(tray.children[i]!==slot){tray.insertBefore(slot,tray.children[i]||null);}
    if(slot.style.getPropertyValue('--i')!==String(i))slot.style.setProperty('--i',i);
    const count=slot.querySelector('.tray-count'),label=packCountLabel(key),visibility=shownCount(key)?'':'hidden';
    if(count.textContent!==label)count.textContent=label;
    if(slot.style.visibility!==visibility)slot.style.visibility=visibility;
  }
  // No warming/texture upload/thumbnail reconstruction just because the player returns home.
  if(added)warmPackLabels(ownedPacks());
  renderPile();kickMini();
}
// how many of the floating pack are left, shown beside it
function renderPile(){
  const key=save.currentPack,total=shownCount(key),chip=byId('pileCount');
  chip.hidden=false;if(chip.textContent!=='×'+total)chip.textContent='×'+total;stage.classList.toggle('no-packs',total<1);
  renderTenMode();renderBaseTen();renderAllOpen();trayEdges();
}
// The tray scrolls sideways. Touch scrolls it natively; on a computer the mouse wheel turns into a sideways scroll and
// the mouse can drag it. A soft fade at an edge shows there is more that way.
function trayEdges(){
  const max=tray.scrollWidth-tray.clientWidth;
  trayWrap.classList.toggle('more-left',max>1&&tray.scrollLeft>2);
  trayWrap.classList.toggle('more-right',max>1&&tray.scrollLeft<max-2);
}
function syncCurrentPack(){
  if(!save.packs[save.currentPack]){const next=ownedPacks()[0]??'base:1';if(next!==save.currentPack){save.currentPack=next;storeSave();}} // the next pack in the tray takes the empty spot
  if(pack3d.packKey!==save.currentPack){pack3d.packKey=save.currentPack;paintPackTextures();wakePack();}
  renderTray();
}
let swapping=false;
tray.addEventListener('click',event=>{
  const item=event.target.closest('[data-pack]');
  if(!item||swapping||opening||grip||progress>0)return;
  const key=item.dataset.pack,old=save.currentPack,trayCanvas=item.querySelector('canvas');
  swapping=true;sfx('flip');
  try{
  const fromMini=[...miniPack.items].find(m=>m.canvas===trayCanvas)||{phase:0,roll:0},trayRect=trayCanvas.getBoundingClientRect();
  // state changes now; the pictures follow when the flight lands
  save.currentPack=key;storeSave();
  if(pending){parkPending();storeSave();}
  const reveal=()=>{stage.classList.remove('swapping');trayCanvas.style.visibility='';swapping=false;};
  // the clicked slot becomes the outgoing pack, in place, so nothing else in the tray moves
  item.dataset.pack=old;trayCanvas.dataset.mini=old;
  item.querySelector('.tray-count').textContent=packCountLabel(old);
  item.setAttribute('aria-label',packKind(old).name+' '+packCards(old)+'张');
  if(fromMini.canvas){fromMini.key=old;fromMini.drawnAt=null;kickMini();}
  pack3d.packKey=key;paintPackTextures();wakePack();renderPile();
  const toMini=fromMini;
  const ok=!motion.matches&&pack3d.ok&&runPackSwap({outKey:old,inKey:key,bigCanvas:pack3d.canvas,trayCanvas,trayRect,fromMini:{...fromMini},toMini,
    onStart:()=>{stage.classList.add('swapping');trayCanvas.style.visibility='hidden';},onEnd:reveal});
  if(!ok)reveal();
  }catch(e){console.warn('Pack selection interrupted',e);swap3d.finish?.();swapping=false;stage.classList.remove('swapping');trayCanvas.style.visibility='';try{syncCurrentPack();}catch{}}
});
syncCurrentPack();updateMarketDot();

/* ---------- sharing: a card becomes a sealed code, and a picture that carries the same code ---------- */
const giftSeal=(()=>{
  const M=0xffffffff,mul=Math.imul,rot=(x,r)=>(x<<r|x>>>32-r)>>>0;
  // key material is rebuilt at runtime from scattered pieces (84, 44 and 6 are the original's pixel-portrait size and attribute count)
  const seed=[0x3c6ef372^84*0x01000193,0xa54ff53a+44,(TOTAL%4294967291)>>>0,0x510e527f^6<<19,0x9b05688c-RARITIES.length*40503,0x1f83d9ab^0x616e696d]; // the last word is salted ('anim') so codes differ from the original's
  const mix=(x,k)=>{x=(x^k)>>>0;x=mul(x^x>>>16,0x85ebca6b)>>>0;x=mul(x^x>>>13,0xc2b2ae35)>>>0;return (x^x>>>16)>>>0;};
  const keys=[];{let a=seed[0],b=seed[1];for(let i=0;i<40;i++){a=mix(a+seed[i%6]>>>0,b^i*0x9e3779b9);b=rot(mix(b^seed[(i+3)%6],a),7);keys.push((a^b)>>>0);}}
  const round=(x,i)=>mix(mix(x,keys[i])+rot(x,i%13+3)>>>0,keys[i+16]);
  const crypt=(hi,lo,back)=>{for(let n=0;n<16;n++){const i=back?15-n:n;if(back){const t=hi;hi=(lo^round(hi,i))>>>0;lo=t;}else{const t=lo;lo=(hi^round(lo,i))>>>0;hi=t;}}return [hi,lo];};
  const tag=(hi,lo)=>{let a=keys[32],b=keys[33],c=keys[34];for(let i=0;i<5;i++){a=mix(a+hi>>>0,keys[35+i]);b=mix(b^lo,a);c=mix(c+rot(a,11)>>>0,b);hi=rot(hi,9)^c;lo=(lo+b)>>>0;}return [a^c,b];};
  const mask=(t0,t1)=>[mix(t0,keys[20]^t1),mix(t1,keys[21]+t0>>>0)];
  const ALPHA='23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  // 125 bits: 64 of sealed card, 61 of proof
  function encode(id,age,wish){
    const v=BigInt(id-1)|BigInt(age)<<37n|BigInt(wish)<<48n|6n<<61n;
    let [hi,lo]=crypt(Number(v>>32n),Number(v&0xffffffffn),false);
    let [t0,t1]=tag(hi,lo);t0=(t0&0x1fffffff)>>>0;
    const [m0,m1]=mask(t0,t1);hi=(hi^m0)>>>0;lo=(lo^m1)>>>0;
    let all=BigInt(hi)<<93n|BigInt(lo)<<61n|BigInt(t0)<<32n|BigInt(t1),out='';
    for(let i=0;i<25;i++){out=ALPHA[Number(all&31n)]+out;all>>=5n;}
    return out.replace(/(.{5})(?=.)/g,'$1-');
  }
  function decode(text){
    const clean=String(text).toUpperCase().replace(/O/g,'0').replace(/[^0-9A-Z]/g,'').replace(/0/g,'Q').replace(/1/g,'J').replace(/I/g,'J');
    if(clean.length!==25)return null;
    let all=0n;for(const ch of clean){const k=ALPHA.indexOf(ch);if(k<0)return null;all=all<<5n|BigInt(k);}
    const t1=Number(all&0xffffffffn),t0=Number(all>>32n&0x1fffffffn);let lo=Number(all>>61n&0xffffffffn),hi=Number(all>>93n&0xffffffffn);
    const [m0,m1]=mask(t0,t1);hi=(hi^m0)>>>0;lo=(lo^m1)>>>0;
    const [c0,c1]=tag(hi,lo);if((c0&0x1fffffff)>>>0!==t0||c1>>>0!==t1)return null;
    const [ph,pl]=crypt(hi,lo,true),v=BigInt(ph)<<32n|BigInt(pl);
    if(v>>61n!==6n)return null;
    const id=Number(v&(1n<<37n)-1n)+1,age=Number(v>>37n&2047n),wish=Number(v>>48n&8191n);
    if(!ANIME.has(id)||age!==0||wish!==0)return null;
    return {id,age,wish};
  }
  const bits=code=>{let all=0n;for(const ch of code.replace(/-/g,''))all=all<<5n|BigInt(ALPHA.indexOf(ch));const out=[];for(let i=124;i>=0;i--)out.push(Number(all>>BigInt(i)&1n));return out;};
  const fromBits=list=>{let all=0n;for(const b of list)all=all<<1n|BigInt(b);let out='';for(let i=0;i<25;i++){out=ALPHA[Number(all&31n)]+out;all>>=5n;}return out;};
  return {encode,decode,bits,fromBits};
})();
const isGifted=key=>(save.gifted??[]).includes(key);
// ---- the picture: card art, name, the code, and a 12x12 mark that holds the code's bits ----
const GIFT_W=600,GIFT_H=800,MARK={x:186,y:470,cell:19,n:12};
function giftPicture(person,code,displayName=nameOf(person),picture=null){
  const c=document.createElement('canvas');c.width=GIFT_W;c.height=GIFT_H;const g=c.getContext('2d');
  const tier=person.tier,F='system-ui,-apple-system,"PingFang SC","Noto Sans CJK SC",sans-serif';
  const TINT=[['#eef1f6','#c7cfdc','#5d6678'],['#8cc4ff','#2f6fe0','#163f99'],['#d2b0ff','#7a3fe0','#3f1a8f'],['#ffe08a','#f39a1c','#9a4e05'],null][tier];
  let bg;
  if(TINT){bg=g.createLinearGradient(0,0,GIFT_W*.4,GIFT_H);bg.addColorStop(0,TINT[0]);bg.addColorStop(1,TINT[1]);}
  else{bg=g.createLinearGradient(0,0,GIFT_W,GIFT_H);['#ff4f8b','#ffa02e','#ffe03a','#3ddc97','#38a8ff','#a35cff','#ff4f8b'].forEach((c,i,a)=>bg.addColorStop(i/(a.length-1),c));}
  g.fillStyle=bg;g.fillRect(0,0,GIFT_W,GIFT_H);
  if(tier>0){ // diagonal sheen bands so the rarity reads at a glance
    g.save();g.globalAlpha=tier===4?.28:.18;g.fillStyle='#ffffff';
    for(let i=-3;i<8;i++){g.beginPath();const x=i*120;g.moveTo(x,0);g.lineTo(x+46,0);g.lineTo(x+46-260,GIFT_H);g.lineTo(x-260,GIFT_H);g.closePath();g.fill();}
    g.restore();
  }
  const dark=TINT?TINT[2]:'#2a1450',light=tier>0;
  g.fillStyle=dark;g.fillRect(0,0,GIFT_W,14);g.fillRect(0,GIFT_H-14,GIFT_W,14);
  // the card's picture (cover, focused near the top), or its painted placeholder
  g.fillStyle='#ffffff';g.fillRect(40,36,520,280);
  {const art=document.createElement('canvas');art.width=504;art.height=264;AnimeFace.paintPlaceholder(art,person.anime);g.drawImage(art,48,44);
   if(picture){const w=picture.naturalWidth,h=picture.naturalHeight,k=Math.max(504/w,264/h),sw=504/k,sh=264/k;
     g.drawImage(picture,(w-sw)/2,Math.max(0,(h-sh)*.15),sw,sh,48,44,504,264);}}
  g.strokeStyle=dark;g.lineWidth=4;g.strokeRect(46,42,508,268);
  g.textAlign='center';g.textBaseline='middle';
  g.shadowColor=light?'#00000055':'transparent';g.shadowBlur=light?6:0;g.shadowOffsetY=light?2:0;
  g.fillStyle=light?'#ffffff':'#231c3a';
  // a long name gets a smaller font, then is cut with an ellipsis, so it never squeezes past reading
  let nameSize=40,shown=displayName;
  for(;nameSize>28;nameSize-=2){g.font=`800 ${nameSize}px ${F}`;if(g.measureText(shown).width<=500)break;}
  g.font=`800 ${nameSize}px ${F}`;
  if(g.measureText(shown).width>500){const chars=[...shown];while(chars.length>1&&g.measureText(chars.join('')+'…').width>500)chars.pop();shown=chars.join('')+'…';}
  g.fillText(shown,GIFT_W/2,358,500);
  g.font=`900 30px ${F}`;g.fillText(`${RARITIES[tier].key} · ${person.score}`,GIFT_W/2,408);
  g.shadowColor='transparent';g.shadowBlur=0;g.shadowOffsetY=0;
  // the mark: a dark frame, then bits (dark = 1)
  const {x,y,cell,n}=MARK,size=cell*n;
  g.fillStyle='#ffffff';g.fillRect(x-cell*2,y-cell*2,size+cell*4,size+cell*4);
  g.fillStyle='#000000';g.fillRect(x-cell,y-cell,size+cell*2,size+cell*2);
  g.fillStyle='#ffffff';g.fillRect(x,y,size,size);
  const data=giftSeal.bits(code);g.fillStyle='#000000';
  for(let i=0;i<n*n;i++){const bit=i<125?data[i]:(i%2);if(bit)g.fillRect(x+i%n*cell,y+Math.floor(i/n)*cell,cell,cell);}
  g.fillStyle=light?'#ffffff':'#231c3a';g.font='700 21px ui-monospace,Menlo,Consolas,monospace';g.fillText(code,GIFT_W/2,748);
  return c;
}
// Finds the mark anywhere in a picture (the saved image, a screenshot, a cropped or recompressed copy) and reads its bits.
function readGiftPicture(image){
  const w0=image.naturalWidth||image.width,h0=image.naturalHeight||image.height;if(!w0||!h0)return null;
  for(const limit of [1400,2400,800]){
    const k=Math.min(1,limit/Math.max(w0,h0)),w=Math.round(w0*k),h=Math.round(h0*k);
    const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d',{willReadFrequently:true});
    g.drawImage(image,0,0,w,h);
    const px=g.getImageData(0,0,w,h).data,lum=new Uint8Array(w*h),seen=new Uint8Array(w*h);
    for(let i=0;i<w*h;i++)lum[i]=px[i*4]*.3+px[i*4+1]*.59+px[i*4+2]*.11;
    const stack=new Int32Array(w*h);
    for(let start=0;start<w*h;start++){
      if(seen[start]||lum[start]>=70)continue;
      let top=0,x0=w,x1=0,y0=h,y1=0,count=0;stack[top++]=start;seen[start]=1;
      while(top){const p=stack[--top],x=p%w,y=(p-x)/w;count++;if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;
        if(x>0&&!seen[p-1]&&lum[p-1]<70){seen[p-1]=1;stack[top++]=p-1;}if(x<w-1&&!seen[p+1]&&lum[p+1]<70){seen[p+1]=1;stack[top++]=p+1;}
        if(y>0&&!seen[p-w]&&lum[p-w]<70){seen[p-w]=1;stack[top++]=p-w;}if(y<h-1&&!seen[p+w]&&lum[p+w]<70){seen[p+w]=1;stack[top++]=p+w;}}
      const bw=x1-x0+1,bh=y1-y0+1;
      if(bw<56||Math.abs(bw-bh)>bw*.06||count<bw*bh*.2)continue;
      // a dark frame one cell thick around 12x12 cells
      const cw=bw/14,ch=bh/14,at=(cx,cy)=>{let s=0,n=0;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const X=Math.round(cx+dx*cw*.18),Y=Math.round(cy+dy*ch*.18);if(X>=0&&Y>=0&&X<w&&Y<h){s+=lum[Y*w+X];n++;}}return n?s/n:255;};
      let ring=0;for(let i=0;i<14;i++){ring+=at(x0+(i+.5)*cw,y0+ch/2)<110;ring+=at(x0+(i+.5)*cw,y1+1-ch/2)<110;ring+=at(x0+cw/2,y0+(i+.5)*ch)<110;ring+=at(x1+1-cw/2,y0+(i+.5)*ch)<110;}
      if(ring<52)continue;
      const list=[];for(let i=0;i<125;i++)list.push(at(x0+(1.5+i%12)*cw,y0+(1.5+Math.floor(i/12))*ch)<128?1:0);
      const code=giftSeal.fromBits(list);
      if(giftSeal.decode(code))return code;
    }
  }
  return null;
}
// ---- share ----
const shareButton=byId('shareButton');
shareButton.innerHTML=`<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8.5" y="3.5" width="11" height="15" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M5.5 7.5v11a2 2 0 0 0 2 2h8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg><span>分享</span>`;
let sharePicture=null;
shareButton.addEventListener('click',async()=>{
  if(!viewed)return;
  const key=personKey(viewed),person=viewed;
  if(isGifted(key)){openDialog('分享','<p>只能分享自己打开卡包获得的卡片</p>');return;}
  const code=giftSeal.encode(person.id,0,0);
  sharePicture=giftPicture(person,code,person.name,await AnimeFace.image(person.id));
  if(viewed!==person)return;
  openDialog('分享',`<p class="share-sub">让其他人也拥有这张卡！</p><img class="share-picture" alt="" src="${sharePicture.toDataURL('image/png')}"><p class="share-code">${code}</p><div class="share-actions"><button type="button" class="claim" data-share="save">保存图片</button><button type="button" class="claim" data-share="copy" data-code="${code}">复制代码</button></div><p class="share-note">分享不会使你失去这张卡，其他人可以通过首页的礼物入口领取</p>`);
  trophyBump('shares');
});
async function copyText(text){
  try{await navigator.clipboard.writeText(text);return true;}catch{}
  const area=document.createElement('textarea');area.value=text;area.style.cssText='position:fixed;opacity:0';dialog.appendChild(area);area.select();
  let ok=false;try{ok=document.execCommand('copy');}catch{}area.remove();return ok;
}
// Inside Claude the page is sandboxed and may only save through the host; elsewhere the share sheet or a plain download works.
let hostDownloads=null;
try{window.claude?.use?.('downloads').then(d=>{hostDownloads=d;},()=>{});}catch{}
function savePicture(canvas,button){
  const failed=()=>{button.textContent='长按图片保存';};
  canvas.toBlob(async blob=>{
    if(hostDownloads){
      for(const data of [blob,canvas.toDataURL('image/png')]){try{await hostDownloads.save({filename:'card.png',data});return;}catch(e){if(/declin|cancel|abort/i.test(String(e?.code??e?.name??e?.message)))return;}}
    }
    const file=new File([blob],'card.png',{type:'image/png'});
    try{if(navigator.canShare?.({files:[file]})){await navigator.share({files:[file]});return;}}catch(e){if(e?.name==='AbortError')return;}
    if(hostDownloads||window.self!==window.top){failed();return;} // a sandboxed frame silently drops plain downloads
    try{const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='card.png';dialog.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),4000);}catch{failed();}
  },'image/png');
}
// ---- gift ----
const GIFT_DAILY_LIMIT=3;
const giftToday=()=>{const day=dayKey();if(save.giftDay?.day!==day)save.giftDay={day,count:0};return save.giftDay;};
const giftQuota=today=>`今日已领取 ${Math.min(today.count,GIFT_DAILY_LIMIT)} / ${GIFT_DAILY_LIMIT} 份礼物`;
let giftPending=null;
function openGift(){
  giftPending=null;
  openDialog('礼物',`<p class="gift-lead">领取其他人分享给你的卡！</p><textarea class="gift-input" id="giftInput" rows="2" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="粘贴代码"></textarea><div class="share-actions"><button type="button" class="claim" data-gift="photo">从相册导入</button><button type="button" class="claim" data-gift="claim">领取</button></div><p class="gift-quota" id="giftQuota">${giftQuota(giftToday())}</p><p class="gift-message" id="giftMessage" role="status"></p><input type="file" id="giftFile" accept="image/*" hidden>`);
}
async function redeemGift(text){
  const say=t=>{byId('giftMessage').textContent=t;};
  const today=giftToday();
  byId('giftQuota').textContent=giftQuota(today);
  if(today.count>=GIFT_DAILY_LIMIT){say('今日礼物已领完');return;}
  const card=giftSeal.decode(text);
  if(!card){say('无法识别');return;}
  const key=String(card.id);
  if(save.keys.includes(key)){say('已拥有这张卡');return;}
  const person=loadPerson(key),code=giftSeal.encode(card.id,0,0);
  giftPending={key,code};
  sfx('flip');
  const picture=await AnimeFace.image(card.id);
  if(giftPending?.code!==code||!dialog.open)return;
  openDialog('礼物',`<img class="share-picture" alt="" src="${giftPicture(person,code,person.name,picture).toDataURL('image/png')}"><div class="share-actions"><button type="button" class="claim" data-gift="confirm">确认领取</button></div><p class="gift-quota">${giftQuota(today)}</p><p class="gift-message" id="giftMessage" role="status"></p>`);
}
function confirmGift(button){
  const pending=giftPending;if(!pending||button.disabled)return;
  const today=giftToday();
  button.disabled=true;
  if(today.count>=GIFT_DAILY_LIMIT){byId('giftMessage').textContent='今日礼物已领完';return;}
  giftPending=null;
  const {key}=pending;
  if(save.keys.includes(key)){byId('giftMessage').textContent='已拥有这张卡';return;}
  const person=loadPerson(key);
  save.keys.push(key);
  (save.gifted??=[]).push(key);
  today.count++;save.trophy.n.gifts=(save.trophy.n.gifts??0)+1;addCharge([person.tier]);
  storeSave();counters();
  dialog.close();
  // the card arrives with the same rarity ceremony as a pack, minus the tearing; its exp flies in once the player is home
  revealQueue=[];renderPerson(loadPerson(key),'gift',true);
}
byId('giftButton').addEventListener('click',()=>{sfx('nav');openGift();});
dialog.addEventListener('click',event=>{
  const share=event.target.closest('[data-share]'),gift=event.target.closest('[data-gift]');
  if(share?.dataset.share==='copy')copyText(share.dataset.code).then(ok=>{share.textContent=ok?'已复制':'复制失败';});
  if(share?.dataset.share==='save'&&sharePicture)savePicture(sharePicture,share);
  if(gift?.dataset.gift==='claim')redeemGift(byId('giftInput').value);
  if(gift?.dataset.gift==='photo'){
    const today=giftToday();
    byId('giftQuota').textContent=giftQuota(today);
    if(today.count>=GIFT_DAILY_LIMIT){byId('giftMessage').textContent='今日礼物已领完';return;}
    byId('giftFile').click();
  }
  if(gift?.dataset.gift==='confirm')confirmGift(gift);
});
dialog.addEventListener('change',event=>{
  if(event.target.id!=='giftFile')return;
  const input=event.target,file=input.files?.[0];if(!file)return;
  const image=new Image(),url=URL.createObjectURL(file);
  input.value='';
  const active=()=>dialog.open&&byId('giftFile')===input;
  image.onload=()=>{
    URL.revokeObjectURL(url);
    if(!active())return;
    const code=readGiftPicture(image);
    if(code)redeemGift(code);else byId('giftMessage').textContent='无法识别';
  };
  image.onerror=()=>{URL.revokeObjectURL(url);if(active())byId('giftMessage').textContent='无法识别';};
  image.src=url;
});

/* ---------- level: cards and trophies charge a ten-cell bar; every level drops a chest and raises the odds ---------- */
const levelRow=byId('levelRow'),levelBar=byId('levelBar'),levelNum=byId('levelNum');
levelBar.innerHTML='<i></i>'.repeat(LEVEL_CELLS);
save.level.tints??=[];
const levelShown={lv:save.level.lv,charge:save.level.charge,tints:save.level.tints.slice()};
const EXP_NAMES=['普通卡','稀有卡','超稀有卡','SSR卡','UR卡'];
const EXP_BASE=[['#9aa6ba'],['#2f7bff'],['#8b4dff'],['#ff9412'],['#ff3d7f','#ff9f0a','#f5c400','#18c98f','#2f9bff','#a855f7']];
// every rarity flies in many shades of its own colour
const EXP_SHADES=EXP_BASE.map(list=>list.flatMap(c=>[mixHex(c,'#ffffff',.5),mixHex(c,'#ffffff',.25),c,c,mixHex(c,'#000000',.18),mixHex(c,'#000000',.34)]));
const EXP_FILL=['linear-gradient(180deg,#e6ebf3,#aab4c6)','linear-gradient(180deg,#8cc0ff,#2f6fe0)','linear-gradient(180deg,#c9a3ff,#7a3fe0)','linear-gradient(180deg,#ffd27a,#f08a12)','linear-gradient(90deg,#ff3d7f,#ff9f0a,#f5c400,#18c98f,#2f9bff,#a855f7)'];
let chargeQueue=[],chargeBusy=false,chargeEpoch=0,activeChargeItems=[];
let fastTrophyItems=[],fastTrophyRunning=false,trophyUpgradePending=false,trophyFlushTimer=0;
const cellTimers=new Map();
function clearTint(cell){clearTimeout(cellTimers.get(cell));cellTimers.delete(cell);cell.style.background='';cell.classList.remove('tint','ur');}
const paintCell=(cell,tier)=>{cell.classList.toggle('ur',tier===4);cell.style.background=tier===4?'':EXP_FILL[tier];}; // rainbow cells take the UR look from the stylesheet
// the market opens at level 2 and gifts at level 3
function renderDock(){
  let changed=!renderDock.ready;
  const shown=[['marketButton',2],['giftButton',3]].map(([id,need])=>{const el=byId(id),open=levelShown.lv>=need;if(el.hidden===open){changed=true;if(open&&renderDock.ready)el.classList.add('unlock');el.hidden=!open;}return open;});
  if(changed){document.querySelector('.home-entries').style.gridTemplateColumns=`repeat(${3+Number(shown[0])},1fr)`;renderDock.ready=true;
    if(typeof fitDock==='function')requestAnimationFrame(fitDock);}

}
// A level takes E.levelNeed(lv) exp; the bar's ten cells show the share filled. Exp is counted in units (a card gives
// LEVEL_CHARGE[tier]); `tints` keeps each unit's tier, and a cell takes the colour of the unit that completed it.
const litCells=(charge,lv)=>Math.min(LEVEL_CELLS,Math.floor(charge*LEVEL_CELLS/E.levelNeed(lv)));
const cellTint=(tints,i,lv)=>tints[Math.ceil((i+1)*E.levelNeed(lv)/LEVEL_CELLS)-1]??0;
const barFull=()=>levelShown.charge>=E.levelNeed(levelShown.lv);
// the cell the next exp flies to (the first, when the bar is full and about to empty)
const tipCell=()=>levelBar.children[barFull()?0:Math.min(LEVEL_CELLS-1,litCells(levelShown.charge,levelShown.lv))];
// the cell the last exp landed in
const lastCell=()=>levelBar.children[Math.max(0,litCells(levelShown.charge,levelShown.lv)-1)];
function renderLevel(){
  renderDock();renderChest();
  if(renderLevel.lastLv!==levelShown.lv){renderLevel.lastLv=levelShown.lv;levelNum.textContent=levelShown.lv+' 级';}
  const lit=litCells(levelShown.charge,levelShown.lv);
  [...levelBar.children].forEach((cell,i)=>{const on=i<lit;cell.classList.toggle('on',on);if(!cellTimers.has(cell)){cell.classList.remove('tint');if(on)paintCell(cell,cellTint(levelShown.tints,i,levelShown.lv));else{cell.style.background='';cell.classList.remove('ur');}}});
}
// the save moves at once; the bar on screen catches up when the player is home
function gainExp(tier){
  const L=save.level;L.tints??=[];
  const up=()=>{L.charge=0;L.lv++;L.tints=[];save.chests=(save.chests??0)+1;}; // every level drops a chest
  for(let n=LEVEL_CHARGE[tier]??0;n>0;n--){if(L.charge>=E.levelNeed(L.lv))up();L.charge++;L.tints.push(tier);}
  if(L.charge>=E.levelNeed(L.lv))up();
}
const chargeItem=(tier,from,name)=>({tier,from,label:(name??EXP_NAMES[tier])+' exp+'+LEVEL_CHARGE[tier]});
function addCharge(tiers){for(const tier of tiers){gainExp(tier);chargeQueue.push(chargeItem(tier,'pack'));}}
function levelUpFx(){
  levelRow.classList.remove('up');void levelRow.offsetWidth;levelRow.classList.add('up');sfx('levelUp');
  const bar=levelBar.getBoundingClientRect(),num=levelNum.getBoundingClientRect(),cx=bar.x+bar.width/2,cy=bar.y+bar.height/2,gold=['#ffe9a6','#f6c84e','#ffffff','#8fe07a','#35b04f'];
  for(let i=0;i<LEVEL_CELLS;i++)emit(bar.x+bar.width*(i+.5)/LEVEL_CELLS,cy,7,{colors:gold,angle:-Math.PI/2,spread:Math.PI*1.2,speed:[90,360],life:[.6,1.3],size:[1.6,4],gravity:380,drag:1.6,delay:i*.018});
  ring(cx,cy,'#f6c84e',bar.width*.75,.8);ring(cx,cy,'#8fe07a',bar.width*1.1,1,.08);ring(num.x+num.width/2,num.y+num.height/2,'#ffe9a6',60,.7,.05);
  const splash=byId('levelSplash');splash.textContent=levelShown.lv+' 级';splash.classList.remove('go');void splash.offsetWidth;splash.classList.add('go');
}
function levelUnit(tier){ // one unit of exp; a cell it completes lights in the colour of what filled it, and turns green a second later
  if(barFull()){levelShown.charge=0;levelShown.tints=[];levelShown.lv++;[...levelBar.children].forEach(clearTint);renderLevel();levelUpFx();}
  const before=litCells(levelShown.charge,levelShown.lv);levelShown.charge++;levelShown.tints.push(tier);
  if(litCells(levelShown.charge,levelShown.lv)===before)return;
  const cell=levelBar.children[before];
  clearTint(cell);cell.classList.add('on','tint');paintCell(cell,tier);
  cell.classList.remove('pop');void cell.offsetWidth;cell.classList.add('pop');
  cellTimers.set(cell,setTimeout(()=>{cellTimers.delete(cell);cell.classList.remove('tint');},1000)); // the glow fades, the colour stays
}
const CHARGE_T={burst:.42,gather:.34,hold:.26,depart:.42,fly:.5,gap:.5};
// card exp rises from the collection entry, trophy exp from the trophy entry
const expStack=[]; // one column of slots for both entries, so bubbles never overlap
function chargeSource(from){
  const r=byId(from==='pack'?'binderButton':'trophyButton').getBoundingClientRect();
  return {x:r.x+r.width/2,y:r.y+r.height/2,w:r.width,h:r.height,top:r.y};
}
function expBubble(item,src){ // a new bubble takes the lowest slot and lifts the ones before it
  const stack=expStack,el=document.createElement('div'),cut=item.label.lastIndexOf(' ');
  el.className='exp-tag t'+item.tier;el.innerHTML=`<i></i><span>${item.label.slice(0,cut)}</span><b>${item.label.slice(cut+1)}</b>`;
  document.body.appendChild(el);
  const half=el.offsetWidth/2+8;el.style.left=Math.max(half,Math.min(innerWidth-half,src.x))+'px';el.style.top=(src.top-8)+'px';
  stack.unshift(el);stack.forEach((bubble,i)=>bubble.style.setProperty('--slot',i));
  void el.offsetWidth;el.classList.add('in');
  item.el=el;item.stack=stack;
}
function expBubbleGone(item,quick){
  const el=item.el;if(!el)return;item.el=null;
  const i=item.stack.indexOf(el);if(i>=0)item.stack.splice(i,1);
  if(quick){el.remove();return;}
  el.classList.add('out');setTimeout(()=>el.remove(),460);
}
// Trophy text stays above its entry for the same reading time as card EXP.
const trophyTextItems=new Set();
function showTrophyText(item,src){
  const label={tier:item.tier,label:item.label};
  expBubble(label,src);label.el.classList.add('trophy-exp-tag');
  trophyTextItems.add(label);
  label.timer=setTimeout(()=>{
    trophyTextItems.delete(label);expBubbleGone(label);
  },(CHARGE_T.burst+CHARGE_T.gather+CHARGE_T.hold+CHARGE_T.depart)*1000);
}
function clearTrophyText(){
  for(const label of trophyTextItems){clearTimeout(label.timer);expBubbleGone(label,true);}
  trophyTextItems.clear();
  document.querySelectorAll('.trophy-exp-tag').forEach(el=>el.remove());
}
// the bar on screen is the save minus the exp still waiting to fly in, so nothing is played twice
function shownFromSave(){
  const L=save.level;let lv=L.lv,charge=L.charge,tints=(L.tints??=[]).slice();
  const pending=[...chargeQueue,...activeChargeItems,...dockCharges,...fastTrophyItems].filter(item=>!item.credited);
  for(const item of pending.reverse())for(let n=Math.max(0,(LEVEL_CHARGE[item.tier]??0)-(item.filled??0));n>0;n--){if(charge===0){if(lv<=1)break;lv--;charge=E.levelNeed(lv);tints=Array(charge).fill(0);}charge--;tints.pop();}
  levelShown.lv=lv;levelShown.charge=charge;levelShown.tints=tints;
}
// Trophy rewards are saved by gainExp once. Their fast visuals never block card exp.
function announceTrophyUpgrade(){
  if(!trophyUpgradePending||screen!=='home'||opening||grip)return;
  trophyUpgradePending=false;
  const before=levelShown.lv;
  // A trophy crossed a saved level boundary. Earlier earned card exp may still be in flight:
  // settle those units now as part of the same level, but let their original visuals finish.
  for(const item of [...chargeQueue,...activeChargeItems,...dockCharges,...fastTrophyItems]){
    item.credited=true;item.filled=LEVEL_CHARGE[item.tier]??0;
  }
  clearTimeout(levelSoon);levelSoon=null;
  for(const cell of levelBar.children)clearTint(cell);
  shownFromSave();renderLevel();
  if(levelShown.lv>before){
    levelFrom=levelFrom===null?before:Math.min(levelFrom,before);
    levelUpFx();levelUpDialog();levelFrom=levelShown.lv;
  }else if(levelFrom!==null){levelUpDialog();}
}
function flushTrophyExp(){
  if(screen!=='home'||opening||typeof dockCharges==='undefined')return;
  if(!dockCharges.length&&!trophyUpgradePending)return;
  if(grip){if(!trophyFlushTimer)trophyFlushTimer=setTimeout(()=>{trophyFlushTimer=0;flushTrophyExp();},80);return;}
  clearTimeout(trophyFlushTimer);trophyFlushTimer=0;
  announceTrophyUpgrade();
  if(!dockCharges.length)return;
  const exp=dockCharges.splice(0);
  if(motion.matches){const before=levelShown.lv;shownFromSave();renderLevel();if(levelShown.lv>before){levelFrom??=before;levelUpFx();levelUpDialog();}return;}
  const now=performance.now(),src=chargeSource('dock');
  for(const item of exp){
    const units=LEVEL_CHARGE[item.tier]??0,count=Math.min(mobileRender?28:54,18+units*2),shades=EXP_SHADES[item.tier];
    item.start=now;item.filled=item.credited?units:0;item.arrived=0;
    item.parts=Array.from({length:count},(_,i)=>({sx:src.x+(Math.random()-.5)*src.w*.35,sy:src.y+(Math.random()-.5)*8,leave:CHARGE_T.depart*.5*i/count,bend:(Math.random()-.5)*110,size:(1.8+Math.random()*2.4)*(item.tier>=3?1.2:1),color:shades[Math.floor(Math.random()*shades.length)],star:i%3===0,hist:[],done:false}));
    showTrophyText(item,src);
    fastTrophyItems.push(item);
  }
  if(fastTrophyRunning)return;
  fastTrophyRunning=true;
  fxHooks.push(()=>{
    if(screen!=='home'){
      for(const item of fastTrophyItems)expBubbleGone(item,true);fastTrophyItems=[];fastTrophyRunning=false;shownFromSave();renderLevel();return false;
    }
    const time=performance.now();
    for(const item of fastTrophyItems){
      const t=(time-item.start)/1000,units=LEVEL_CHARGE[item.tier]??0;
      const cell=tipCell().getBoundingClientRect(),tx=cell.x+cell.width/2,ty=cell.y+cell.height/2;
      for(const p of item.parts){
        if(p.done||t<p.leave)continue;
        const k=Math.min(1,(t-p.leave)/(CHARGE_T.fly*.5)),e=easeInOut(k),u=1-e;
        const cx=(p.sx+tx)/2+p.bend,cy=Math.min(p.sy,ty)-60-Math.abs(p.bend)*.3;
        const x=u*u*p.sx+2*u*e*cx+e*e*tx,y=u*u*p.sy+2*u*e*cy+e*e*ty,size=p.size*(1-.5*e);
        if(k>=1){p.done=true;item.arrived++;continue;}
        p.hist.push(x,y);if(p.hist.length>8)p.hist.splice(0,2);
        for(let h=0;h<p.hist.length-2;h+=2){const f=(h/2+1)/(p.hist.length/2);mote(p.hist[h],p.hist[h+1],size*f*.7,p.color,f*.35,false);}
        mote(x,y,size,p.color,Math.min(1,k*8),p.star);
      }
      const due=Math.floor(item.arrived/item.parts.length*units+1e-6);
      while(item.filled<due){item.filled++;levelUnit(item.tier);sfx('cell',litCells(levelShown.charge,levelShown.lv)%LEVEL_CELLS);}
      item.done=item.arrived>=item.parts.length;
    }
    fastTrophyItems=fastTrophyItems.filter(item=>!item.done);
    if(fastTrophyItems.length)return true;
    fastTrophyRunning=false;
    const before=levelShown.lv;shownFromSave();renderLevel();
    if(levelShown.lv>before){levelFrom??=before;levelUpFx();levelUpDialog();}
    return false;
  });
  startFx();
}
function playCharge(){
  flushTrophyExp();
  if(chargeBusy||opening)return; // a pack being torn: the exp waits until the player is back home
  if(!chargeQueue.length){if(levelFrom!==null&&levelDialog.hidden)levelUpDialog();return;} // a level-up skipped while opening fast is settled once the player is home
  levelFrom??=levelShown.lv;
  const settle=()=>{shownFromSave();renderLevel();checkTrophies();};
  if(motion.matches||screen!=='home'){chargeQueue=[];settle();levelUpDialog();return;}
  chargeBusy=true;const epoch=++chargeEpoch;
  if(save.level.lv>levelShown.lv)blockForLevel(true); // a level-up is coming: hold the player still until its window is closed
  const T=CHARGE_T,streamAt=T.burst+T.gather+T.hold,items=[];activeChargeItems=items;let clock=0;
  const take=()=>{const gap=chargeQueue.length>=3?T.gap*.35:T.gap; // a pile of exp at once (several trophies) streams in quicker
    while(chargeQueue.length){const item=chargeQueue.shift();items.push({...item,start:Math.max(clock,items.length?items.at(-1).start+gap:0),parts:null,done:false,filled:item.credited?LEVEL_CHARGE[item.tier]:0,arrived:0});}};
  const finish=()=>{if(epoch!==chargeEpoch)return;for(const item of items)expBubbleGone(item,true);activeChargeItems=[];chargeBusy=false;settle();if(chargeQueue.length)playCharge();else levelUpDialog();};
  take();
  let last=performance.now();
  fxHooks.push(()=>{
    if(epoch!==chargeEpoch)return false;
    const now=performance.now(),dt=Math.min(.1,(now-last)/1000);last=now; // real time, so a slow phone does not play it in slow motion
    clock+=dt;take();
    if(screen!=='home'){for(const item of items)expBubbleGone(item,true);activeChargeItems=[];chargeQueue=[];chargeBusy=false;settle();blockForLevel(false);return false;}
    const tip=tipCell().getBoundingClientRect();
    const tx=tip.x+tip.width/2,ty=tip.y+tip.height/2; // particles home in on the live tip of the bar
    for(const item of items){
      const t=clock-item.start;if(t<0||item.done)continue;
      if(!item.parts){ // born: a burst out of the entry, and its bubble above it
        const src=chargeSource(item.from),units=LEVEL_CHARGE[item.tier],count=Math.min(54,18+units*2),shades=EXP_SHADES[item.tier];
        item.parts=Array.from({length:count},(_,i)=>{const ang=-Math.PI/2+(Math.random()-.5)*2.4;return {sx:src.x+(Math.random()-.5)*src.w*.4,sy:src.y,vx:Math.cos(ang),vy:Math.sin(ang),reach:40+Math.random()*60,
          spin:(Math.random()<.5?-1:1)*(1.2+Math.random()*1.4),phase:Math.random()*TAU,orbit:.75+Math.random()*.55,
          size:(1.8+Math.random()*2.4)*(item.tier>=3?1.2:1),color:shades[Math.floor(Math.random()*shades.length)],star:i%3===0,
          leave:streamAt+T.depart*(i/count)+Math.random()*.05,bend:(Math.random()-.5)*120,hist:[],done:false};});
        item.count=count;
        expBubble(item,src);
      }
      const tag=item.el?.getBoundingClientRect();if(tag){item.gx=tag.x+tag.width/2;item.gy=tag.y+tag.height/2;item.gw=tag.width*.56;}
      if(t>=streamAt&&item.el&&!item.el.classList.contains('drain'))item.el.classList.add('drain');
      const gw=item.gw??50;
      for(const p of item.parts){
        if(p.done)continue;
        // 1 burst up and out, 2 settle into a ring around the bubble, 3 stream into the bar one after another
        const k1=Math.min(1,t/T.burst),e1=1-Math.pow(1-k1,3);
        const ax=p.sx+p.vx*p.reach*e1,ay=p.sy+p.vy*p.reach*e1;
        const ao=p.phase+t*p.spin*2.2,bx=item.gx+Math.cos(ao)*gw*p.orbit,by=item.gy+Math.sin(ao)*14*p.orbit;
        let x=ax,y=ay,size=p.size,alpha=Math.min(1,t*8);
        if(t>T.burst){const k2=Math.min(1,(t-T.burst)/T.gather),e2=k2*k2*(3-2*k2);x=ax+(bx-ax)*e2;y=ay+(by-ay)*e2;}
        if(t>p.leave){
          if(p.fx===undefined){p.fx=x;p.fy=y;}
          const k3=Math.min(1,(t-p.leave)/T.fly),e3=k3<.5?4*k3*k3*k3:1-Math.pow(-2*k3+2,3)/2;
          const cx=(p.fx+tx)/2+p.bend,cy=Math.min(p.fy,ty)-60-Math.abs(p.bend)*.3; // a curved path, a little different for each mote
          const u=1-e3;x=u*u*p.fx+2*u*e3*cx+e3*e3*tx;y=u*u*p.fy+2*u*e3*cy+e3*e3*ty;size=p.size*(1-.5*e3);
          if(k3>=1){p.done=true;item.arrived++;continue;}
        }
        p.hist.push(x,y);if(p.hist.length>10)p.hist.splice(0,2);
        for(let h=0;h<p.hist.length-2;h+=2){const f=(h/2+1)/(p.hist.length/2);mote(p.hist[h],p.hist[h+1],size*f*.7,p.color,alpha*f*.35,false);}
        mote(x,y,size,p.color,alpha*(.85+.15*Math.sin(clock*10+p.phase)),p.star);
      }
      // the bar fills as the stream lands, one cell per share of the motes
      const units=LEVEL_CHARGE[item.tier],due=Math.floor(item.arrived/item.count*units+1e-6);
      while(item.filled<Math.min(units,due)){item.filled++;levelUnit(item.tier);sfx('cell',litCells(levelShown.charge,levelShown.lv)%LEVEL_CELLS);
        const c=lastCell().getBoundingClientRect();
        emit(c.x+c.width/2,c.y+c.height/2,6,{colors:EXP_SHADES[item.tier],spread:TAU,speed:[40,140],life:[.25,.5],size:[1,2.4],gravity:40,drag:3});}
      if(item.el&&item.parts.every(p=>p.done||p.fx!==undefined))expBubbleGone(item); // the bubble fades once its last mote has left
      if(item.arrived>=item.count){while(item.filled<units){item.filled++;levelUnit(item.tier);}item.done=true;expBubbleGone(item);}
    }
    // the bar is full: the level-up and its window come at once, without waiting for the rest of the exp
    if(barFull()&&save.level.lv>levelShown.lv&&!levelSoon)levelSoon=setTimeout(()=>{
      levelSoon=null;if(screen!=='home'||!barFull())return;
      levelShown.charge=0;levelShown.tints=[];levelShown.lv++;[...levelBar.children].forEach(clearTint);renderLevel();levelUpFx();
      levelFrom??=levelShown.lv-1;levelUpDialog();levelFrom=levelShown.lv;
    },250);
    if(items.length&&items.every(item=>item.done)&&!chargeQueue.length){setTimeout(finish,1050);return false;}
  });
  startFx();
}
// while a level-up plays out, nothing else on the page can be touched
function blockForLevel(on){byId('levelBlock').hidden=true;} // only the visible upgrade window may intercept input
function recoverChargeFx(){
  clearTrophyText();
  if(!chargeBusy&&!fastTrophyRunning)return;
  fastTrophyItems=[];fastTrophyRunning=false;
  ++chargeEpoch;chargeBusy=false;chargeQueue=[];activeChargeItems=[];
  clearTimeout(levelSoon);levelSoon=null;
  for(const el of expStack)el.remove();expStack.length=0;
  document.querySelectorAll('.exp-tag').forEach(el=>el.remove());
  blockForLevel(false);
  try{shownFromSave();renderLevel();checkTrophies();levelUpDialog();}catch(e){console.warn('Level visual recovery interrupted',e);}
}
function oddsPct(weights,i){
  const p=100*weights[i]/weights.reduce((a,b)=>a+b,0);
  return Number(p.toFixed(2))+'%';
}
// the level-up window: where the player was, where they are, the odds going up and the chests the new levels dropped
let levelFrom=null,levelSoon=null,levelDialogFrom=null,levelDialogTo=null;
const levelDialog=byId('levelDialog');
function levelUpDialog(){
  if(screen!=='home'||opening||grip){blockForLevel(false);return;} // shown the next time the player is home
  const open=!levelDialog.hidden&&levelDialogFrom!==null,from=open?levelDialogFrom:levelFrom,to=levelShown.lv;levelFrom=null;
  if(from===null||to<=from){if(!open)blockForLevel(false);return;}
  if(open&&to===levelDialogTo)return; // already showing this
  levelDialogFrom=from;levelDialogTo=to;
  // the odds going up, as in the original: SR, SSR and UR, old → new (hidden once the rise no longer shows in the digits)
  const before=E.levelOdds(from),after=E.levelOdds(to),risen=[2,3,4].filter(i=>oddsPct(before,i)!==oddsPct(after,i));
  const arrow='<svg viewBox="0 0 16 10" aria-hidden="true"><path d="M1 5h11M9 1.500l4 3.500-4 3.500" fill="none" stroke="currentColor" stroke-width="1.600" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const oddsRows=risen.map((i,n)=>`<div class="lu-row up" style="--i:${n}"><span class="rarity ${RARITIES[i].key}">${RARITIES[i].key}</span><span class="lu-a">${oddsPct(before,i)}</span>${arrow}<b class="lu-b">${oddsPct(after,i)}</b></div>`).join('');
  byId('levelDialogBody').innerHTML=`<div class="lu-rays" aria-hidden="true"></div>
    <p class="lu-title">升级</p>
    <div class="lu-levels"><span class="lu-old">${from}</span><svg viewBox="0 0 40 16" aria-hidden="true"><path d="M2 8h30M26 2l8 6-8 6" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round"/></svg><span class="lu-new">${to}</span><i>级</i></div>
    <div class="lu-rows">${oddsRows}<div class="lu-row reward up" style="--i:${risen.length}"><span class="lu-a">宝箱</span><b class="lu-b">+${to-from}</b></div></div>
    <button type="button" class="lu-ok" id="levelDialogOk">太棒了！</button>`;
  if(!open){levelDialog.hidden=false;void levelDialog.offsetWidth;levelDialog.classList.add('in');sfx('levelParty');}
  byId('levelDialogOk').focus({preventScroll:true});
}
levelDialog.addEventListener('click',event=>{
  if(!event.target.closest('#levelDialogOk')&&event.target.closest('#levelDialogBody'))return;
  sfx('nav');levelDialogFrom=levelDialogTo=null;levelDialog.classList.remove('in');levelDialog.hidden=true;blockForLevel(false);
  if(tenChain)setTimeout(tenChainGo,250);
});
function showOdds(){
  const left=E.pityLeft(save.gacha);
  sfx('nav');
  const now=E.levelOdds(save.level.lv);
  openDialog('抽卡几率',`<p class="odds-sub">${save.level.lv} 级 · 升级后提升，越往后涨得越慢</p><div class="odds odds-lv"><div class="odds-head"><span></span><span>现在</span><span>上限</span></div>${RARITIES.map((r,i)=>`<div class="odds-row"><span class="rarity ${r.key}">${r.key}</span><b>${oddsPct(now,i)}</b><span class="odds-cap">${oddsPct(E.ODDS_LIMIT,i)}</span></div>`).join('')}<div class="odds-row"><span class="rarity XR">XR</span><b>1%</b><span class="odds-cap">任意卡包</span></div></div>
    <p class="odds-sub">保底</p><div class="odds pity-rows">
      <div class="odds-row"><span class="rarity SR">SR</span><span>${E.PITY.sr} 抽内必出 SR 或以上</span><b>还差 ${left.sr} 抽</b></div>
      <div class="odds-row"><span class="rarity SSR">SSR</span><span>${E.PITY.ssr} 抽内必出 SSR 或以上</span><b>还差 ${left.ssr} 抽</b></div>
      <div class="odds-row"><span class="rarity UR">UR</span><span>${save.gacha.urSeen?`每 ${E.PITY.ur} 抽必出 UR`:`首张 UR ${E.PITY.urFirst} 抽内必出`}</span><b>还差 ${left.ur} 抽</b></div>
    </div><p class="odds-note">每个十连至少 1 张 SSR 或以上。保底跨卡包累计；当前卡包没有那个稀有度时，保底留到下一个有的卡包兑现。<br><b>XR（超稀有彩蛋）</b>：任意卡包开启时都有 1% 概率在第一张位置出现（Liz·星辉 / 金敏智·星芒 / NewJeans·五重奏），十连保底不受影响。<br>注意：清理浏览器记录可能会导致游戏进度丢失！</p>`);
}
byId('levelInfo').addEventListener('click',showOdds);
renderLevel();

/* ---------- level chest: one per level, each holds one random pack ---------- */
var levelChest=byId('levelChest'),chestBadge=byId('chestBadge'),chestSeen=null,chestBusy=false,chestUnlaunched=0;
// the chest counts the levels the bar has shown, not the ones still flying in
const chestShown=()=>Math.max(0,(save.chests??0)-Math.max(0,save.level.lv-levelShown.lv));
function renderChest(){
  if(!levelChest)return;
  const n=chestShown()+(chestUnlaunched||0);
  if(n===chestSeen)return;
  levelChest.classList.toggle('has',n>0);chestBadge.hidden=!n;chestBadge.textContent=n;
  if(chestSeen!==null&&n>chestSeen){levelChest.classList.remove('got');void levelChest.offsetWidth;levelChest.classList.add('got');setTimeout(()=>levelChest.classList.remove('got'),620);}
  chestSeen=n;
}
const CHEST_ODDS=[['base',60],['normal',20],['blue',10],['purple',5],['gold',5]];
function chestPack(){
  let x=Math.random()*100,cat='base';
  for(const [c,w] of CHEST_ODDS){if((x-=w)<0){cat=c;break;}}
  if(cat==='base')return 'base:1';
  const pool=shelfKinds(cat);
  if(!pool.length)return 'base:1';
  return shelfPack(pool[Math.floor(Math.random()*pool.length)],cat); // the same packs and sizes the market shelves use
}
// the pack rises out of the chest, spins, and flies down to where it will wait; several can be in the air at once
const chestFx={layer:null,flights:[],raf:0,queue:[],timer:0,nextAt:0};
const CHEST_T=1700,CHEST_GAP=500;
const chestTier=key=>key==='base:1'?0:SHELF_TIER[shelfOf(key)]??0;
function chestLayer(){
  if(chestFx.layer===null){try{chestFx.layer=swapLayer(true)||false;}catch(e){chestFx.layer=false;}}
  return chestFx.layer||null;
}
// Each flight owns exactly two textures, released as soon as that flight lands.
function chestTex(L,f){
  if(!f.tex){const gl=L.gl;f.tex=[];try{packLabelPair(f.key).forEach((c,i)=>{const t=gl.createTexture();if(!t)throw new Error('Chest texture unavailable');f.tex.push(t);gl.activeTexture(gl.TEXTURE0+i);uploadPackTexture(gl,t,c);});}catch(e){chestReleaseTex(f);throw e;}}
  return f.tex;
}
function chestReleaseTex(f){const L=chestFx.layer;if(f.tex&&L){const gl=L.gl;for(let i=0;i<f.tex.length;i++){gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,null);gl.deleteTexture(f.tex[i]);}}f.tex=null;}
function chestWithFx(f,fn){const previous=chestEffectOwner;chestEffectOwner=f;try{return fn();}finally{chestEffectOwner=previous;}}
function chestReleaseFlight(f){chestReleaseTex(f);f.halo?.remove();f.img?.remove();f.halo=f.img=null;particles=particles.filter(p=>p.owner!==f);rings=rings.filter(r=>r.owner!==f);}
function chestHideLayer(){const L=chestFx.layer;if(L){L.canvas.hidden=true;L.canvas.width=L.canvas.height=1;}}
function chestDraw(L,rect,aspect,pose,f){
  const {gl,u,canvas}=L,dpr=canvas.width/innerWidth,pair=chestTex(L,f),key=f.key;
  gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,pair[0]);gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,pair[1]);
  const {yaw,pitch,roll}=pose,cy=Math.cos(yaw),sy=Math.sin(yaw),cx=Math.cos(pitch),sx=Math.sin(pitch),cz=Math.cos(roll),sz=Math.sin(roll);
  gl.clear(gl.DEPTH_BUFFER_BIT);
  gl.viewport(Math.round(rect.x*dpr),Math.round(canvas.height-(rect.y+rect.h)*dpr),Math.max(1,Math.round(rect.w*dpr)),Math.max(1,Math.round(rect.h*dpr)));
  gl.uniformMatrix3fv(u.uM,false,[cy*cz+sy*sx*sz,cx*sz,-sy*cz+cy*sx*sz,-cy*sz+sy*sx*cz,cx*cz,sy*sz+cy*sx*cz,sy*cx,-sx,cy*cx]);
  gl.uniform1f(u.uAspect,aspect);gl.uniform1f(u.uTear,0);gl.uniform1f(u.uKappa,.55);gl.uniform1f(u.uScale,pose.scale);gl.uniform1f(u.uTime,pose.time);
  gl.uniform3f(u.uGlow,0,0,0);gl.uniform1f(u.uPass,0);gl.uniform1f(u.uFly,0);gl.uniform1f(u.uAlpha,1);
  gl.drawArrays(gl.TRIANGLES,0,6*44*72*2);
}
// where a pack lands: the floating pack when it is the one on show, otherwise its tray slot
function chestTarget(key){
  if(key!==save.currentPack){
    const canvas=tray.querySelector(`[data-pack="${CSS.escape(key)}"] canvas`);
    if(canvas){const r=canvas.getBoundingClientRect(),mini=[...miniPack.items].find(m=>m.canvas===canvas)||{phase:0,roll:0};return {rect:{x:r.x,y:r.y,w:r.width,h:r.height},pose:t=>miniPose(t,mini,0),slot:canvas.closest('[data-pack]')};}
  }
  const r=pack3d.canvas.getBoundingClientRect();return {rect:{x:r.x,y:r.y,w:r.width,h:r.height},pose:t=>bigPose(t),big:true};
}
const lerpBox=(a,b,e)=>({x:a.x+(b.x-a.x)*e,y:a.y+(b.y-a.y)*e,w:a.w+(b.w-a.w)*e,h:a.h+(b.h-a.h)*e});
const chestEase=x=>x<.5?4*x*x*x:1-Math.pow(-2*x+2,3)/2,chestOut=x=>1-Math.pow(1-x,3);
function chestBurst(x,y,tier,big){ // blue and better packs make more of a show
  const colors=DOT_COLORS[tier];
  if(!tier){emit(x,y,big?18:14,{colors,spread:TAU,speed:[30,150],life:[.4,.9],size:[1,2.6],gravity:120,drag:2});return;}
  const k=big?1:.7;
  emit(x,y,Math.round((30+tier*28)*k),{colors,spread:TAU,speed:[60,220+tier*90],life:[.6,1.1+tier*.25],size:[1.2,3+tier*.5],gravity:60,drag:1.8});
  ripples(x,y,TIER_COLORS[tier],1+tier,(70+tier*40)*k,1+tier*.15,.12);
  if(tier>=3)emit(x,y,Math.round(40*k),{colors:['#fff6d0','#ffe9a6','#ffffff'],spread:TAU,speed:[160,420],life:[.4,.8],size:[.8,2],gravity:0,drag:2.6});
}
function chestLoop(now){
  try{chestLoopFrame(now);}catch(e){console.warn('Chest animation interrupted',e);cancelChestFlights();}
}
function chestLoopFrame(now){
  chestFx.raf=0;const L=chestFx.layer||null,t=now/1000;
  if(document.hidden||screen!=='home'||(L&&L.gl.isContextLost())){cancelChestFlights();return;}
  if(L){const {gl,canvas}=L;gl.viewport(0,0,canvas.width,canvas.height);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);}
  for(const f of chestFx.flights.slice()){
    const p=chestFly.forceP??Math.min(1,Math.max(0,(now-f.start)/CHEST_T)),to=chestTarget(f.key),goal=to.pose(t);
    if(p>=1){chestFx.flights.splice(chestFx.flights.indexOf(f),1);chestReleaseFlight(f);chestLand(f.key,to,f.tier);continue;}
    let r,aspect=.75;
    if(p<.32)r=lerpBox(f.from,f.mid,chestOut(p/.32));
    else if(p<.5){r={...f.mid,y:f.mid.y-Math.sin((p-.32)/.18*Math.PI)*6};if(!f.peak){f.peak=true;if(f.tier){chestWithFx(f,()=>chestBurst(r.x+r.w/2,r.y+r.h/2,f.tier,true));sfx('reveal',Math.min(4,f.tier+1));if(f.tier>=3){flash.className='flash '+RARITIES[3].key;void flash.offsetWidth;flash.classList.add('go');}}}}
    else{const e=chestEase((p-.5)/.5);r=lerpBox(f.mid,to.rect,e);r.x+=Math.sin(Math.PI*e)*Math.min(70,innerWidth*.15)*f.side;aspect=.75+(to.rect.w/to.rect.h-.75)*e;}
    const k=Math.max(0,(p-.5)/.5);
    if(f.halo){const s=r.w*(1.9+f.tier*.25)*(p<.5?Math.min(1,p/.3):1-.55*k);f.halo.style.transform=`translate(${r.x+r.w/2-s/2}px,${r.y+r.h/2-s/2}px)`;f.halo.style.width=f.halo.style.height=s+'px';}
    if(f.img){const scale=.82+.18*Math.abs(Math.cos(TAU*chestOut(p)));f.img.style.width=r.w+'px';f.img.style.height=r.h+'px';f.img.style.transform=`translate(${r.x}px,${r.y}px) scaleX(${scale}) rotate(${Math.sin(p*Math.PI)*10*f.side}deg)`;}else if(L){try{chestDraw(L,r,aspect,{yaw:goal.yaw*p+TAU*3*chestOut(p),pitch:goal.pitch*k,roll:goal.roll*k,scale:1.32+(goal.scale-1.32)*k,time:goal.time},f);}catch(e){chestReleaseTex(f);const img=document.createElement('img');img.className='chest-flight';img.alt='';img.src=packThumb(f.key);document.body.appendChild(img);f.img=img;}}
    if(f.tier&&Math.random()<.35+f.tier*.2)chestWithFx(f,()=>emit(r.x+r.w/2,r.y+r.h*.5,1+f.tier,{colors:DOT_COLORS[f.tier],spread:TAU,speed:[10,60],life:[.4,.9],size:[1,2.4+f.tier*.4],gravity:-20,drag:2,jitter:r.w*.3}));
  }
  if(L){if(chestFx.flights.length)L.canvas.hidden=false;else chestHideLayer();}
  if(chestFx.flights.length)chestFx.raf=requestAnimationFrame(chestLoop);
  else chestIdle();
}
function chestLand(key,to,tier){
  chestIncoming[key]=Math.max(0,(chestIncoming[key]??0)-1);
  if(to.slot){const c=to.slot.querySelector('.tray-count');c.textContent=packCountLabel(key);to.slot.style.visibility='';to.slot.classList.remove('landed');void to.slot.offsetWidth;to.slot.classList.add('landed');}
  else{if(pack3d.packKey!==save.currentPack)syncCurrentPack();else renderPile();}
  chestBurst(to.rect.x+to.rect.w/2,to.rect.y+to.rect.h/2,tier,!!to.big);
  sfx('flip');
}
function setChestLock(on){chestBusy=on;document.body.classList.toggle('chest-collecting',on);if(on)levelChest.setAttribute('aria-busy','true');else levelChest.removeAttribute('aria-busy');}
function chestIdle(){if(chestFx.flights.length||chestFx.queue.length||chestFx.timer)return;chestFx.nextAt=0;chestUnlaunched=0;if(chestBusy){setChestLock(false);renderChest();}}
// One batch scheduler: every queued pack starts 500ms after the previous launch.
function chestSchedule(){
  if(chestFx.timer||!chestFx.queue.length)return;
  const next=chestFx.queue[0],at=Math.max(next.earliest,chestFx.nextAt),wait=at-performance.now();
  if(wait>0){chestFx.timer=setTimeout(()=>{chestFx.timer=0;chestSchedule();},Math.ceil(wait));return;}
  chestFx.queue.shift();chestUnlaunched=Math.max(0,chestUnlaunched-1);
  try{renderChest();chestLaunch(next.key);}
  catch(e){console.warn('Chest launch interrupted',e);cancelChestFlights();return;}
  chestFx.nextAt=performance.now()+CHEST_GAP;chestSchedule();chestIdle();
}
function cancelChestFlights(){
  if(!chestBusy&&!chestFx.flights.length&&!chestFx.queue.length)return;
  if(chestFx.raf)cancelAnimationFrame(chestFx.raf);chestFx.raf=0;
  clearTimeout(chestFx.timer);chestFx.timer=0;chestFx.nextAt=0;
  for(const f of chestFx.flights)chestReleaseFlight(f);chestFx.flights.length=0;chestFx.queue.length=0;
  chestHideLayer();
  clearTimeout(chestLaunch.lid);levelChest.classList.remove('pop');chestIncoming={};chestUnlaunched=0;setChestLock(false);
  // All accepted rewards were already committed to the existing save before animation.
  renderTray();renderPile();renderChest();
}
function chestLaunch(key){
  if(screen!=='home'){chestIncoming[key]=Math.max(0,(chestIncoming[key]??0)-1);renderTray();renderPile();chestIdle();return;}
  const tier=chestTier(key),cr=levelChest.getBoundingClientRect(),cx=cr.x+cr.width/2,from={x:cx-11,y:cr.y+2,w:22,h:29};
  levelChest.classList.remove('pop');void levelChest.offsetWidth;levelChest.classList.add('pop');clearTimeout(chestLaunch.lid);chestLaunch.lid=setTimeout(()=>levelChest.classList.remove('pop'),500);
  sfx('claim');
  const flight={key,tier,halo:null,img:null,tex:null,start:performance.now(),from};
  chestWithFx(flight,()=>{emit(cx,cr.y+cr.height*.4,20+tier*14,{colors:DOT_COLORS[tier],angle:-Math.PI/2,spread:1.6,speed:[60,240+tier*60],life:[.5,1.1],size:[1.2,3.2],gravity:260,drag:1.8});
  if(tier)ripples(cx,cr.y+cr.height/2,TIER_COLORS[tier],tier,30+tier*12,.6,.1);});
  if(key!==save.currentPack&&!tray.querySelector(`[data-pack="${CSS.escape(key)}"]`))renderTray(); // a new kind gets its (still empty) slot now
  const L=motion.matches?null:chestLayer();
  if(motion.matches){chestReleaseFlight(flight);chestLand(key,chestTarget(key),tier);chestIdle();return;}
  if(L){const dpr=Math.min(2,devicePixelRatio||1),w=Math.round(innerWidth*dpr),h=Math.round(innerHeight*dpr);if(L.canvas.width!==w||L.canvas.height!==h){L.canvas.width=w;L.canvas.height=h;}L.canvas.style.filter=swapShadow(1);L.canvas.hidden=false;}
  let img=null;if(!L){img=document.createElement('img');img.className='chest-flight';img.alt='';img.src=packThumb(key);document.body.appendChild(img);}
  const n=chestFx.flights.length,mw=Math.min(170,innerWidth*.44),off=(n%3-1)*mw*.35; // packs in the air at once spread out a little
  let halo=null;if(tier){halo=document.createElement('i');halo.className='chest-halo t'+tier;document.body.appendChild(halo);}
  Object.assign(flight,{halo,img,start:performance.now(),mid:{x:innerWidth/2-mw/2+off,y:from.y+from.h+18+(n%2)*12,w:mw,h:mw/.75},side:n%2?-1:1});
  chestFx.flights.push(flight);
  if(!chestFx.raf)chestFx.raf=requestAnimationFrame(chestLoop);
}
// A tap (or Space, Enter, Escape) while the packs fly lands them all at once. The packs are in the save already, so
// this only ends the show. Not in the first moments, so the tap that opened the chest does not also skip it.
let chestOpenedAt=0;
function skipChest(){
  if(!chestBusy||performance.now()-chestOpenedAt<300)return false;
  cancelChestFlights();sfx('flip');
  return true;
}
function chestFly(){} // chestFly.forceP freezes every flight at one moment, for screenshots
function openChest(){
  if(chestBusy||chestShown()<1||screen!=='home'||opening||grip||swapping||dialog.open||!levelDialog.hidden)return;
  const count=chestShown(),requestedAt=performance.now();
  setChestLock(true);chestUnlaunched=count;chestOpenedAt=requestedAt;
  // Commit the full batch once, before animating, so a reload/background interruption cannot lose rewards.
  for(let i=0;i<count;i++){
    const key=chestPack();save.chests--;save.packs[key]=(save.packs[key]??0)+1;
    chestIncoming[key]=(chestIncoming[key]??0)+1;chestFx.queue.push({key,earliest:requestedAt});
  }
  storeSave();
  try{renderChest();if(pack3d.packKey!==save.currentPack||!save.packs[save.currentPack])syncCurrentPack();else renderPile();chestSchedule();}
  catch(e){console.warn('Chest batch interrupted',e);cancelChestFlights();}
}
levelChest.addEventListener('click',openChest);
document.addEventListener('visibilitychange',()=>{if(document.hidden){clearTrophyText();swap3d.finish?.();if(grip){try{clearGrip();cancelTearFrame();clickBlocked=false;setTear(0);}catch(e){recoverPackInput();}}cancelChestFlights();clearTransientFx();clearMouthFx();clearTimeout(labelWarmTimer);}else{sizeFx();if(fxRunning&&!fxRaf){fxRunning=false;startFx();}if(screen==='home')wakePack();kickMini();}});
renderChest();

/* ---------- trophies: ladders of goals. Reaching a rung shows a banner; nothing to claim. ---------- */
const TROPHY_GRADES=[['#f6f8fb','#8d98ac'],['#6aa8ff','#1d4fc0'],['#b98cff','#5a2ac0'],['#ffb347','#c96a08'],['#ffffff','#7a3fe0']]; // white, blue, purple, orange, rainbow
var trophyReady=false;
const trophyFirstRun=!save.trophy||!save.trophy.n;
{const old=save.trophy??{};save.trophy={seen:old.seen??{},n:old.n??old.legacy??{},kinds:old.kinds??[],day:old.day??''};}
const tn=key=>save.trophy.n[key]??0;
// The ladders, fitted to what the anime pool can give, and the statistics they read come from anime-trophy.js.
const TROPHY=AnimeTrophy.createTrophies(ANIME);
const ladder=id=>TROPHY.steps(id);
const poolTrack=(id,name,goal)=>({id,name,goal,steps:ladder(id),value:s=>TROPHY.value(id,s)});
const attrTrack=(id,i,name)=>poolTrack(id,name,n=>`拥有 ${n} 张${AnimePool.SLOT_NAMES[i]}达到 ${TROPHY.attrHigh[i]} 的卡`);
const countTrack=(id,name,goal,value)=>({id,name,goal,steps:ladder(id),value});
const TROPHY_TRACKS=[
  countTrack('open','开包',n=>`开启 ${n} 包`,s=>save.draws),
  poolTrack('cards','收藏',n=>`拥有 ${n} 张卡`),
  countTrack('level','等级',n=>`升到 ${n} 级`,s=>levelShown.lv),
  poolTrack('r','R',n=>`拥有 ${n} 张 R`),
  poolTrack('sr','SR',n=>`拥有 ${n} 张 SR`),
  poolTrack('ssr','SSR',n=>`拥有 ${n} 张 SSR`),
  poolTrack('ur','UR',n=>`拥有 ${n} 张 UR`),
  poolTrack('rainbow','全家福',n=>`集齐 ${n} 种稀有度`),
  poolTrack('places','环游',n=>`收集 ${n} 个组合的爱豆`),
  poolTrack('home','同好会',n=>`同一个组合收集 ${n} 位爱豆`),
  poolTrack('eras','穿越',n=>`四个时代各收集 ${n} 位爱豆`),
  poolTrack('old','怀旧',n=>`收集 ${n} 位 2000 年以前出道的经典老团爱豆`),
  poolTrack('now','新人',n=>`收集 ${n} 位 2020 年以后出道的新人爱豆`),
  // 环游 counts works; every work is its own series in the pool, so 编年 counts the years of the works instead
  poolTrack('roles','编年',n=>`收集 ${n} 位不同年份出道的爱豆`),
  poolTrack('elders','名人堂',n=>`收集 ${n} 位人气前 80 的顶流爱豆`),
  poolTrack('century','顶流',n=>`收集 ${n} 位人气前 10 的爱豆`),
  poolTrack('babies','主角',n=>`收集 ${n} 个团内人气第一的爱豆`),
  poolTrack('talents','博学',n=>`收集 ${n} 种不同的天赋`),
  poolTrack('gifted','多才',n=>`拥有 ${n} 张带 3 个以上天赋的卡`),
  poolTrack('genius','天纵',n=>`拥有 ${n} 个 SSR 以上的天赋`),
  // the top-0.1% line of every slot is 98 or so, where the generated attributes of N and R cards stop too
  poolTrack('peak','极致',n=>`拥有 ${n} 张${new Set(TROPHY.peakHigh).size===1?`有一项属性达到 ${TROPHY.peakHigh[0]}`:'有一项属性达到顶尖'}的卡`),
  poolTrack('hex','六边形',n=>`拥有 ${n} 张六项属性都不低于 60 的卡`),
  attrTrack('body',0,'强者'),attrTrack('mind',1,'聪慧'),attrTrack('joy',2,'羁绊'),attrTrack('fame',3,'人气'),attrTrack('looks',4,'魅力'),attrTrack('luck',5,'幸运'),
  countTrack('kinds','尝鲜',n=>`开过 ${n} 种卡包`,s=>save.trophy.kinds.length),
  countTrack('ten','豪气',n=>`开启 ${n} 个 10 张的卡包`,s=>tn('ten')),
  countTrack('gold','淘金',n=>`开启 ${n} 个黄金包`,s=>tn('gold')),
  countTrack('blue','识货',n=>`开启 ${n} 个稀有类卡包`,s=>tn('blue')),
  countTrack('twin','双喜',n=>`${n} 次在一包里开出 2 张以上 SR`,s=>tn('twin')),
  countTrack('hot','欧气',n=>`连续 ${n} 包都开出 R 以上`,s=>tn('hotMax')),
  countTrack('night','夜猫子',n=>`在凌晨 0–5 点开启 ${n} 包`,s=>tn('night')),
  countTrack('dawn','早起',n=>`在清晨 5–8 点开启 ${n} 包`,s=>tn('dawn')),
  countTrack('streak','常来',n=>`连续 ${n} 天开包`,s=>tn('streak')),
  countTrack('market','常客',n=>`在市场领取 ${n} 包`,s=>tn('market')),
  {...countTrack('refresh','挑剔',n=>`刷新货架 ${n} 次`,s=>tn('refresh')),retired:true},
  countTrack('past','前世',n=>`回忆起 ${n} 个前世`,s=>Object.keys(save.pastLives??{}).length),
  countTrack('namesake','同名',n=>`找到 ${n} 个同名之缘的角色`,s=>Object.keys(save.nameOverrides??{}).length),
  countTrack('fav','心头好',n=>`收藏 ${n} 张卡`,s=>save.favorites.length),
  countTrack('shares','分享',n=>`分享 ${n} 次卡片`,s=>tn('shares')),
  countTrack('gifts','礼物',n=>`领取 ${n} 份礼物`,s=>tn('gifts')),
  {...countTrack('ads','支持',n=>`${n} 次`,s=>tn('ads')),retired:true},
  countTrack('stardust','星光',n=>`累计获得 ${number(n)} 星辰`,s=>tn('stardust')),
  countTrack('exchange','兑换',n=>`用星辰兑换 ${n} 次十连`,s=>tn('exchange')),
  countTrack('total','奖杯',n=>`获得 ${n} 个奖杯`,s=>s.total),
];
const stepGoal=(track,k)=>track.steps[k]?.[0]??1,stepGrade=(track,k)=>k<0?-1:(track.steps[k]?.[1]??0);
const trophyMemo=new Map();
function trophyStats(){
  const facts=save.keys.map(key=>{
    let m=trophyMemo.get(key);
    if(!m){const card=window.XR_CARDS&&XR_CARDS.isXR(key)?XR_CARDS.person(key).anime:ANIME.card(key);if(!card)return null;m=TROPHY.facts(card);trophyMemo.set(key,m);}
    return m;
  }).filter(Boolean);
  return {...TROPHY.stats(facts),total:0};
}
function trophyStates(){
  const stats=trophyStats(),state=track=>{
    const value=track.value(stats)||0,reached=track.steps.filter(([n])=>value>=n).length;
    if(track.retired){
      if(!reached)return null;
      track={...track,steps:track.steps.slice(0,reached)};
    }
    const done=reached>=track.steps.length,level=Math.min(reached,track.steps.length-1),target=stepGoal(track,level);
    return {track,value,reached,done,level,target,ratio:done?1:Math.min(1,value/target)};
  };
  const rest=TROPHY_TRACKS.filter(t=>t.id!=='total').map(state).filter(Boolean);
  stats.total=rest.reduce((n,s)=>n+s.reached,0);
  return [...rest,state(TROPHY_TRACKS.find(t=>t.id==='total'))];
}
let cupSeq=0;
const cupIcon=level=>{
  const g=Math.min(Math.max(level,0),TROPHY_GRADES.length-1),rainbow=g===4,id='cupg'+(++cupSeq),[a,b]=TROPHY_GRADES[g],fill=rainbow?`url(#${id})`:a,line=rainbow?'#8a63d2':b;
  // rainbow cups use the UR look: the holo colours slide across, with a sweep of light
  const defs=rainbow?`<defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="0" spreadMethod="repeat">${['#ff3d7f','#ff9f0a','#f5c400','#18c98f','#2f9bff','#a855f7','#ff3d7f'].map((c,i)=>`<stop offset="${(i/6).toFixed(3)}" stop-color="${c}"/>`).join('')}<animateTransform attributeName="gradientTransform" type="translate" from="0 0" to="-1 0" dur="2.6s" repeatCount="indefinite"/></linearGradient><linearGradient id="${id}s" x1="0" y1="0" x2="1" y2="0"><stop offset=".3" stop-color="#fff" stop-opacity="0"/><stop offset=".46" stop-color="#fff" stop-opacity=".72"/><stop offset=".52" stop-color="#fff" stop-opacity=".25"/><stop offset=".66" stop-color="#fff" stop-opacity="0"/><animateTransform attributeName="gradientTransform" type="translate" values="-1 0;1.2 0;1.2 0" keyTimes="0;.6;1" dur="2.6s" repeatCount="indefinite"/></linearGradient></defs>`:'';
  const bowl='M9 5h14v7a7 7 0 0 1-14 0z',base='M11.200 23h9.600a1.200 1.200 0 0 1 1.200 1.200v1.200a1.200 1.200 0 0 1-1.200 1.200h-9.600a1.200 1.200 0 0 1-1.200-1.200v-1.200a1.200 1.200 0 0 1 1.200-1.200z';
  const shine=rainbow?`<path d="${bowl}" fill="url(#${id}s)"/><path d="${base}" fill="url(#${id}s)"/>`:'';
  return `<svg class="cup${rainbow?' rainbow':''}" viewBox="0 0 32 32" aria-hidden="true">${defs}<path d="M9 7H5.500c0 4 1.600 6.400 4.600 6.900M23 7h3.500c0 4-1.600 6.400-4.600 6.900" fill="none" stroke="${line}" stroke-width="2" stroke-linecap="round"/><path d="${bowl}" fill="${fill}" stroke="${line}" stroke-width="1"/><path d="M14.200 18.500h3.600l.7 4.500h-5z" fill="${line}"/><path d="${base}" fill="${fill}" stroke="${line}" stroke-width="1"/>${shine}<path d="M12 7.500v4.500a4 4 0 0 0 1.600 3.200" fill="none" stroke="#ffffffc0" stroke-width="1.400" stroke-linecap="round"/></svg>`;
};
// ---- banner ----
const trophyBanner=byId('trophyBanner');let bannerQueue=[],bannerBusy=false;var dockCharges=[];
// trophies charge the level bar too: from the banner when the player is home, otherwise from the trophy entry on the way back
function dockToQueue(){flushTrophyExp();}
function nextBanner(){
  if(bannerBusy||!bannerQueue.length)return;
  const {track,level}=bannerQueue.shift();bannerBusy=true; // notification timing is independent of experience
  trophyBanner.innerHTML=`${cupIcon(stepGrade(track,level))}<span class="tb-text"><b>${track.name}</b><i>${track.goal(stepGoal(track,level))}</i></span>`;
  trophyBanner.classList.toggle('passive',!!ten);trophyBanner.hidden=false;void trophyBanner.offsetWidth;trophyBanner.classList.add('in');sfx('fav');
  setTimeout(()=>{trophyBanner.classList.remove('in');setTimeout(()=>{trophyBanner.hidden=true;bannerBusy=false;nextBanner();},420);},2600);
}
// in the ten-pull (grid or a card opened from it) the banner is only shown: taps go through to the buttons under it
trophyBanner.addEventListener('click',()=>{if(!opening&&!ten&&(screen!=='result'||!revealQueue.length))showTrophies();});
function checkTrophies(quiet=false){
  if(!trophyReady)return null;
  const states=trophyStates();let changed=false;
  for(const s of states){
    const seen=save.trophy.seen[s.track.id]??0;
    if(s.reached>seen){
      save.trophy.seen[s.track.id]=s.reached;changed=true;
      if(!quiet){for(let step=seen;step<s.reached;step++){const tier=stepGrade(s.track,step),before=save.level.lv;gainExp(tier);if(save.level.lv>before)trophyUpgradePending=true;dockCharges.push(chargeItem(tier,'dock','奖杯'));}bannerQueue.push({track:s.track,level:s.reached-1});}
    }
  }
  if(changed){storeSave();nextBanner();flushTrophyExp();}
  if(screen==='trophy')renderTrophies(states);
  return states;
}
function trophyBump(field){if(!trophyReady)return;save.trophy.n[field]=tn(field)+1;storeSave();checkTrophies();}
function trophyDay(){ // called when a pack is opened
  const today=dayKey(),t=save.trophy;if(!t?.n||t.day===today)return;
  const y=new Date();y.setDate(y.getDate()-1);
  t.n.streak=t.day===dayKey(y)?tn('streak')+1:1;t.day=today;
}
function trophyOnPack(packKey,people){ // counted at the tear; banners wait for the last card
  const t=save.trophy;if(!t?.n)return;
  const name=String(packKey).split(':')[0],kind=packKind(packKey),n=t.n,add=k=>{n[k]=(n[k]??0)+1;};
  if(!t.kinds.includes(name))t.kinds.push(name);
  if(packCards(packKey)===10)add('ten');if(kind.shelf==='gold')add('gold');if(kind.shelf==='blue'||kind.shelf==='purple')add('blue');
  if(people.filter(p=>p.tier>=2).length>=2)add('twin');
  // 非酋 (a run of N-only packs) was dropped on 12-07: too hard under the SR pity, it only rewarded hoarding packs
  if(people.every(p=>p.tier===0))n.hot=0;else{add('hot');n.hotMax=Math.max(n.hotMax??0,n.hot);}
  const h=new Date().getHours();if(h<5)add('night');else if(h<8)add('dawn');
}
// ---- the trophy screen ----
function renderTrophies(states=trophyStates()){
  const rows=states.slice().sort((a,b)=>a.done-b.done||b.ratio-a.ratio||b.reached-a.reached);
  const got=states.reduce((n,s)=>n+s.reached,0),all=states.reduce((n,s)=>n+s.track.steps.length,0);
  byId('trophyCount').innerHTML=`<b>${got}</b> / ${all}`;
  byId('trophyList').innerHTML=rows.map((s,i)=>{
    const {track}=s,pips=track.steps.map((_,k)=>`<i class="${k<s.reached?'on':''}"></i>`).join('');
    return `<div class="trophy-row${s.done?' done':''}${s.reached?'':' none'}" style="--i:${Math.min(i,14)}">${cupIcon(stepGrade(track,s.reached-1))}<div class="t-main"><div class="t-head"><b>${track.name}</b><span class="t-pips">${pips}</span></div><div class="t-goal">${track.goal(s.target)}</div>${s.done?'':`<div class="t-bar"><i style="width:${Math.round(s.ratio*100)}%"></i></div>`}</div>${s.done?'':`<span class="t-num">${number(Math.min(s.value,s.target))}/${number(s.target)}</span>`}</div>`;
  }).join('');
}
function showTrophies(){
  if(opening||chestBusy||screen==='trophy')return;
  sfx('nav');show('trophy');renderTrophies(checkTrophies());
}
byId('trophyButton').addEventListener('click',showTrophies);
document.body.dataset.screen??=screen;
trophyReady=true;
checkTrophies(trophyFirstRun);
if(!save.draws&&!save.keys.length&&pending&&pending.tier>0&&!packKind(save.currentPack).famous){pending=null;save.pending=null;createPending();}
document.addEventListener('keydown',event=>{if(event.key==='Tab')document.body.classList.add('kbd');});document.addEventListener('pointerdown',()=>document.body.classList.remove('kbd'));

/* Batch lock is intentionally active only for the chest collection sequence; a tap there skips the show (skipChest). */
{
  // the tap that skips the show is swallowed to its end (up and click), so it never presses what lies under it
  let swallow=false,swallowTimer=0;
  const stop=e=>{
    if(!e.isTrusted||!chestBusy&&!swallow)return;
    if(e.cancelable)e.preventDefault();e.stopImmediatePropagation();
    if(chestBusy&&(e.type==='pointerdown'||e.type==='keydown'&&[' ','Enter','Escape'].includes(e.key))&&skipChest()){
      swallow=true;clearTimeout(swallowTimer);swallowTimer=setTimeout(()=>{swallow=false;},e.type==='keydown'?300:1500);
    }
    if(swallow&&(e.type==='pointerup'||e.type==='keyup')){clearTimeout(swallowTimer);swallowTimer=setTimeout(()=>{swallow=false;},350);}
  };
  for(const type of ['pointerdown','pointerup','pointermove','touchstart','touchmove','touchend','click','dblclick','contextmenu','wheel','keydown','keyup'])
    document.addEventListener(type,stop,{capture:true,passive:false});
}
/* Mobile home buttons: dispatch one click at touch-end, instead of depending on Safari's delayed/suppressed compatibility click. */
{
  const selector='#homeView button:not(#pouch),#soundButton,#sharedDock button';
  let tap=null,lastTap=null;
  const eligible=b=>b instanceof HTMLButtonElement&&!b.disabled&&!b.closest('[hidden]')&&getComputedStyle(b).visibility==='visible';
  document.addEventListener('touchstart',e=>{
    tap=null;if(chestBusy||!Object.prototype.hasOwnProperty.call(tabIds,screen)||dialog.open||!levelDialog.hidden||e.touches.length!==1)return;
    const b=e.target.closest?.(selector);if(!eligible(b))return;
    const t=e.changedTouches[0];if(t)tap={b,id:t.identifier,x:t.clientX,y:t.clientY};
  },{capture:true,passive:true});
  document.addEventListener('touchmove',e=>{
    if(!tap)return;const t=[...e.touches].find(t=>t.identifier===tap.id);
    if(e.touches.length!==1||!t||Math.hypot(t.clientX-tap.x,t.clientY-tap.y)>14)tap=null;
  },{capture:true,passive:true});
  document.addEventListener('touchcancel',()=>{tap=null;},{capture:true,passive:true});
  document.addEventListener('touchend',e=>{
    const a=tap;tap=null;if(!a||chestBusy||!Object.prototype.hasOwnProperty.call(tabIds,screen)||dialog.open||!levelDialog.hidden||e.touches.length||!eligible(a.b))return;
    const t=[...e.changedTouches].find(t=>t.identifier===a.id);if(!t||Math.hypot(t.clientX-a.x,t.clientY-a.y)>14)return;
    const r=a.b.getBoundingClientRect();if(t.clientX<r.left-8||t.clientX>r.right+8||t.clientY<r.top-8||t.clientY>r.bottom+8)return;
    if(e.cancelable)e.preventDefault();
    lastTap={b:a.b,at:performance.now()};a.b.click();
  },{capture:true,passive:false});
  document.addEventListener('click',e=>{
    if(e.isTrusted&&lastTap&&performance.now()-lastTap.at<750&&e.target.closest?.(selector)===lastTap.b){lastTap=null;if(e.cancelable)e.preventDefault();e.stopImmediatePropagation();}
  },{capture:true});
}
/* Game-only gesture guard: native single-finger taps/scroll remain untouched. */
{
  const stopDefault=e=>{if(e.cancelable)e.preventDefault();};
  for(const event of ['gesturestart','gesturechange','gestureend'])document.addEventListener(event,stopDefault,{capture:true,passive:false});
  for(const event of ['touchstart','touchmove'])document.addEventListener(event,e=>{if(e.touches.length>1)stopDefault(e);},{capture:true,passive:false});
}

/* ---------- about ---------- */
const paintAboutButton=()=>{
  const button=byId('aboutButton');
  button.innerHTML=icon('info');
  button.setAttribute('aria-label','关于');
};
/* ---------- 新版本提示 ----------
   A page keeps running the code it loaded until it reloads. The deployed site carries its version (anime-boot.js,
   window.ANIME_VERSION) and publishes the live one in version.json; on returning to the page and every 10 minutes the
   page compares them and, once a newer version is out, shows a bar to reload. The save is already in localStorage.
   Local runs have no version and never check. */
const UPDATE_EVERY=10*60*1000;
let updateShown=false,updateChecked=0;
function checkUpdate(){
  const mine=window.ANIME_VERSION;
  if(!mine||updateShown||document.hidden||Date.now()-updateChecked<60*1000)return;
  updateChecked=Date.now();
  fetch('version.json',{cache:'no-store'}).then(r=>r.ok?r.json():null).then(live=>{
    if(!live?.v||live.v===mine||updateShown)return;
    updateShown=true;
    const bar=document.createElement('div');
    bar.className='update-bar';bar.setAttribute('role','status');
    bar.innerHTML='<span>游戏有新版本</span><button type="button" class="claim">刷新</button><button type="button" class="update-later" aria-label="稍后">稍后</button>';
    bar.querySelector('.claim').addEventListener('click',()=>{storeSave();location.reload();});
    bar.querySelector('.update-later').addEventListener('click',()=>bar.remove());
    document.body.appendChild(bar);
  }).catch(()=>{});
}
document.addEventListener('visibilitychange',checkUpdate);
setInterval(checkUpdate,UPDATE_EVERY);
setTimeout(checkUpdate,30*1000);
const ABOUT_INFO={title:'说明',
    body:['<b>四百一十六分之一</b>：开卡包，把喜欢的爱豆抽回家。卡池是粉丝整理的 416 位韩流偶像（男团、女团、solo，含已解散与前成员）。',
      '本作为纯个人娱乐的本地改造版，无广告、不收费、不联网上传任何数据，仅供自娱自乐。',
      '开包、抽卡、图鉴、奖杯、市场和礼物都在浏览器里直接完成，不需要账号，也不连接服务器；卡片和进度都保存在这台设备上。',
      '市场每 5 分钟换一批货，基础包每 2 分钟可以领一次，礼物每天可以领 3 份。',
      '玩法与灵感致谢原作《四万分之一》（B站：步尘烟），玩法致敬 100bcards.com 及开源移植版《1000亿分之一》。',
      '爱豆名单、应援色与资料为粉丝整理的公开信息，卡面为应援色渐变原创绘制，不含任何照片；相关名称与角色版权归所属公司及本人所有。',
      '这个版本的存档和原版分开保存，互不影响。']};
function showAbout(){
  const info=ABOUT_INFO;
  openDialog(info.title,info.body.map(line=>`<p>${line}</p>`).join(''));
}
byId('aboutButton').addEventListener('click',()=>{
  sfx('nav');
  showAbout();
});

/* ---------- 存档数据：导出 / 导入 / 清除 ---------- */
const paintDataButton=()=>{const button=byId('dataButton');button.innerHTML=icon('file');button.setAttribute('aria-label','存档数据');};
let dataClearArmed=false;
function saveSummary(){
  return `已收录 ${save.keys.length} 张卡 · 等级 ${save.level.lv} · 已开启 ${save.draws} 包`;
}
function savePayload(){
  let data={};
  try{data=JSON.parse(localStorage.getItem(STORE)||'{}')||{};}catch{}
  return {app:'kpop-gacha',kind:'save',v:1,exported:new Date().toISOString(),data};
}
function openData(){
  dataClearArmed=false;
  openDialog('存档数据',`<p class="gift-lead">${'换浏览器、换设备时，用这里把存档搬过去。'}</p><p class="data-summary">${saveSummary()}</p><textarea class="gift-input data-box" id="dataBox" rows="3" spellcheck="false" placeholder="${'导出的数据会出现在这里；也可以把别处导出的数据粘进来'}"></textarea><div class="share-actions"><button type="button" class="claim" data-data="export">${'导出并复制'}</button><button type="button" class="claim" data-data="download">${'下载文件'}</button></div><div class="share-actions"><button type="button" class="claim" data-data="import">${'导入这份数据'}</button><button type="button" class="claim" data-data="pick">${'选择文件'}</button></div><div class="share-actions"><button type="button" class="claim danger" id="dataClear" data-data="clear">${'清除数据'}</button></div><p class="gift-message" id="dataMessage" role="status"></p><input type="file" id="dataFile" accept=".json,.txt,application/json,text/plain" hidden>`);
}
function dataSay(text){const el=byId('dataMessage');if(el)el.textContent=text;}
async function exportToBox(){
  const text=JSON.stringify(savePayload()),box=byId('dataBox');
  box.value=text;box.scrollTop=0;
  let ok=false;
  try{await navigator.clipboard.writeText(text);ok=true;}catch{}
  if(!ok){box.focus();box.select();try{ok=document.execCommand('copy');}catch{}}
  dataSay(ok?'已复制到剪贴板，存到云笔记或发给自己就行。':'复制失败，请手动全选文本框内容复制。');
}
function downloadSave(){
  const text=JSON.stringify(savePayload()),blob=new Blob([text],{type:'application/json'});
  const d=new Date(),pad=n=>String(n).padStart(2,'0');
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob);
  a.download=`anime-gacha-save-${d.getFullYear()}${pad(d.getMonth()+1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}.json`;
  document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),4000);
  dataSay('文件已开始下载。');
}
function applyImported(text){
  let obj;
  try{obj=JSON.parse(String(text).trim());}catch{dataSay('这不是有效的存档数据（JSON 解析失败）。');return false;}
  if(obj&&typeof obj==='object'&&'app' in obj&&obj.app!=='kpop-gacha'){dataSay('这是其他游戏的存档，不能导入。');return false;}
  const data=obj&&obj.kind==='save'&&obj.data?obj.data:obj;
  if(!data||typeof data!=='object'||Array.isArray(data)){dataSay('这不是有效的存档数据。');return false;}
  if(!Array.isArray(data.keys)&&!data.level&&!data.packs){dataSay('这份数据里没有卡片/等级信息。');return false;}
  try{localStorage.setItem(STORE,JSON.stringify(data));}catch{dataSay('写入失败，浏览器可能禁止了本地存储。');return false;}
  dataSay('导入成功，正在重新载入…');
  setTimeout(()=>location.reload(),650);
  return true;
}
dialog.addEventListener('click',event=>{
  const button=event.target.closest('[data-data]');
  if(!button)return;
  const action=button.dataset.data;
  if(action==='export'){exportToBox();return;}
  if(action==='download'){downloadSave();return;}
  if(action==='pick'){byId('dataFile').click();return;}
  if(action==='import'){applyImported(byId('dataBox').value);return;}
  if(action==='clear'){
    if(!dataClearArmed){
      dataClearArmed=true;
      button.classList.add('armed');
      button.textContent='再点一次确认清除';
      dataSay('清除会删掉全部卡片、等级和进度，且无法恢复。');
      return;
    }
    try{localStorage.removeItem(STORE);}catch{}
    dataSay('已清除，正在重新载入…');
    setTimeout(()=>location.reload(),500);
  }
});
dialog.addEventListener('change',event=>{
  if(event.target.id!=='dataFile')return;
  const file=event.target.files?.[0];
  event.target.value='';
  if(!file)return;
  file.text().then(text=>applyImported(text)).catch(()=>dataSay('读取文件失败。'));
});
byId('dataButton').addEventListener('click',()=>{sfx('nav');openData();});
paintDataButton();
paintAboutButton();
// the title shrinks to stay on one line on narrow screens
function fitTitle(){
  const h=byId('gameTitle');h.style.fontSize='';
  const room=document.documentElement.clientWidth-32,r=document.createRange();r.selectNodeContents(h);
  let size=parseFloat(getComputedStyle(h).fontSize);
  for(let n=0;n<30&&r.getBoundingClientRect().width>room&&size>18;n++){size-=1;h.style.fontSize=size+'px';}
}
addEventListener('resize',fitTitle);
// dock labels shrink to stay inside their buttons on narrow screens
function fitDock(){
  const entries=[...document.querySelectorAll('.home-entries .entry:not([hidden])')];
  entries.forEach(e=>e.style.fontSize='');
  if(!entries.length)return;
  let size=parseFloat(getComputedStyle(entries[0]).fontSize);
  const over=()=>entries.some(e=>e.scrollWidth>e.clientWidth+1);
  for(let n=0;n<14&&over()&&size>9;n++){size-=.5;entries.forEach(e=>e.style.fontSize=size+'px');}
}
addEventListener('resize',fitDock);
updateSharedDock(screen);
fitTitle();
fitDock();
window.requestIdleCallback?.(warmCardBacks);

/* ---------- ?sheet: every pack cover and card back on one page, for checking the art ---------- */
if(new URLSearchParams(location.search).has('sheet')){
  const keys=[...Object.keys(PACK_KINDS).filter(k=>!AnimePool.WORK_KINDS.has(k)).map(k=>`${k}:${PACK_KINDS[k].famous?1:k==='mega'?10:3}`),...ANIME.workCandidates().slice(0,3).flatMap(w=>[`work:3:${w}`,`workRare:3:${w}`]),...ANIME.workCandidates().slice(30,33).map(w=>`work:10:${w}`)];
  const sheet=document.createElement('div');sheet.className='art-sheet';
  const paint=()=>{
    sheet.innerHTML=`<div class="art-sheet-row">${['base','sr','ssr','ur'].map(k=>`<figure><canvas data-back="${k}" width="200" height="${k==='ur'?500:400}"></canvas><figcaption>卡背 ${k}</figcaption></figure>`).join('')}</div>`+
      `<div class="art-sheet-grid">${keys.map(k=>`<figure><img src="${packThumb(k)}" alt=""><figcaption>${safe(k)}</figcaption></figure>`).join('')}</div>`;
    sheet.querySelectorAll('[data-back]').forEach(c=>drawCardBack(c,c.dataset.back));
  };
  document.documentElement.classList.add('sheet-mode');document.body.appendChild(sheet);paint();
  let again=0;document.addEventListener('workart',()=>{clearTimeout(again);again=setTimeout(paint,300);});
}

})();
