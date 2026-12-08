/* Interactive flip card — a faithful vanilla port of the React <FlipCard/> interaction model
   (js/flip-card.js): drag or click to flip, spring physics with fling velocity, hover 3D tilt,
   a pointer-following glare and a squashed shadow through the flip.
   The game's .card is the root and .card-body the rotor; the faces (.card-inner front,
   .card-record back) are re-created by every render, so they are looked up as it runs.
   Springs are integrated like framer-motion's: a = k(target - x) - c*v, semi-implicit Euler. */
window.FlipCard=(function(){
'use strict';
const SLOP={fine:4,coarse:8},FLING=.16,HISTORY_MS=90;
const TILT_K=240,TILT_C=24,LIFT_K=320,LIFT_C=26;
const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
const snap=deg=>Math.round(deg/180)*180;
const isBack=deg=>Math.abs(Math.round(deg/180))%2===1;

function spring(k,c,x){return{
  x:x,v:0,t:x,
  set(t){this.t=t;},
  jump(t){this.x=this.t=t;this.v=0;},
  step(dt){const a=k*(this.t-this.x)-c*this.v;this.v+=a*dt;this.x+=this.v*dt;
    return Math.abs(this.t-this.x)<.02&&Math.abs(this.v)<.02;},
};}

function attach(root,opts={}){
  if(root.__fc)return root.__fc;
  const axis=opts.axis||'y';
  const tiltMax=opts.tiltMax??12;
  const hoverScale=opts.hoverScale??1.03;
  const canFlip=opts.canFlip||(()=>true);
  const reduce=!!(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches);
  const turn=spring(opts.stiffness||170,opts.damping||20,0);
  const tiltX=spring(TILT_K,TILT_C,0),tiltY=spring(TILT_K,TILT_C,0);
  const lift=spring(LIFT_K,LIFT_C,1),sheen=spring(LIFT_K,LIFT_C,0);
  const S={root,shown:false,raf:0,last:0,grip:null,dragging:false};
  const rotor=()=>root.querySelector('.card-body');
  root.dataset.fc='1';
  root.tabIndex=0;
  root.setAttribute('aria-label',opts.ariaLabel||'翻面查看资料');
  root.setAttribute('aria-pressed','false');

  function drive(){if(!S.raf){S.last=performance.now();S.raf=requestAnimationFrame(tick);}}
  function tick(t){
    const dt=clamp((t-S.last)/1000,.001,.05);S.last=t;
    let rest=true;
    for(const s of [turn,tiltX,tiltY,lift,sheen])rest=s.step(dt)&&rest;
    paint();
    if(rest&&!S.grip){
      S.raf=0;
      // the idle sway only comes back while the front is showing; face-down the inline
      // transform has to keep holding the flip, or the animation overrides it back to 0
      if(!isBack(turn.x))rotor()?.classList.remove('fc-driving');
      return;
    }
    S.raf=requestAnimationFrame(tick);
  }
  function paint(){
    const body=rotor();if(!body)return;
    const busy=Math.abs(turn.x-turn.t)>.02||Math.abs(tiltX.x)>.05||Math.abs(tiltY.x)>.05||Math.abs(lift.x-1)>.005;
    if(S.grip||busy)body.classList.add('fc-driving');
    const ry=turn.x+tiltY.x,rx=tiltX.x;
    body.style.transform=`scale(${lift.x.toFixed(4)}) rotateX(${rx.toFixed(3)}deg) rotateY(${ry.toFixed(3)}deg)`;
    root.style.setProperty('--fc-facing',Math.abs(Math.cos(turn.x*Math.PI/180)).toFixed(4));
    root.style.setProperty('--fc-sheen',sheen.x.toFixed(3));
  }
  function settle(to,velocity){
    turn.v=velocity||0;turn.set(to);
    const next=isBack(to);
    if(next!==S.shown){S.shown=next;root.setAttribute('aria-pressed',String(next));opts.onFlipChange?.(next);}
    drive();
  }
  S.flip=instant=>{
    const base=snap(turn.x);
    const to=isBack(base)?base-180:base+180;
    if(instant||reduce){turn.jump(to);paint();}
    settle(to,0);
  };
  // a freshly rendered card always starts face-up; a leftover back state from the
  // previous card must not leak into it
  S.reset=()=>{
    turn.jump(0);
    S.shown=false;S.dragging=false;S.grip=null;delete root.dataset.dragging;
    root.setAttribute('aria-pressed','false');
    rotor()?.classList.remove('fc-driving');
    if(S.raf){cancelAnimationFrame(S.raf);S.raf=0;}
    paint();
  };
  S.isBack=()=>isBack(turn.x);
  S.turn=turn;

  root.addEventListener('pointerdown',e=>{
    if(e.button!==0||S.grip||!canFlip())return;
    try{root.setPointerCapture(e.pointerId);}catch{}
    turn.set(turn.x);turn.v=0; // freeze wherever it is
    S.grip={id:e.pointerId,x:e.clientX,y:e.clientY,base:turn.x,moved:false,
      slop:e.pointerType==='touch'?SLOP.coarse:SLOP.fine,hist:[]};
    if(!reduce)lift.set(hoverScale);
    drive();
  });
  root.addEventListener('pointermove',e=>{
    const g=S.grip;
    if(g&&g.id===e.pointerId){
      const d=axis==='x'?e.clientY-g.y:e.clientX-g.x;
      if(!g.moved){
        if(Math.abs(d)<g.slop||reduce)return;
        g.moved=true;S.dragging=true;root.dataset.dragging='';
        tiltX.set(0);tiltY.set(0);sheen.set(0);
      }
      const r=root.getBoundingClientRect();
      const span=Math.max(60,axis==='x'?r.height:r.width);
      const deg=g.base+(axis==='x'?-1:1)*(d/span)*180;
      turn.x=turn.t=clamp(deg,-540,540);turn.v=0;
      const now=performance.now();g.hist.push({t:now,v:deg});
      while(g.hist.length>2&&now-g.hist[0].t>HISTORY_MS)g.hist.shift();
      drive();return;
    }
    if(reduce||S.dragging||e.buttons||e.pointerType==='touch'||!canFlip())return;
    const r=root.getBoundingClientRect();
    const px=clamp((e.clientX-r.left)/r.width,0,1),py=clamp((e.clientY-r.top)/r.height,0,1);
    tiltX.set((.5-py)*2*tiltMax);tiltY.set((px-.5)*2*tiltMax);
    root.style.setProperty('--fc-gx',(px*100).toFixed(1)+'%');
    root.style.setProperty('--fc-gy',(py*100).toFixed(1)+'%');
    root.style.setProperty('--mx',(120-px*150).toFixed(1)+'%');
    sheen.set(1);drive();
  });
  const release=(e,cancelled)=>{
    const g=S.grip;
    if(!g||g.id!==e.pointerId)return;
    S.grip=null;S.dragging=false;delete root.dataset.dragging;
    try{if(root.hasPointerCapture(e.pointerId))root.releasePointerCapture(e.pointerId);}catch{}
    if(e.pointerType==='touch'||!root.matches(':hover')){tiltX.set(0);tiltY.set(0);sheen.set(0);lift.set(1);}
    if(!g.moved){
      if(!cancelled)S.flip(false);
      else settle(g.base,0);
      return;
    }
    const here=turn.x;let velocity=0;
    const a=g.hist[0],b=g.hist[g.hist.length-1];
    if(!cancelled&&a&&b&&b.t>a.t&&performance.now()-b.t<60)velocity=((b.v-a.v)/(b.t-a.t))*1000;
    const to=cancelled?snap(g.base):clamp(snap(here+velocity*FLING),snap(here)-180,snap(here)+180);
    settle(to,velocity);
  };
  root.addEventListener('pointerup',e=>release(e,false));
  root.addEventListener('pointercancel',e=>release(e,true));
  root.addEventListener('lostpointercapture',e=>release(e,true));
  root.addEventListener('pointerleave',()=>{if(!S.grip){tiltX.set(0);tiltY.set(0);sheen.set(0);lift.set(1);drive();}});
  root.addEventListener('keydown',e=>{
    if((e.key==='Enter'||e.key===' ')&&canFlip()){e.preventDefault();if(!e.repeat)S.flip(true);}
  });
  root.addEventListener('click',e=>{if(e.detail===0&&canFlip())S.flip(true);});
  root.__fc=S;
  return S;
}
return {attach};
})();
