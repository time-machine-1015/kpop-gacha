/* XR cards: three ultra-crossover cards (Liz / Minji / NewJeans 合体) that live outside the 416 pool.
   They never appear as normal cards — only a 1/10000 roll when a pack is created puts one in the pack's first slot.
   The renderer sees p.xr and gives the card its own look; the ceremony plays a longer, brighter XR light show. */
window.XR_CARDS=(()=>{
'use strict';
const CHANCE=1/10000;
// The three cards. ids 417-419 (the pool tops out at 416); art sits in assets/cards/<id>.jpg like any card.
const CARDS={
  417:{id:417,name:'Liz · 星辉',tier:4,xr:1,looks:99,work:'IVE',year:2021,mediaName:'其他公司',wish:'成为照亮所有人的那颗星',tags:['神颜认证','画报杀手','镜头感王者'],line:'颜值 99 · 全场唯一'},
  418:{id:418,name:'金敏智 · 星芒',tier:4,xr:1,looks:101,work:'NewJeans',year:2022,mediaName:'其他公司',wish:'把今天变成永远记得的那天',tags:['神颜认证','门面担当','全能ACE'],line:'颜值 101 · 突破极限'},
  419:{id:419,name:'NewJeans · 五重奏',tier:4,xr:2,work:'NewJeans',year:2022,mediaName:'其他公司',looks:100,wish:'五个人一起走到很远很远的未来',tags:['团体奇迹','舞台传说','时代组合'],line:'五人合一 · 限定的奇迹'},
};
const byId=id=>CARDS[Number(id)]||null;
const isXR=id=>Number(id)>=417;
const pool=[417,418,419];
// The draw hook: returns an XR card (id number) with a 1/10000 chance, else null.
function roll(){return Math.random()<CHANCE?pool[Math.floor(Math.random()*pool.length)]:null;}
// The person shape renderPerson expects: attributes mirrors the six slots (唱功 舞蹈 综艺 人气 颜值 幸运).
// anime carries what the trophies' facts() and the binder read: attributes (the six numbers), talents, workIndex
// (a made-up one that can't collide with a real work), workRank, rank and year.
function person(id){
  const c=byId(id);if(!c)return null;
  const attrs=[95,92,88,99,c.looks,97];
  return {
    id:c.id,name:c.name,tier:4,xr:c.xr,attributes:attrs.map((score,i)=>({name:AnimePool.SLOT_NAMES[i],score,rank:'唯一',tier:4,place:{rank:1,total:1}})),
    tags:(c.tags||[]).map((name,i)=>({i,name,tier:4})),
    score:100,wish:c.wish,anime:{id:c.id,work:c.work,year:c.year,mediaName:c.mediaName,workRank:1,workSize:5,rank:c.xr===2?1:2,
      attributes:attrs,talents:c.tags||[],workIndex:10000+Number(c.id),gender:'F'},
    xrLine:c.line,
  };
}
return {CARDS,byId,isXR,roll,person,CHANCE};
})();
