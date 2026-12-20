'use strict';

const {artistAliases, artistKey, primaryArtist, shootDays, themes} = require('../studio-program.js');

const feed = 'https://raw.githubusercontent.com/DRDRACULA1618/Planete-Rap-Ivoire-/programme-studio-public/regie.json';

function between(source, start, end) {
  const first = source.indexOf(start);
  const last = source.indexOf(end, first + start.length);
  if (first < 0 || last < 0) throw new Error('Partie de la régie introuvable : ' + start + ' → ' + end);
  return source.slice(first, last);
}

function replace(source, pattern, value) {
  if (!pattern.test(source)) throw new Error('Structure de la régie modifiée : ' + pattern);
  return source.replace(pattern, value);
}

function fn(source, declaration) {
  return between(source, declaration, '\n}') + '\n}';
}

function readerHeader(editor) {
  const storage = new URL(editor.match(/const sharedUrl='([^']+)'/)?.[1]);
  if (storage.protocol !== 'https:') throw new Error('Adresse des médias invalide');
  const policy = [
    "default-src 'none'", "script-src 'unsafe-inline'", "style-src 'unsafe-inline'",
    "img-src data: https:", "media-src https: blob:", 'frame-src https://w.soundcloud.com',
    'connect-src ' + feed + ' ' + storage.origin + '/storage/v1/object/public/',
    "base-uri 'none'", "form-action 'none'", "object-src 'none'"
  ].join('; ');
  let page = between(editor, '<!doctype html>', '</main>') + '</main>';
  page = replace(page, /<title>.*?<\/title>/, '<meta http-equiv="Content-Security-Policy" content="' + policy + '"><meta name="referrer" content="no-referrer"><title>Régie en lecture seule · Planète Rap Ivoire</title>');
  page = replace(page, /<div class="studio-actions">[\s\S]*?<div class="masthead">/, '<div class="studio-actions"><a class="reader-studio" target="_top" href="../seminaire/lecture.html">Programme Studio &amp; Séminaire</a></div><div class="masthead">');
  page = replace(page, /<p class="depot-link">[\s\S]*?<\/p>/, '<p class="depot-link"><button type="button" id="zip-all">⬇ Tous les masters (zip)</button></p>');
  page = page.replace(/<p>Glisse une fiche[^<]*<\/p>/, '');
  page = page.replace(/<button\b[^>]*\bid="(?:add-artist|add-beat|upload-beat|import-local|set-recurring)"[^>]*>[\s\S]*?<\/button>/g, '');
  page = replace(page, /<\/style>/, `
.reader-studio{display:inline-flex;padding:8px 12px;color:#111;background:var(--accent-soft);border-radius:8px;font-weight:700;text-decoration:none}
.reader-studio:focus-visible{outline:2px solid white;outline-offset:3px}
.track-selects .track-kind,.card .track-master{align-items:center}
span.track-kind,.card .track-master>span:first-of-type{width:fit-content;border:1px solid var(--line);border-radius:6px;padding:3px 6px}
.beat-star[aria-label]{color:var(--accent-soft)}.beat-genre,.beat-star{cursor:default}
</style>`);
  return page.replace('Connexion à la régie partagée…','Chargement de la régie en lecture seule…');
}

// For elements whose editor version opens a menu or submits a change, render the
// current value. Play controls use the same functions as the editor.
function trackMasterSelect(track,index) {
  if(/^DISCOURS\b/i.test(String(track.name||'')))return make('span','Discours · pas de son','track-kind');
  const received=track.masterReceived===true || !!track.master;
  const control=make('div','','track-master');
  control.dataset.received=String(received);
  const label=track.masterDeposited||track.master?'Master déposé':received?'Master reçu':'Master à récupérer';
  control.append(make('span','♬ '+label));
  if(track.master?.url)control.append(masterLink(track.master,masterItem(track,index)));
  return control;
}
function masterLink(master,item) {
  const wrap=make('span','','master-links');
  const play=playButton(item,true);play.classList.add('master-play');
  play.title='Écouter '+item.name;
  const down=make('a','⬇','master-link');
  const url=new URL(master.url);
  if(master.fileName)url.searchParams.set('download',master.fileName);
  down.href=url.href;down.title='Télécharger '+item.name;down.setAttribute('aria-label',down.title);
  wrap.append(play,down);
  return wrap;
}
function trackFreeMode(track) {
  return make('span',track.mode||'Format à définir','track-kind free-mode');
}
function trackKindSelect(track) {
  const label=trackKinds.find(([kind])=>kind===(track.kind||''))?.[1]||'Morceau programmé';
  return make('span',label,'track-kind'+(track.kind?' is-free':''));
}
function freeSelects(entry,index,show) {
  const line=make('div','','track-selects free-selects');
  line.append(trackFreeMode(entry));
  const kind=freeKind(show,entry);
  if(kind)line.append(trackKindSelect({kind}));
  return line;
}
function beatStar(item) {
  const star=make('span',item.starred?'★':'','beat-star');
  if(item.starred)star.setAttribute('aria-label','Instru mise en avant');
  return star;
}
function beatGenreMenu(item) {
  return item.genre?make('span',item.genre,'beat-genre'):document.createDocumentFragment();
}
function renderRecurring() {
  const el=$('recurring-value');
  el.textContent=state.recurring||'À décider · le même titre ouvre chaque émission';
  el.classList.toggle('unset',!state.recurring);
  if(state.recurringMasterReceived||state.recurringMaster)el.append(' · ',make('span','✓ master reçu'));
  if(state.recurringMaster?.url)el.append(masterLink(state.recurringMaster,recurringItem()));
}

function readerShow(source) {
  let show=fn(source,'function renderShow(show,index){');
  show=show.replace(/^\s*(?:dropTarget|makeDraggable)\([^\n]+;$/gm,'');
  show=replace(show,/^ actions\.append\(button\('\+ Titre à passer'[^\n]*\n/m,'');
  show=replace(show,/     const remove=button\('×'[\s\S]*?row\.append\(details,rowActions\);/,'     row.append(details);');
  show=replace(show,/    const remove=button\('×'[\s\S]*?if\(key==='track'&&!entry\.kind/,"    if(key==='track'&&!entry.kind");
  show=replace(show,/remove\.setAttribute\('aria-label','Retirer '\+entry\.name\);/,'');
  show=replace(show,/const rowActions=make\('div','','entry-actions'\);rowActions\.append\(button\('Déplacer'[\s\S]*?row\.append\(details,rowActions\);/,'row.append(details);');
  return show.replace('Glisse l’artiste principal ici','Artiste principal à confirmer')
    .replace(/Aucun freestyle · passe un titre[^']+/,'Aucun freestyle programmé')
    .replace(/ Retire '[^\n]*?(?=','track-warning')/,'');
}

function buildReader(editor) {
  const section=(start,end)=>between(editor,start,end);
  let trackCard=section('function card(item,inCatalog,index){','function artistFreestyle(');
  trackCard=replace(trackCard,/ const source=inCatalog\?undefined:index;[\s\S]*?\n return el;/,' return el;');
  trackCard=replace(trackCard,/url\.href\.startsWith\(new URL\('public\/instrus\/',audioBucket\)\.href\)/,"url.pathname.startsWith('/storage/v1/object/public/instrus/')");
  let renderBoard=section('function renderDayFilter(){','const columnIcons =');
  renderBoard=renderBoard.replace(/^ [^\n]*renderStudioProgram\(\);\n/gm,'')
    .replace('Ajoute une instru, puis glisse-la dans une émission.','Aucune instru disponible.');
  const functions=[trackMasterSelect,masterLink,trackFreeMode,trackKindSelect,freeSelects,beatStar,beatGenreMenu,renderRecurring].map(fn=>fn.toString());
  const program=[
    "const readerSettings=new Map();const readerStorage={getItem:key=>readerSettings.get(key)??null,setItem:(key,value)=>readerSettings.set(key,value)};",
    'const shootDays='+JSON.stringify(shootDays)+';const themes='+JSON.stringify(themes)+';const artistAliases='+JSON.stringify(artistAliases)+';const artistKey='+artistKey.toString()+';',primaryArtist.toString(),
    section('const $=id=>','const storageKey='), 'let state={items:[],shows:[]};',
    section('const artistRoster = [','const hasLocalChanges='),
    ...functions, section('function masterItem(','function masterLink('),
    require('node:fs').readFileSync(require('node:path').join(__dirname,'../assets/zip.js'),'utf8'),
    section('const safeName=','function transfer('),
    section('const defaultBeatGenres=','function saveBeatGenre('),
    trackCard,section('function artistFreestyle(','function addEntry('),
    section('const TRACK_LIMIT=','function trackFreeMode('),
    section('let playlist=[];','function convocations(').replace('if(!dragged)render()','render()'),
    fn(editor,'function convocations(day){'),
    renderBoard,section('const columnIcons =','const dibyProgram ='),
    'const dibyProgram=themes.map(theme=>({theme}));',
    // Lecture seule : zones Influenceurs / DJ / Staff de la régie, sans ajout ni retrait.
    "function personZone(kind,show){const info=peopleKinds[kind];const zone=make('div','','influencer-zone '+kind+'-zone');const head=make('div','','influencer-head');head.append(make('span',info.label,'principal-label'));zone.append(head);const list=show[kind]||[];if(!list.length)zone.append(make('p',info.empty,'influencer-empty'));for(const person of list){const row=make('div','','card influencer-card '+kind+'-card');const details=make('div');details.append(make('b',person.name));if(person[info.key])details.append(make('div',person[info.key],'track-duration'));row.append(details);zone.append(row)}return zone}",
    section('const showInfo = [','function setRecurring('),
    readerShow(editor), "$('zip-all').onclick=()=>downloadMasters('all');",
    section('function setupLibraryToggle(',"$('import-local').onclick="),
    'const feed='+JSON.stringify(feed)+';',readerSync.toString(),'readerSync();'
  ].join('\n').replaceAll('localStorage.','readerStorage.');
  // If a future edit introduces a write path in a reused rendering section,
  // fail publication rather than expose the editor inside the public page.
  if(/\bsave\(|\brequestShared\(|\bsharedKey\b|sb_publishable_|\/rest\/v1\/|method\s*:\s*['"](?:POST|PUT|PATCH|DELETE)['"]|\bmakeDraggable\(|\bdropTarget\(|\bchooseShow\(/i.test(program)) {
    throw new Error('Une opération de modification figure dans le lecteur');
  }
  new (require('node:vm').Script)(program);
  return readerHeader(editor)+'\n<script>\n'+program+'\n</script>\n</html>\n';
}

function readerSync() {
  let lastVersion=null;
  let busy=false;
  async function refresh() {
    if(busy||document.hidden)return;
    busy=true;
    const status=$('sync-status');
    try {
      const response=await fetch(feed,{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(15000)});
      if(!response.ok)throw new Error();
      const snapshot=await response.json();
      if(snapshot.version!==1||!Array.isArray(snapshot.board?.items)||!Array.isArray(snapshot.board?.shows)||snapshot.board.shows.length!==5)throw new Error();
      const version=snapshot.revision??snapshot.updatedAt??JSON.stringify(snapshot.board);
      if(version!==lastVersion) {
        state=addRoster(snapshot.board);
        render();
        lastVersion=version;
      }
      status.textContent='Régie en lecture seule · actualisation automatique';
    } catch {
      status.textContent=lastVersion===null?'Régie momentanément indisponible. Nouvelle tentative automatique.':'Actualisation indisponible. La dernière régie chargée reste affichée.';
    } finally {busy=false;}
  }
  document.addEventListener('visibilitychange',refresh);
  window.addEventListener('online',refresh);
  setInterval(refresh,30000);
  refresh();
}

module.exports={buildReader};
