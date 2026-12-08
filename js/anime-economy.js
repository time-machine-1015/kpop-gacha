/* Kpop gacha economy: the odds by level, the pity counters, 星辰 for duplicates, the ten-pull rule, the 星辰 shop
   (prices, buying a card, no exp for what 星辰 buys) and when a parked pack is drawn again.
   Pure logic, no DOM: the page gets `window.AnimeEconomy`; node gets `module.exports`. */
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.AnimeEconomy=api;
})(typeof self!=='undefined'?self:this,function(){
'use strict';

// The odds rise with the level: fast early, slower later, towards a limit they never reach.
// In percent, per tier: start + (limit - start) * (1 - e^(-k * (level - 1))) for SR / SSR / UR; R stays fixed, N is the
// rest. Level 1: N 45 / R 28 / SR 17 / SSR 7 / UR 3; limit: N 30 / R 25 / SR 22 / SSR 15 / UR 8.
// (Fitted to the small 416-idol pool: with fewer idols every tier is worth more, so UR starts and lands higher
// than the original game's 1 / 3.)
const ODDS_START=Object.freeze([45,28,17,7,3]);
const ODDS_LIMIT=Object.freeze([30,25,22,15,8]);
const ODDS_K=0.0246;
function levelOdds(lv){
  const level=Number.isFinite(lv)&&lv>1?lv:1,f=-Math.expm1(-ODDS_K*(level-1));
  const odds=ODDS_START.map((start,t)=>t<2?start:start+(ODDS_LIMIT[t]-start)*f);
  odds[0]=100-odds[1]-odds[2]-odds[3]-odds[4];
  return odds;
}
// Name packs keep the weights they had (two thirds N, the rest in old plan A's proportions) at every level, as in the
// original, where name packs never followed the level: a name still leads to the same past life.
const NAME_PACK_WEIGHTS=Object.freeze([898,300,120,25,4]);
// Pity: an SR or better within 10 draws, an SSR or better within 50, a UR within 50 before the first one and 80 after
// (the UR pity was 100 / 150 in round 2; the owner shortened it for more frequent hits).
const PITY=Object.freeze({sr:10,ssr:50,urFirst:50,ur:80});
// A card the player already has turns into 星辰.
const STARDUST=Object.freeze([1,2,5,20,100]);
const TEN_PULL_COST=100;
const TEN=10;
// The 星辰 shop: random and rotating work ten-pulls at 100, a work of the player's choice at 150, and a card the player
// does not have yet bought outright (SR 150 / SSR 400 / UR 1,200; N and R are not for sale).
// 自选作品十连: 150 for a work with SR or better, 30 for one with only N and R (its ten return far less: about 15 星辰
// with every card owned). 指定兑换 sells every tier, N and R included (half the pool is in works without SR).
const SHOP=Object.freeze({random:TEN_PULL_COST,shelfWork:TEN_PULL_COST,pickWork:150,pickWorkPlain:30,card:Object.freeze([20,50,150,400,1200])});
const pickWorkPrice=hasRare=>hasRare?SHOP.pickWork:SHOP.pickWorkPlain;
const cardPrice=tier=>SHOP.card[tier]||0;
// The packs the shop sells: `base:10` (random) and `work:10:<work>`. Nothing else gives these keys.
const isStardustPack=key=>key==='base:10'||String(key).startsWith('work:10:');
// Cards bought with 星辰 give no exp (so no level and no chest): otherwise buying a small work's ten-pull over and over
// would return more 星辰 than it costs. They still count as duplicates, into the collection and the trophies.
const packGivesExp=key=>!isStardustPack(key);

function weighted(weights,rng){
  const total=weights.reduce((a,b)=>a+b,0);
  let value=rng()*total;
  for(let t=0;t<weights.length;t++){if(weights[t]>0&&(value-=weights[t])<0)return t;}
  return weights.findLastIndex(w=>w>0);
}
// A pack's tier weights. `kindWeights` are the pack's original weights: a 0 there drops the tier (a rare pack has no N).
// `present` says which tiers the pack's cards have; tiers it lacks are dropped too, so the rest keep the level odds'
// proportions and a work pack only gives that work's characters. `floor` is a forced lowest tier (a pity or the
// ten-pull rule, lowered first by packFloor to what the pack has): the forced tiers split by the level odds over the
// ones this pack has. Only a pack with none of its kind's tiers keeps its kind's weights (the draw then gives the pack's
// highest tier). `odds` are levelOdds(the player's level).
function packWeights(kindWeights,present,floor=0,odds=levelOdds(1)){
  const own=odds.map((p,t)=>kindWeights[t]>0?p:0);
  if(!present)return own;
  const there=own.map((w,t)=>present[t]?w:0);
  return there.some((w,t)=>w>0&&t>=floor)?there:own;
}
// A forced tier a pack does not have becomes the pack's highest tier, so the ten-pull rule never hands out a card from
// another work: a work without SSR gives its own best card on the tenth. (A pity no longer comes here lowered:
// pityFloor holds it back in a pack without its tier.) `present` as for packWeights.
// A pack that lacks the floor's tier but has a better one (a work with a UR and no SSR) gets the best tier below the
// floor instead: a forced tier is never pushed up to a rarer one (that made every 十连 of such a work a UR).
function packFloor(floor,present){
  if(!floor||!present||present[floor])return floor;
  const below=present.slice(0,floor).findLastIndex(Boolean);
  return below<0?floor:below;
}
const newPity=()=>({sr:0,ssr:0,ur:0,urSeen:false});
const count=v=>Number.isSafeInteger(v)&&v>=0?v:0;
const urLimit=p=>p.urSeen?PITY.ur:PITY.urFirst;
// Pity counters from a save. A save from before them starts every counter at 0; `ownsUr` marks a player who already
// pulled a UR, so the later UR pity applies. A counter never passes its pity (it waits one short of it).
function readPity(raw,ownsUr=false){
  const p=raw&&typeof raw==='object'?raw:{},urSeen=p.urSeen===true||!!ownsUr;
  return {sr:Math.min(count(p.sr),PITY.sr-1),ssr:Math.min(count(p.ssr),PITY.ssr-1),ur:Math.min(count(p.ur),urLimit({urSeen})-1),urSeen};
}
// The lowest tier the next draw must reach (0 when no pity is due). A pity fires only in a pack that holds its tier or
// a better one (`present`, the tiers the pack has; null = all): a work without UR never pays a due UR pity with its
// SSR, which would leave the UR counter due and force that SSR on every draw after. The pity waits, one draw short,
// and fires on the first draw from a pack that has the tier. The ten-pull rule raises the floor to SSR for the last
// card of a ten-card pack that has no SSR or better yet; a pack without SSR gives its best tier there (packFloor),
// once per ten-pull.
function pityFloor(p,tenPull=null,present=null){
  const has=t=>!present||present[t]; // the tier itself: a pity is never paid with a rarer card
  if(p.ur+1>=urLimit(p)&&(!present||present[4]))return 4;
  if(p.ssr+1>=PITY.ssr&&has(3))return 3;
  if(tenPull&&tenPull.index===TEN-1&&tenPull.best<3)return 3;
  if(p.sr+1>=PITY.sr&&has(2))return 2;
  return 0;
}
// Roll a tier at or above `floor`. Below the floor nothing counts; the tiers above keep their weights, so a forced
// SSR-or-better splits between SSR and UR by their odds. When the pack has no weight at or above the floor, `odds`
// (the level odds) do.
function rollTier(weights,floor=0,rng=Math.random,odds=levelOdds(1)){
  if(floor>=4)return 4;
  let w=weights.map((x,t)=>t>=floor?x:0);
  if(!w.some(x=>x>0))w=odds.map((x,t)=>t>=floor?x:0);
  return weighted(w,rng);
}
// Count one card into the pity counters; a tier resets its own counter and every one below it. A counter stops one
// short of its pity: a pity held back in a pack without its tier is due on the next draw that can pay it.
function advancePity(p,tier){
  p.sr=tier>=2?0:Math.min(p.sr+1,PITY.sr-1);
  p.ssr=tier>=3?0:Math.min(p.ssr+1,PITY.ssr-1);
  if(tier>=4){p.ur=0;p.urSeen=true;}else p.ur=Math.min(p.ur+1,urLimit(p)-1);
  return p;
}
// How many draws are left until each pity fires (1 = the next draw).
function pityLeft(p){
  return {sr:Math.max(1,PITY.sr-p.sr),ssr:Math.max(1,PITY.ssr-p.ssr),ur:Math.max(1,urLimit(p)-p.ur)};
}
const stardustFor=tier=>STARDUST[tier]??0;
// Collecting one card into a player's state ({keys, dupes, stardust, gacha}): a new card joins the collection, one
// already owned turns into 星辰. A draw moves the pity counters; a card bought outright (`draw: false`) does not.
// Returns the 星辰 it gave (0 for a new card).
function collect(state,key,tier,{draw=true}={}){
  if(draw)advancePity(state.gacha,tier);
  if(!state.keys.includes(key)){state.keys.push(key);return 0;}
  const gain=stardustFor(tier);
  state.dupes[key]=(state.dupes[key]??0)+1;
  state.stardust+=gain;
  return gain;
}
// Buying one card outright: only a card the player does not have, of a tier on sale, with 星辰 enough.
// Returns the price, or the reason it cannot be bought ('owned', 'tier', 'short').
function cardDeal({tier,owned,balance}){
  const cost=cardPrice(tier);
  if(!cost)return {ok:false,reason:'tier',cost:0};
  if(owned)return {ok:false,reason:'owned',cost};
  if(balance<cost)return {ok:false,reason:'short',cost};
  return {ok:true,cost};
}
// Whether a parked, pre-drawn pack keeps its cards when the player comes back to it. `drawnAt` is the pity counters it
// was drawn against, `now` the counters today, `tiers` its cards in order. Unchanged counters keep it. Otherwise it is
// kept unless a pity is involved: one of its cards was forced by a pity due when it was drawn (that pity has been paid
// or moved since, so five parked packs with the UR pity due give one UR, not five), or, counted from today's counters,
// a pity would fall due inside it on a card below that pity's tier. Only then is it drawn again: half-tearing packs to
// see their glow and opening the better one does not reroll the others.
function keepParked(drawnAt,now,tiers){
  if(!drawnAt)return false;
  const same=drawnAt.sr===now.sr&&drawnAt.ssr===now.ssr&&drawnAt.ur===now.ur&&drawnAt.urSeen===now.urSeen;
  if(same)return true;
  const then={...drawnAt},today={...now};
  for(const tier of tiers){
    if(pityFloor(then)>0||pityFloor(today)>tier)return false;
    advancePity(then,tier);advancePity(today,tier);
  }
  return true;
}

// Exp a level takes (one card gives LEVEL_CHARGE[tier]: N 1, R 2, SR 5, SSR 10, UR 50): 10 at every level, the
// original's pace. (A rising need, 10 + 0.8 a level up to 50, was tried on 12-07 and found too slow by the owner.)
const levelNeed=()=>10;
// The market's free basic packs, every two minutes: 5 at every level. (More at higher levels only made up for the
// slower levels above; with levels at the original pace the level chests bring packs enough.)
const baseGift=()=>5;
// How many packs of one kind (a 1-card pack) one 连开 opens: 10 to level 19, 20 to 49, 30 to 99, 50 from 100.
const sameCap=lv=>lv>=100?50:lv>=50?30:lv>=20?20:10;
// 全开: every pack in hand but the name packs and the ten-card packs, opened at once as if torn by hand (exp, chests).
// A fee of 1 星辰 a pack, at most ALL_OPEN_CAP a run; the first run is free (a new player has hardly any 星辰: the
// pool is so large that duplicates come late). One run opens at most ALL_OPEN_MAX packs.
const ALL_OPEN_CAP=20,ALL_OPEN_MAX=500;
// what a run opens and costs: n packs in hand, `balance` 星辰, `free` for the first run
function allOpenPlan(n,balance,free=false){
  const packs=Math.min(n,ALL_OPEN_MAX);
  if(free)return {packs,cost:0};
  if(balance>=Math.min(packs,ALL_OPEN_CAP))return {packs,cost:Math.min(packs,ALL_OPEN_CAP)};
  return {packs:Math.max(0,balance),cost:Math.max(0,balance)}; // short of the fee: one pack a 星辰
}

return {pickWorkPrice,levelNeed,baseGift,sameCap,ALL_OPEN_CAP,ALL_OPEN_MAX,allOpenPlan,ODDS_START,ODDS_LIMIT,ODDS_K,levelOdds,NAME_PACK_WEIGHTS,PITY,STARDUST,TEN_PULL_COST,TEN,SHOP,weighted,packWeights,packFloor,newPity,readPity,pityFloor,rollTier,advancePity,pityLeft,stardustFor,
  cardPrice,isStardustPack,packGivesExp,collect,cardDeal,keepParked};
});
