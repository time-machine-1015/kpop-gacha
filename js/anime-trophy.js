/* Anime trophies: the ladders and the collection statistics they read, fitted to what the card pool can give.
   Pure logic, no DOM: the page gets `window.AnimeTrophy`; node gets `module.exports`. */
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.AnimeTrophy=api;
})(typeof self!=='undefined'?self:this,function(){
'use strict';

// A rung is [goal, grade]; grade 0 white, 1 blue, 2 purple, 3 orange, 4 rainbow. Hard goals start on a higher grade.
const TW=0,TB=1,TP=2,TO=3,TX=4;
// The original ladders. Those in POOL_STATS are capped by the card pool and fitted by fitSteps.
const STEPS={
  open:[[50,TW],[300,TB],[1000,TP],[2500,TO],[3600,TX]],
  cards:[[50,TW],[300,TB],[1000,TP],[2500,TO],[3600,TX]],
  level:[[10,TW],[30,TB],[80,TP],[110,TO],[160,TX]],
  r:[[10,TW],[100,TB],[300,TP],[800,TO],[1200,TX]],
  sr:[[1,TW],[20,TB],[80,TP],[250,TO],[350,TX]],
  ssr:[[1,TB],[5,TP],[15,TO],[25,TX]],
  ur:[[1,TP],[3,TO],[6,TX]],
  rainbow:[[5,TP]],
  places:[[20,TW],[40,TB],[55,TP],[63,TO],[66,TX]],
  home:[[30,TW],[100,TB],[250,TP],[450,TO],[500,TX]],
  eras:[[10,TW],[50,TB],[150,TP],[350,TO],[480,TX]],
  old:[[10,TW],[50,TB],[150,TP],[400,TO],[480,TX]],
  now:[[10,TW],[40,TB],[120,TP],[300,TO],[350,TX]],
  roles:[[40,TW],[80,TB],[110,TP],[135,TO],[145,TX]],
  elders:[[5,TW],[20,TB],[60,TP],[150,TO],[180,TX]],
  century:[[1,TP],[3,TO],[5,TX]],
  babies:[[30,TW],[150,TB],[500,TP],[1200,TO],[1500,TX]],
  talents:[[60,TW],[120,TB],[170,TP],[200,TO],[212,TX]],
  gifted:[[10,TW],[60,TB],[250,TP],[700,TO],[900,TX]],
  genius:[[1,TB],[5,TP],[12,TO],[15,TX]],
  peak:[[1,TB],[10,TP],[40,TO],[60,TX]],
  hex:[[1,TB],[10,TP],[40,TO],[70,TX]],
  body:[[20,TW],[100,TB],[300,TP],[800,TO],[1200,TX]],
  mind:[[20,TW],[100,TB],[300,TP],[800,TO],[1200,TX]],
  joy:[[20,TW],[100,TB],[250,TP],[700,TO],[960,TX]],
  fame:[[1,TB],[3,TP],[8,TO],[12,TX]],
  looks:[[10,TW],[60,TB],[200,TP],[500,TO],[720,TX]],
  luck:[[5,TW],[20,TB],[60,TP],[150,TO],[210,TX]],
  kinds:[[3,TW],[10,TB],[25,TP],[40,TO],[55,TX]],
  ten:[[1,TB],[5,TP],[20,TO],[30,TX]],
  gold:[[1,TW],[5,TB],[15,TP],[30,TO],[36,TX]],
  blue:[[3,TW],[15,TB],[50,TP],[120,TO],[150,TX]],
  twin:[[1,TB],[5,TP],[15,TO],[24,TX]],
  hot:[[3,TW],[5,TB],[7,TP],[9,TO],[10,TX]],
  night:[[1,TB],[20,TP],[60,TO],[90,TX]],
  dawn:[[1,TB],[20,TP],[60,TO],[90,TX]],
  streak:[[2,TW],[4,TB],[7,TP],[14,TO],[20,TX]],
  market:[[10,TW],[40,TB],[100,TP],[250,TO],[300,TX]],
  refresh:[[5,TW],[20,TB],[60,TP],[150,TO],[180,TX]],
  past:[[1,TB],[5,TP],[15,TO],[24,TX]],
  namesake:[[1,TB],[5,TP],[15,TO],[24,TX]],
  fav:[[5,TW],[20,TB],[50,TP],[100,TO],[120,TX]],
  shares:[[1,TW],[5,TB],[20,TP],[50,TO],[60,TX]],
  gifts:[[1,TB],[5,TP],[15,TO],[24,TX]],
  ads:[[3,TW],[10,TB],[30,TP],[80,TO],[120,TX]],
  stardust:[[100,TW],[1000,TB],[5000,TP],[20000,TO],[50000,TX]],
  exchange:[[1,TW],[5,TB],[20,TP],[50,TO],[100,TX]],
  total:[[20,TW],[50,TB],[90,TP],[140,TO],[190,TX]],
};
const ATTR_TRACKS=['body','mind','joy','fame','looks','luck']; // attribute slots 0..5
// The statistic behind each pool-capped ladder.
const POOL_STATS={
  cards:s=>s.cards,r:s=>s.tiers[1],sr:s=>s.tiers[2],ssr:s=>s.tiers[3],ur:s=>s.tiers[4],rainbow:s=>s.tiers.filter(Boolean).length,
  places:s=>s.places,home:s=>s.placeMax,eras:s=>s.eraMin,old:s=>s.old,now:s=>s.now,roles:s=>s.years,elders:s=>s.elders,century:s=>s.century,
  babies:s=>s.babies,talents:s=>s.talents,gifted:s=>s.gifted,genius:s=>s.genius,peak:s=>s.peak,hex:s=>s.hex,
  ...Object.fromEntries(ATTR_TRACKS.map((id,i)=>[id,s=>s.attr[i]])),
};
// Era bounds, the Kpop generations: [from, to) by the group's debut year.
const ERAS=[[null,2000],[2000,2010],[2010,2020],[2020,null]];
const eraOf=year=>year==null?-1:ERAS.findIndex(([from,to])=>(from===null||year>=from)&&(to===null||year<to));
const FAMOUS_TOP=80,HEX_MIN=60,ATTR_TOP=.01,PEAK_TOP=.001;

// Keep a ladder's shape under a cap: goals above the cap scale down so the top rung is the cap, each rung still above
// the one before. A ladder already under its cap stays as it is.
function fitSteps(steps,max){
  const top=steps.at(-1)[0];
  if(max==null||top<=max)return steps.map(step=>step.slice());
  const goals=steps.map(([g])=>Math.max(1,Math.round(g*max/top)));
  for(let k=1;k<goals.length;k++)goals[k]=Math.max(goals[k],goals[k-1]+1);
  goals[goals.length-1]=Math.min(goals.at(-1),max);
  for(let k=goals.length-2;k>=0;k--)goals[k]=Math.min(goals[k],goals[k+1]-1);
  return steps.map(([,grade],k)=>[goals[k],grade]).filter(([g])=>g>=1);
}
// Talents of a card with their rarity: the first at the card's tier, the others one tier lower (at least R).
const talentTiers=card=>card.talents.map((name,i)=>[name,Math.max(1,card.tier-(i?1:0))]);

function createTrophies(pool){
  // Attribute goals: the value at the pool's top 1% of each slot (the original's "reaches R"), and its top 0.1% for
  // the 极致 ladder (the original's "reaches SSR"); anime attributes stop at 100, the original's lines do not.
  const N=pool.size,slots=Array.from({length:6},()=>new Uint8Array(N));
  for(let i=0;i<N;i++)pool.attributesAt(i).forEach((v,k)=>{slots[k][i]=v;});
  const at=(list,share)=>{const sorted=list.slice().sort().reverse();return sorted[Math.min(N-1,Math.floor(N*share))];};
  const attrHigh=slots.map(list=>at(list,ATTR_TOP)),peakHigh=slots.map(list=>at(list,PEAK_TOP));

  function facts(card){
    const a=card.attributes;
    return {tier:card.tier,work:card.workIndex,year:card.year,era:eraOf(card.year),rank:card.rank,workRank:card.workRank,
      attr:a.map((v,k)=>v>=attrHigh[k]),peak:a.some((v,k)=>v>=peakHigh[k]),hex:Math.min(...a)>=HEX_MIN,talents:talentTiers(card)};
  }
  // Collection statistics over a list of card facts (each card counted once).
  function stats(list){
    const s={cards:0,tiers:[0,0,0,0,0],attr:[0,0,0,0,0,0],old:0,now:0,elders:0,century:0,babies:0,gifted:0,genius:0,peak:0,hex:0};
    const works=new Map(),years=new Set(),talents=new Set(),eras=[0,0,0,0];
    for(const m of list){
      s.cards++;s.tiers[m.tier]++;works.set(m.work,(works.get(m.work)??0)+1);
      if(m.era>=0)eras[m.era]++;
      if(m.year!=null){years.add(m.year);if(m.year<2000)s.old++;if(m.year>=2020)s.now++;}
      if(m.rank<=FAMOUS_TOP)s.elders++;if(m.rank<=10)s.century++;if(m.workRank===1)s.babies++;
      m.attr.forEach((on,i)=>{if(on)s.attr[i]++;});if(m.peak)s.peak++;if(m.hex)s.hex++;
      if(m.talents.length>=3)s.gifted++;for(const [name,tier] of m.talents){talents.add(name);if(tier>=3)s.genius++;}
    }
    s.places=works.size;s.placeMax=Math.max(0,...works.values());s.eraMin=Math.min(...eras);s.years=years.size;s.talents=talents.size;
    if(list.length===0)s.eraMin=0; // an empty collection has every era empty
    return s;
  }
  // The most each ladder can reach: the statistics of the whole pool.
  const all=[];for(let i=0;i<N;i++)all.push(facts(pool.card(pool.idAt(i))));
  const best=stats(all);
  const limits=Object.fromEntries(Object.entries(POOL_STATS).map(([id,get])=>[id,get(best)]));
  const fitted=Object.fromEntries(Object.entries(STEPS).map(([id,steps])=>[id,fitSteps(steps,limits[id])]));
  return {facts,stats,limits,attrHigh,peakHigh,steps:id=>fitted[id],value:(id,s)=>POOL_STATS[id]?.(s)};
}

return {TW,TB,TP,TO,TX,STEPS,POOL_STATS,ATTR_TRACKS,ERAS,eraOf,fitSteps,talentTiers,createTrophies};
});
