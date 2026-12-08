/* Loads the Kpop card pool before the game script runs; the game reads it from window.ANIME.
   Double-click friendly: on file:// (where fetch is blocked) the pool comes from the inlined
   window.KPOP_DATA (js/kpop-data.js); on an http host it falls back to the JSON files. */
(()=>{
  const root=document.documentElement;
  root.classList.add('anime-loading');
  const note=document.createElement('div');
  note.className='anime-boot';note.setAttribute('role','status');note.textContent='卡池加载中…';
  document.body.appendChild(note);
  // the version is stamped into index.html (meta app-version, ?v= on its scripts); the data and the game
  // script load with it too, so a reload after a release never mixes in files from the browser cache
  const version=document.querySelector('meta[name="app-version"]')?.content||'';
  window.ANIME_VERSION=version;
  const stamp=path=>version?`${path}${path.includes('?')?'&':'?'}v=${encodeURIComponent(version)}`:path;
  const json=path=>fetch(stamp(path)).then(r=>{if(!r.ok)throw new Error(path+' '+r.status);return r.json();});
  const inlined=window.KPOP_DATA&&window.KPOP_DATA.cards?window.KPOP_DATA:null;
  // the card art is optional: without its manifest every card shows its fan-colour placeholder
  const ready=inlined
    ?Promise.resolve([inlined.cards,inlined.sr,inlined.packs,inlined.manifest??[]])
    :Promise.all([json('data/cards.json'),json('data/sr.json'),json('data/packs.json'),json('data/art-manifest.json').catch(()=>[])]);
  ready.then(([cards,sr,packs,art])=>{
    window.ANIME=AnimePool.createPool({cards,sr,packs});
    AnimeFace.setArt(art);
    const script=document.createElement('script');
    script.src=stamp('js/game.js');
    script.onload=()=>{note.remove();root.classList.remove('anime-loading');};
    script.onerror=()=>{note.textContent='卡池加载失败，请刷新重试';};
    document.body.appendChild(script);
  }).catch(error=>{
    console.error(error);
    note.textContent='卡池加载失败，请刷新重试';
  });
})();
