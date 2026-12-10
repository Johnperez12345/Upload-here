import { BUILTIN_GAMES } from './core/builtinGames.js';
import { GameRuntime } from './play/runtime.js';
import { StudioEditor } from './studio/editor.js';
import { loadPublishedGames, savePublishedGame, deletePublishedGame, loadAvatar, saveAvatar } from './core/storage.js';
import { AVATAR_SWATCHES, ACCESSORIES } from './core/avatar.js';
import { esc } from './core/utils.js';
import { renderMapThumbnail, renderAvatarPreview } from './core/thumbnails.js';

const app=document.querySelector('#app'),modalRoot=document.querySelector('#modal-root');
let mode='play',tab='home',editor=null,runtime=null,currentQuery='';
const navButtons=[...document.querySelectorAll('[data-mode]')];
function setNav(){navButtons.forEach(b=>b.classList.toggle('active',b.dataset.mode===mode));}
function stopActive(){if(runtime){runtime.dispose();runtime=null;}if(editor){editor.dispose();editor=null;}}
function switchMode(next){stopActive();mode=next;setNav();if(next==='settings')renderSettings();else renderLobby();}
navButtons.forEach(b=>b.addEventListener('click',()=>switchMode(b.dataset.mode)));
function startGame(map,playMode='play'){stopActive();mode='play';setNav();runtime=new GameRuntime({root:app,map,avatar:loadAvatar(),mode:playMode,onExit:()=>{runtime?.dispose();runtime=null;if(playMode==='test'){mode='studio';setNav();openStudio();}else renderLobby();}});runtime.start();}
function gameCard(game){const thumb=renderMapThumbnail(game,480,270);const art=thumb?`style="background-image:url('${thumb}')"`:'';return `<article class="game-card"><div class="game-art ${!thumb?(game.id.includes('coin')?'art-coin':game.id.includes('lava')?'art-lava':''):''}" ${art}><span class="game-art-label">${esc(game.tag||'EXPERIENCE')}</span></div><div class="game-info"><h3>${esc(game.title||'Untitled World')}</h3><p>${esc(game.description||'Explore this NovaPlay experience.')}</p><div class="card-bottom"><span class="creator">by ${esc(game.author||'NovaPlay')}</span><div style="display:flex;gap:5px"><button class="btn-primary" data-play="${esc(game.id)}">Play</button>${!game.builtin?`<button class="btn-secondary" title="Delete game" data-delete="${esc(game.id)}">×</button>`:''}</div></div></div></article>`;}
function allGames(){return [...BUILTIN_GAMES,...loadPublishedGames()];}
function renderLobby(){
  mode='play';setNav();
  const published=loadPublishedGames(),all=allGames();
  const q=currentQuery.trim().toLowerCase();
  const filtered=all.filter(g=>!q||[g.title,g.description,g.tag,g.author].join(' ').toLowerCase().includes(q));
  const showingDiscover=tab==='discover';
  const games=showingDiscover?filtered:filtered.slice(0,all.length);
  const sectionTitle=q?'Search Results':showingDiscover?'Discover Experiences':'Recommended For You';
  app.innerHTML=`<div class="platform-shell">
    <aside class="platform-sidebar">
      <div class="side-label">MENU</div>
      <button class="side-link ${tab==='home'?'active':''}" data-tab="home"><span class="side-icon">⌂</span>Home</button>
      <button class="side-link ${tab==='discover'?'active':''}" data-tab="discover"><span class="side-icon">◫</span>Discover</button>
      <button class="side-link" data-tab="avatar"><span class="side-icon">◉</span>Avatar</button>
      <div class="side-label">APP</div>
      <button class="side-link" data-tab="settings"><span class="side-icon">⚙</span>Settings</button>
      <div class="sidebar-note">NovaPlay Preview<br>Experiences are stored on this device.</div>
    </aside>
    <section class="platform-content">
      ${tab==='home'&&!q?`<div class="welcome-row"><div><h1>Welcome to NovaPlay</h1><p>Discover experiences and create worlds of your own.</p></div><button class="primary-action" id="create-world">＋ Create</button></div>
      <section class="feature-banner"><div class="feature-copy"><div class="eyebrow">FEATURED EXPERIENCE</div><h2>Adventure is<br>one click away.</h2><p>Jump into a new world, explore the map, collect rewards and challenge yourself.</p><button class="primary-action" id="featured-play">Explore Now</button></div><div class="feature-shapes"><i></i><i></i><i></i></div></section>`: `<div class="welcome-row"><div><h1>${q?'Search experiences':'Discover'}</h1><p>${q?'Results matching your search.':'Find your next favorite world to explore.'}</p></div><button class="primary-action" id="create-world">＋ Create</button></div>`}
      <div class="section-head"><h2>${sectionTitle}</h2><span>${games.length} experiences</span></div>
      ${games.length?`<section class="game-grid">${games.map(gameCard).join('')}</section>`: `<div class="empty-state"><strong>No experiences found</strong>Try another search or create a new world.</div>`}
      ${!q&&!showingDiscover?`<div class="section-head"><h2>My Creations</h2><span>${published.length} saved on this device</span></div>${published.length?`<section class="game-grid">${published.map(gameCard).join('')}</section>`: `<div class="empty-state"><strong>Your creator journey starts here</strong>Build a world in Studio and publish it to this device.<br><button class="btn-secondary" id="empty-create" style="margin-top:12px">Open Studio</button></div>`}`:''}
    </section></div>`;
  app.querySelectorAll('[data-play]').forEach(b=>b.addEventListener('click',()=>{const map=allGames().find(g=>g.id===b.dataset.play);if(map)startGame(map);}));
  app.querySelectorAll('[data-delete]').forEach(b=>b.addEventListener('click',()=>{if(confirm('Delete this published game from this device?')){deletePublishedGame(b.dataset.delete);renderLobby();}}));
  app.querySelectorAll('[data-tab]').forEach(b=>b.addEventListener('click',()=>{tab=b.dataset.tab;if(tab==='avatar'){avatarModal();tab='home';return;}if(tab==='settings'){renderSettings();return;}renderLobby();}));
  app.querySelectorAll('[data-mode-link]').forEach(b=>b.addEventListener('click',()=>switchMode('studio')));
  app.querySelector('#create-world')?.addEventListener('click',()=>renderSettings());
  app.querySelector('#empty-create')?.addEventListener('click',()=>renderSettings());
  app.querySelector('#featured-play')?.addEventListener('click',()=>{const g=BUILTIN_GAMES[0];if(g)startGame(g);});
}
function renderSettings(){
  stopActive();mode='settings';tab='settings';setNav();
  app.innerHTML=['<div class="platform-shell"><aside class="platform-sidebar"><div class="side-label">MENU</div><button class="side-link" data-back-home><span class="side-icon">⌂</span>Home</button><button class="side-link" data-back-discover><span class="side-icon">◫</span>Discover</button><button class="side-link" data-open-avatar><span class="side-icon">◉</span>Avatar</button><button class="side-link active"><span class="side-icon">⚙</span>Settings</button><div class="sidebar-note">NovaPlay Preview<br>Studio powered by Rustudio</div></aside>',
  '<section class="platform-content settings-content"><div class="settings-heading"><div class="eyebrow">NOVAPLAY</div><h1>Settings</h1><p>Manage your app and creator workspace.</p></div>',
  '<section class="settings-group"><div class="settings-group-title">CREATOR</div><article class="settings-studio-card"><div class="settings-studio-icon">▧</div><div class="settings-studio-copy"><h2>Studio</h2><p>Open the Rustudio editor with Luau scripting, Explorer, Properties, Output and Play testing.</p><span class="settings-powered">POWERED BY RUSTUDIO · GPL-3.0</span></div><button class="primary-action" id="launch-rustudio">Open Studio</button></article><div class="settings-note">Studio opens the official Rustudio web editor in this app. Internet connection is required. Rustudio is independent and is not affiliated with Roblox.</div></section>',
  '<section class="settings-group"><div class="settings-group-title">ACCOUNT & APP</div><button class="settings-row" id="settings-avatar"><span><b>Avatar</b><small>Customize your NovaPlay character</small></span><span>›</span></button><a class="settings-row settings-link" href="https://web.rustudio.org/mobile" target="_blank" rel="noopener"><span><b>Rustudio for Android</b><small>Official mobile app information</small></span><span>↗</span></a><div class="settings-row"><span><b>App version</b><small>NovaPlay Preview 1.0</small></span></div></section></section></div>'].join('');
  app.querySelector('#launch-rustudio').addEventListener('click',()=>window.location.assign('https://web.rustudio.org'));
  app.querySelector('#settings-avatar').addEventListener('click',avatarModal);
  app.querySelector('[data-open-avatar]').addEventListener('click',avatarModal);
  app.querySelector('[data-back-home]').addEventListener('click',()=>{tab='home';renderLobby();});
  app.querySelector('[data-back-discover]').addEventListener('click',()=>{tab='discover';renderLobby();});
}
function openStudio(){mode='studio';setNav();editor=new StudioEditor({root:app,onTest:map=>startGame(map,'test'),onPublish:map=>publishModal(map)});editor.start();}
function publishModal(map){modalRoot.innerHTML=`<div class="modal-backdrop"><form class="modal" id="publish-form"><h2>Publish your world</h2><p>This saves your experience to this device. Online publishing is not connected yet.</p><input type="text" name="title" maxlength="40" placeholder="e.g. Sky Island Adventure" required value="My New World"><div class="modal-actions"><button type="button" class="btn-secondary" data-close>Cancel</button><button class="btn-primary" type="submit">Save Experience</button></div></form></div>`;modalRoot.querySelector('[data-close]').onclick=()=>modalRoot.innerHTML='';modalRoot.querySelector('form').onsubmit=e=>{e.preventDefault();const title=new FormData(e.currentTarget).get('title').trim();if(!title)return;map.title=title;map.author='You';map.description='A world built with NovaPlay Studio.';map.tag='CREATED';map.updatedAt=Date.now();try{savePublishedGame(map);modalRoot.innerHTML='';alert('Saved to My Creations on this device.');}catch(err){alert('Could not save this world. Browser storage may be full.');}};}
function avatarModal(){const cfg=loadAvatar(),preview=renderAvatarPreview(cfg,240,260);modalRoot.innerHTML=`<div class="modal-backdrop"><div class="modal"><h2>Customize Avatar</h2><p>Your blocky character follows you into every experience.</p>${preview?`<img src="${preview}" alt="Avatar preview" style="display:block;width:110px;height:120px;object-fit:contain;margin:0 auto 12px">`:''}<div class="field"><label>Display name</label><input type="text" id="av-name" maxlength="20" value="${esc(cfg.name)}"></div>${Object.entries(AVATAR_SWATCHES).map(([key,colors])=>`<div class="field"><label>${key}</label><div class="swatches">${colors.map(c=>`<button class="swatch" data-color="${key}" data-value="${c}" style="background:${c}" aria-label="${c}"></button>`).join('')}</div></div>`).join('')}<div class="field"><label>Accessory</label><select id="av-accessory" style="width:100%;padding:10px;border-radius:8px">${ACCESSORIES.map(a=>`<option value="${a.id}" ${cfg.accessory===a.id?'selected':''}>${a.label}</option>`).join('')}</select></div><div class="modal-actions"><button class="btn-secondary" data-close>Cancel</button><button class="btn-primary" data-save>Save Avatar</button></div></div></div>`;const next={...cfg};modalRoot.querySelectorAll('[data-color]').forEach(b=>b.onclick=()=>{next[b.dataset.color]=b.dataset.value;modalRoot.querySelectorAll('[data-color]').forEach(x=>x.style.outline=x===b?'2px solid #335fff':'none');});modalRoot.querySelector('[data-close]').onclick=()=>modalRoot.innerHTML='';modalRoot.querySelector('[data-save]').onclick=()=>{next.name=modalRoot.querySelector('#av-name').value;next.accessory=modalRoot.querySelector('#av-accessory').value;saveAvatar(next);modalRoot.innerHTML='';};}
document.querySelector('#avatar-open').addEventListener('click',avatarModal);
document.querySelector('#settings-open').addEventListener('click',renderSettings);
document.querySelector('#global-search').addEventListener('input',e=>{currentQuery=e.target.value;renderLobby();const s=document.querySelector('#global-search');s.focus();s.setSelectionRange(s.value.length,s.value.length);});
renderLobby();