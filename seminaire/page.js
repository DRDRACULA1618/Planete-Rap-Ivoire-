'use strict';

(() => {
  const team = window.StudioTeam;
  if (!team) return;
  const daysNode = document.getElementById('days');
  const programDays = document.getElementById('program-days');
  const staffing = document.getElementById('staffing');
  const catalog = document.getElementById('catalog');
  const status = document.getElementById('status');
  const type = 'application/x-planete-rap-prod-seminaire';
  const artistDragType = 'application/x-planete-rap-artiste-seminaire';
  let draggedArtist = null;
  const drafts = new Map();
  const staffDrafts = new Map();
  const appointmentDrafts = new Map();
  const joinDrafts = new Map();
  let current, searchText = '', dragged = null, draggedSource = null, busy = false, signature = '', catalogPlayer, catalogOpen = true, floatingGroup = '', floatingDate = '2026-12-20', floatingOpen = true;
  const openDays = new Set(['2026-12-22']);
  const apercu = document.getElementById('apercu');
  let staffOpen = false;
  const NOTES = ['Fowndi : présent à Skyrock lundi et mardi, horaire de retour au studio à confirmer.',
    'Dodji : à Paris, disponibilité studio et passages radio à confirmer.',
    'Brut et Dose : 2 personnes chacun au séminaire (4 au total).',
    'Trajets vers Skyrock en Uber ; les convocations manquantes restent à confirmer.'];

  function el(tag,text,cls) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (cls) node.className = cls;
    return node;
  }
  function button(label,action,cls) {
    const node = el('button',label,cls);node.type = 'button';node.addEventListener('click',action);return node;
  }
  async function change(action,message,done,feedback) {
    if (busy) return;
    busy = true;status.textContent = 'Enregistrement…';if (feedback) feedback.textContent = '';
    try {
      const result = await action();
      if (done) done();
      current = result.seminar;signature = '';render();
      status.textContent = message;
    } catch (error) {
      status.textContent = ['seminar-incompatible','seminar-appointment','seminar-first-group'].includes(error?.code) ? error.message : error?.code === 'seminar-conflict' ?
        'Une modification vient d’être faite par l’équipe. Recharge la page avant de réessayer.' :
        'La modification n’a pas été enregistrée. Réessaie.';
      if (feedback) feedback.textContent = status.textContent;
    } finally {busy = false;}
  }

  function renderDays() {
    daysNode.replaceChildren(
      button('Déplier tous les jours',() => {
        for (const day of current.days) openDays.add(day.date);
        programDays.querySelectorAll('.day-accordion').forEach(node => {node.open = true;});
      }),
      button('Replier tous les jours',() => {
        openDays.clear();programDays.querySelectorAll('.day-accordion').forEach(node => {node.open = false;});
      })
    );
  }

  function renderStaff() {
    const filled = current.staff.filter(person => person.name && !person.pending).length;
    const fold = el('details',undefined,'staff-fold');fold.open = staffOpen;
    fold.addEventListener('toggle',() => {staffOpen = fold.open;});
    const heading = el('summary');heading.append(el('strong','Équipe technique'),el('span',filled+' / '+current.staff.length+' beatmakers / ingés confirmés','day-subtitle'));
    const grid = el('div',undefined,'staff-grid');
    for (const [index,person] of current.staff.entries()) {
      const draft = staffDrafts.get(person.id);
      const card = el('div',undefined,'staff-card');
      const role = el('strong','Poste '+(index+1)+' · Beatmaker / ingé');
      const input = el('input');input.type = 'text';input.maxLength = 120;input.value = draft?.name ?? person.name;
      input.placeholder = 'Nom à compléter';input.setAttribute('aria-label','Beatmaker / ingé · poste '+(index+1));
      const label = el('label',undefined,'staff-check');const check = el('input');check.type = 'checkbox';check.checked = draft?.pending ?? person.pending;
      label.append(check,el('span','À confirmer'));
      const badge = el('span',undefined,'staff-badge');
      function update() {
        const currentDraft = staffDrafts.get(person.id) || {previous:{name:person.name,pending:person.pending}};
        currentDraft.name = input.value;currentDraft.pending = check.checked;staffDrafts.set(person.id,currentDraft);
        card.classList.toggle('pending',check.checked);
        badge.textContent = check.checked ? 'À confirmer' : input.value.trim() ? 'Prévu' : 'À compléter';
      }
      card.classList.toggle('pending',check.checked);
      badge.textContent = check.checked ? 'À confirmer' : input.value.trim() ? 'Prévu' : 'À compléter';
      input.addEventListener('input',update);check.addEventListener('change',update);
      const save = button('Enregistrer',() => {
        const data = staffDrafts.get(person.id) || {name:input.value,pending:check.checked,previous:{name:person.name,pending:person.pending}};
        change(() => team.saveSeminarStaff(person.id,data.name,data.pending,data.previous),'Équipe technique mise à jour.',() => staffDrafts.delete(person.id));
      });
      card.append(role,input,badge,label,save);grid.append(card);
    }
    fold.append(heading,grid);staffing.replaceChildren(fold);
  }

  function renderCatalog() {
    const scroll = catalog.querySelector('.catalog-list')?.scrollTop || 0;
    const saved = catalogPlayer?.state();
    const floating = el('details',undefined,'floating-playlist');floating.open = floatingOpen;
    floating.addEventListener('toggle',() => {floatingOpen = floating.open;});
    const floatingHeader = el('summary','♫ Lecteur des prods');floating.append(floatingHeader);
    const choose = el('select');choose.setAttribute('aria-label','Choisir la playlist');
    const all = el('option','Toutes les prods');all.value = '';choose.append(all);
    for (const group of current.teams) {const option = el('option',group.name);option.value = group.id;choose.append(option);}
    choose.value = floatingGroup;
    const chooseDay = el('select');chooseDay.setAttribute('aria-label','Choisir le jour de la playlist');
    for (const day of current.days) {const option = el('option',day.label);option.value = day.date;chooseDay.append(option);}
    chooseDay.value = floatingDate;
    const playerHolder = el('div',undefined,'floating-player-content');
    function setPlaylist(groupId,restore,playId) {
      floatingGroup = groupId;
      const group = current.teams.find(item => item.id === groupId);
      const ids = group?.beats?.[floatingDate];
      const beats = Array.isArray(ids) ? ids.map(id => current.beats.find(beat => beat.id === id)).filter(Boolean) : current.beats;
      catalogPlayer = window.StudioLibraryPlayer.create(beats);playerHolder.replaceChildren(catalogPlayer.root);
      if (restore) catalogPlayer.restore(restore);
      if (playId) catalogPlayer.play(playId);
    }
    choose.addEventListener('change',() => setPlaylist(choose.value));
    chooseDay.addEventListener('change',() => {floatingDate = chooseDay.value;setPlaylist(choose.value);});
    setPlaylist(floatingGroup,saved);floating.append(choose,chooseDay,playerHolder);
    const title = el('h2','Prods · '+current.beats.length);
    const help = el('p','Glisse une prod vers la session d’une équipe, ou utilise le menu « Ajouter une prod ».');
    const search = el('input');search.type = 'search';search.value = searchText;search.placeholder = 'Rechercher une prod';
    search.setAttribute('aria-label','Rechercher une prod');
    const list = el('div',undefined,'catalog-list');
    for (const beat of current.beats) {
      const row = el('div',undefined,'prod');row.draggable = true;
      row.dataset.search = (beat.name+' '+beat.genre).toLocaleLowerCase('fr');
      row.append(el('strong',beat.name));if (beat.genre) row.append(el('span',beat.genre));
      if (/^https?:\/\//i.test(beat.media) && !/(?:soundcloud\.com|snd\.sc)/i.test(beat.media)) {
        const listen = button('▶ Écouter',event => {event.stopPropagation();choose.value = '';setPlaylist('',null,beat.id);floating.open = true;},'catalog-play');
        listen.draggable = false;listen.setAttribute('aria-label','Écouter '+beat.name+' dans le pack');row.append(listen);
      } else if (/(?:soundcloud\.com|snd\.sc)/i.test(beat.media)) {
        const link = el('a','Ouvrir SoundCloud');link.href = beat.media;link.target = '_blank';link.rel = 'noopener noreferrer';row.append(link);
      }
      row.addEventListener('dragstart',event => {
        dragged = beat.id;draggedSource = null;event.dataTransfer.setData(type,beat.id);event.dataTransfer.effectAllowed = 'copy';row.classList.add('dragging');
      });
      row.addEventListener('dragend',() => {
        dragged = null;draggedSource = null;row.classList.remove('dragging');document.querySelectorAll('.drop.over').forEach(node => node.classList.remove('over'));
      });
      list.append(row);
    }
    function filter() {
      searchText = search.value;
      const query = searchText.trim().toLocaleLowerCase('fr');
      for (const row of list.children) row.hidden = !row.dataset.search.includes(query);
    }
    const accordion = el('details',undefined,'catalog-accordion');accordion.open = catalogOpen;
    const header = el('summary');header.append(title,el('span','Replier ou afficher','catalog-toggle'));
    accordion.addEventListener('toggle',() => {catalogOpen = accordion.open;});
    search.addEventListener('input',filter);filter();accordion.append(header,help,search,list);
    catalog.replaceChildren(accordion,floating);list.scrollTop = scroll;
  }

  function availability(artist,date) {
    const known = Array.isArray(current.radio?.[artist.id]) && Array.isArray(current.possibleRadio?.[artist.id]);
    const radio = (Array.isArray(current.radio?.[artist.id]) ? current.radio[artist.id] : []).filter(item => item.date === date);
    const possible = (Array.isArray(current.possibleRadio?.[artist.id]) ? current.possibleRadio[artist.id] : []).filter(item => item.date === date);
    const tentative = Array.isArray(current.tentativeArtists) && current.tentativeArtists.includes(artist.id);
    const appointments = (Array.isArray(current.appointments) ? current.appointments : [])
      .filter(item => item.date === date && Array.isArray(item.artistIds) && item.artistIds.includes(artist.id));
    const available = known && !radio.length && !possible.length && !tentative && !appointments.length;
    return {known,radio,possible,tentative,appointments,available,rank:available?0:radio.length?2:1};
  }

  function matchInfo(artist,matches,id) {
    const trigger = el('button','ⓘ','match-trigger');
    trigger.type = 'button';
    trigger.setAttribute('aria-label','Voir les matchs possibles de '+artist);
    trigger.setAttribute('popovertarget',id);
    const bubble = el('div',undefined,'match-popover');
    bubble.id = id;
    bubble.setAttribute('popover','auto');
    bubble.append(el('strong','Matchs possibles'));
    for (const match of matches) bubble.append(el('p',match.name+' · '+match.reason,'member-match'));
    let hover = false, closeTimer;
    const cancel = () => clearTimeout(closeTimer);
    const leave = () => {
      cancel();
      if (hover) closeTimer = setTimeout(() => {
        if (bubble.matches(':popover-open') && !trigger.matches(':hover') && !bubble.matches(':hover')) bubble.hidePopover();
      },140);
    };
    trigger.addEventListener('pointerenter',event => {
      if (event.pointerType !== 'mouse') return;
      cancel();
      if (!bubble.matches(':popover-open')) {
        hover = true;
        bubble.showPopover();
      }
    });
    trigger.addEventListener('pointerleave',leave);
    trigger.addEventListener('click',event => {
      if (event.detail && hover && bubble.matches(':popover-open')) {
        event.preventDefault();
        hover = false;
        cancel();
      }
    });
    bubble.addEventListener('pointerenter',cancel);
    bubble.addEventListener('pointerleave',leave);
    bubble.addEventListener('beforetoggle',event => {
      if (event.newState === 'closed') { hover = false; cancel(); return; }
      const anchor = trigger.getBoundingClientRect();
      bubble.style.left = Math.max(8,Math.min(anchor.left,window.innerWidth-Math.min(352,window.innerWidth-16)-8))+'px';
      const above = window.innerHeight-anchor.bottom < 180 && anchor.top > 180;
      bubble.style.top = above?'auto':anchor.bottom+4+'px';
      bubble.style.bottom = above?window.innerHeight-anchor.top+4+'px':'auto';
      bubble.style.maxHeight = Math.max(70,Math.min(320,above?anchor.top-12:window.innerHeight-anchor.bottom-12))+'px';
    });
    return [trigger,bubble];
  }

  function radioReturnLabel(radio,possible,appointments) {
    const ordered = radio.filter(item => /^\d{2} h \d{2}$/.test(item.availableAfter || ''))
      .sort((a,b) => a.availableAfter.localeCompare(b.availableAfter));
    if (!ordered.length) return '';
    const last = ordered[ordered.length-1];
    const time = last.availableAfter;
    const studioTime = time < '20 h 00' ? '20 h 00' : time;
    const travel = last.mode && last.mode !== 'En studio' ? ' · à distance' : ' · trajet inclus';
    return 'Studio dès '+studioTime+(travel === ' · à distance' ? travel : '')+
      (possible.length ? ' · autre présence radio à confirmer' : '')+
      (appointments.length ? ' · rendez-vous à vérifier' : '');
  }

  function members(group,date) {
    const section = el('div');
    section.append(el('span','Artistes','label'));
    const moveFeedback=el('p','','artist-move-feedback');moveFeedback.setAttribute('role','status');
    if (typeof team.moveSeminarArtist === 'function') {
      const drop = el('div','Déposer un artiste de cette journée ici','artist-drop');
      drop.addEventListener('dragover',event=>{if(!draggedArtist||!event.dataTransfer.types.includes(artistDragType))return;event.preventDefault();event.dataTransfer.dropEffect='move';drop.classList.add('over');});
      drop.addEventListener('dragleave',()=>drop.classList.remove('over'));
      drop.addEventListener('drop',event=>{if(!draggedArtist||!event.dataTransfer.types.includes(artistDragType))return;event.preventDefault();drop.classList.remove('over');const source=draggedArtist;draggedArtist=null;if(source.groupId!==group.id)change(()=>team.moveSeminarArtist(source.groupId,group.id,source.id),'Artiste déplacé vers '+group.name+'.',undefined,moveFeedback);});
      section.append(drop,moveFeedback);
    }
    const list = el('ul',undefined,'members');
    const members = group.artistIds.map(id => current.artists.find(artist => artist.id === id)).filter(Boolean);
    const ordered = members.map((artist,index) => ({artist,index,...availability(artist,date)}))
      .sort((a,b) => a.rank-b.rank || a.index-b.index);
    for (const {artist,known,radio,possible,tentative,appointments,available} of ordered) {
      const row = el('li',undefined,'member'+(available?' available':''));
      if(typeof team.moveSeminarArtist === 'function') {
        row.draggable=true;row.title='Faire glisser vers un autre groupe';
        row.addEventListener('dragstart',event=>{document.body?.classList.add('drag-artist');draggedArtist={id:artist.id,groupId:group.id};event.dataTransfer.setData(artistDragType,artist.id);event.dataTransfer.effectAllowed='move';row.classList.add('dragging');});
        row.addEventListener('dragend',()=>{document.body?.classList.remove('drag-artist');draggedArtist=null;row.classList.remove('dragging');document.querySelectorAll('.artist-drop.over').forEach(node=>node.classList.remove('over'));});
      }
      if (/^data:image\/(?:png|jpe?g|webp);base64,/i.test(artist.media)) {
        const image = el('img',undefined,'portrait');image.alt = '';image.src = artist.media;row.append(image);
      }
      const info = el('div',undefined,'member-main');
      const nameLine = el('div',undefined,'member-name-line');
      nameLine.append(el('strong',artist.name));info.append(nameLine);
      if (available) {
        row.title = 'Pas d’émission ce jour selon la régie';
      } else if (!known && !radio.length) {
        info.append(el('span','Disponibilité radio à vérifier','availability-pending'));
      }
      for (const appearance of radio) {
        const slot = current.broadcasts?.find(day => day.date === date)?.shows?.find(show => show.number === appearance.show);
        const range = slot?.start && slot?.end ? ' : '+timeLabel(slot.start)+' – '+timeLabel(slot.end) : '';
        info.append(el('span','Radio · émission '+appearance.show+range.replace(' : ',' · ')+
          (appearance.callUnconfirmed ? ' · convocation à confirmer' : ''),'radio-conflict'));
      }
      const returnTime = radioReturnLabel(radio,possible,appointments);
      if (returnTime) info.append(el('span',returnTime,'return-available'+(/dès 20 h 00$/.test(returnTime) ? ' on-time' : '')));
      if (radio.some(item => /^\d{2} h \d{2}$/.test(item.availableAfter||'') && item.availableAfter > '20 h 00')) {
        info.append(el('span','Arrive après le début (20 h)','group-conflict'));
      }
      for (const appearance of possible) info.append(el('span','Titre prévu · émission '+appearance.show+' : présence à confirmer','availability-pending'));
      if (tentative) info.append(el('span','Participation au séminaire à confirmer','availability-pending'));
      const matches = (current.matches[artist.name] || []).filter(match => members.some(other => other.name === match.name));
      if (matches.length) nameLine.append(...matchInfo(artist.name,matches,'matches-'+date+'-'+group.id+'-'+artist.id));
      const remove = button('×',() => change(() => team.changeSeminarArtist(group.id,artist.id,false),'Artiste retiré de l’équipe.'));
      remove.setAttribute('aria-label','Retirer '+artist.name+' de '+group.name);row.append(info,remove);
      if(typeof team.moveSeminarArtist === 'function'){
        const move=el('details',undefined,'artist-move');move.append(el('summary','Déplacer'));
        const destination=el('select');destination.setAttribute('aria-label','Destination pour '+artist.name);
        for(const target of current.teams.filter(item=>item.id!==group.id)){const option=el('option',target.name);option.value=target.id;destination.append(option);}
        move.append(destination,button('Confirmer',()=>{if(destination.value)change(()=>team.moveSeminarArtist(group.id,destination.value,artist.id),'Artiste déplacé.',undefined,moveFeedback)}));row.append(move);
      }
      list.append(row);
    }
    if (!members.length) section.append(el('p','Équipe à composer.','empty'));else section.append(list);
    const used = new Set(current.teams.flatMap(item => item.artistIds));
    const select = el('select');select.setAttribute('aria-label','Ajouter un artiste à '+group.name);
    const placeholder = el('option','Ajouter un artiste…');placeholder.value = '';select.append(placeholder);
    for (const artist of current.artists.filter(item => !used.has(item.id))) {
      const option = el('option',artist.name);option.value = artist.id;select.append(option);
    }
    const add = button('Ajouter',() => {if (select.value) change(() => team.changeSeminarArtist(group.id,select.value,true),'Artiste ajouté à l’équipe.');});
    const controls = el('div',undefined,'assign');controls.append(select,add);section.append(controls);return section;
  }

  function groupConflicts(date) {
    const notes=[];
    for(const group of current.teams){
      for(const id of group.artistIds){
        const artist=current.artists.find(item=>item.id===id);
        const late=(current.radio?.[id]||[]).filter(item=>item.date===date && /^\d{2} h \d{2}$/.test(item.availableAfter||'') && item.availableAfter>'20 h 00')
          .sort((a,b)=>b.availableAfter.localeCompare(a.availableAfter))[0];
        if(artist&&late)notes.push(artist.name+' · '+group.name+' : arrivée estimée à '+late.availableAfter+' après l’émission '+late.show+' et le trajet.');
      }
      const names=group.artistIds.map(id=>current.artists.find(item=>item.id===id)?.name?.toLowerCase());
      if(names.includes('thb')&&names.includes('trk'))notes.push(group.name+' : THB et TRK doivent être séparés.');
      if(group.artistIds.length===1)notes.push(group.name+' : un seul artiste affecté ; collaboration à organiser.');
    }
    const assigned=new Set(current.teams.flatMap(group=>group.artistIds));
    const unassigned=(current.featuredArtistIds||[]).filter(id=>!assigned.has(id)).map(id=>current.artists.find(item=>item.id===id)?.name).filter(Boolean);
    if(unassigned.length)notes.push('Casting radio sans groupe studio : '+unassigned.join(', ')+' · affectation à confirmer.');
    if(!notes.length)return null;
    const panel=el('section',undefined,'conflict-summary');panel.append(el('strong','Points à vérifier · '+notes.length));
    const list=el('ul');for(const note of notes)list.append(el('li',note));panel.append(list);return panel;
  }

  function roles(group,byRoom = false) {
    const box = el('div',undefined,'roles');
    for (const [field,label] of [['engineer','Ingénieur·e du son'],['beatmaker','Beatmaker']]) {
      const key = group.id+':'+field, existing = drafts.get(key);
      const wrapper = el('div',undefined,'role');
      const text = el('label',label);const input = el('input');
      input.type = 'text';input.maxLength = 120;input.placeholder = 'À renseigner';input.value = existing?.value ?? group[field];
      input.setAttribute('aria-label',label+' · '+(byRoom ? group.room : group.name));
      input.addEventListener('input',() => {
        const draft = drafts.get(key) || {previous:group[field]};draft.value = input.value;drafts.set(key,draft);
      });
      const save = button('Enregistrer',() => {
        const draft = drafts.get(key) || {value:input.value,previous:group[field]};
        change(() => team.saveSeminarRole(group.id,field,draft.value,draft.previous),label+' enregistré.',() => drafts.delete(key));
      });
      const fields = el('div');fields.append(input,save);wrapper.append(text,fields);box.append(wrapper);
    }
    return box;
  }

  function roomConfiguration(group) {
    const box = el('details',undefined,'room-config');
    box.append(el('summary','Configuration du studio'));
    if (group.room === 'Grand studio') {
      box.append(el('p','Guitares, basse, batterie, piano, synthétiseurs, amplis, micros et matériel de production professionnel.'));
    } else {
      const role = group.kind === 'Cabine voix' ? 'Studio avec cabine voix.' : 'Studio de production : micro voix apporté par l’équipe.';
      box.append(el('p',role+' Fiche commune aux quatre studios ; matériel par cabine à confirmer.'));
      const list = el('ul');
      for (const item of ['Clavier M-Audio Keystation 88 M83','Préampli UAD Solo 610','Carte son UAD Volt 2',
        'Micro Shure SM7','Enceintes Mackie / Yamaha','Mackie Big Knob']) list.append(el('li',item));
      box.append(list,el('p','Capacité des cabines indiquée : 5 à 6 personnes.'));
    }
    box.append(roomPicture(group));
    const link = el('a','Voir les photos et les cabines');link.href = '#studio-config';
    link.addEventListener('click',() => {const panel = document.getElementById('studio-config');if (panel) panel.open = true;});
    box.append(link);return box;
  }

  function roomPicture(group) {
    const figure = el('figure',undefined,'room-photo');const image = el('img');
    const grand = group.room === 'Grand studio';
    const production = group.kind === 'Micro voix apporté';
    image.src = grand ? '../assets/studios/grand-studio-2.webp' : production ?
      '../assets/studios/studio-enregistrement.webp' : '../assets/studios/studio-cabine.webp';
    image.alt = grand ? 'Régie du grand studio' : production ?
      'Vue illustrative d’une cabine de production' : 'Vue illustrative d’un studio avec cabine voix';
    image.loading = 'lazy';figure.append(image,el('figcaption',grand ? 'Grand studio' : production ?
      'Cabine de production · vue illustrative' : 'Cabine voix · vue illustrative'));
    return figure;
  }

  function beatsByIds(ids) {
    const byId = new Map(current.beats.map(beat => [beat.id,beat]));
    return ids.map(id => byId.get(id)).filter(Boolean);
  }

  const publicAudio = 'https://hgvwsbpkjqskhinjmgmf.supabase.co/storage/v1/object/public/instrus/';
  let activeDownload;

  function safeFileName(value) {
    return String(value || '').replace(/[\\/:*?"<>|\u0000-\u001f\u007f]/g,'-')
      .replace(/\s+/g,' ').trim().slice(0,100).replace(/[. ]+$/,'');
  }

  function packFiles(beats) {
    return beats.flatMap((beat,index) => {
      if (typeof beat.media !== 'string' || !beat.media.startsWith(publicAudio)) return [];
      const ext = new URL(beat.media).pathname.match(/\.(mp3|wav|m4a|aac|ogg|opus|flac|aif|aiff|webm|m4b|mp4|wma)$/i)?.[0];
      if (!ext) return [];
      const title = safeFileName(beat.name) || 'Prod';
      const name = title.toLowerCase().endsWith(ext.toLowerCase()) ? title : title+ext.toLowerCase();
      return [{name:String(index+1).padStart(2,'0')+' - '+name,url:beat.media,audio:true}];
    });
  }

  function packDownload(group,date) {
    const beats = beatsByIds(group.beats?.[date] || []);
    const files = packFiles(beats);
    const key = 'download-pack-'+date+'-'+group.id;
    const excluded = beats.length-files.length;
    const wrap = el('div',undefined,'pack-download');
    const feedback = el('p',activeDownload?.key === key ? activeDownload.message :
      !files.length ? 'Aucun fichier audio téléchargeable dans ce pack.' :
      excluded ? excluded+' lien(s) externe(s) ou fichier(s) non téléchargeable(s) hors du ZIP.' : '');
    feedback.id = key+'-status';
    feedback.setAttribute('role','status');

    const download = button('Télécharger le pack de prods', async () => {
      if (activeDownload) {
        feedback.textContent = 'Un pack est déjà en cours de préparation.';
        return;
      }
      const job = {key,message:''};
      activeDownload = job;
      download.disabled = true;
      const report = message => {
        job.message = message;
        const liveFeedback = document.getElementById(key+'-status');
        if (liveFeedback) liveFeedback.textContent = message;
      };
      try {
        report('Préparation du ZIP…');
        const zip = await ZipArchive.create(files,index => {
          report('Préparation du ZIP · '+(index+1)+' / '+files.length);
        });
        const url = URL.createObjectURL(zip);
        const link = el('a');
        link.href = url;
        link.download = 'Planete Rap Ivoire - '+(safeFileName(group.name)||'Groupe')+' - '+date+'.zip';
        document.body.append(link);
        try {
          link.click();
        } finally {
          link.remove();
          setTimeout(() => URL.revokeObjectURL(url),60000);
        }
        report('ZIP prêt · '+files.length+' fichier(s) audio'+(excluded ? ' · '+excluded+' élément(s) hors ZIP' : '')+'.');
      } catch (error) {
        report('Téléchargement interrompu ('+error.message+'). Réessaie.');
      } finally {
        activeDownload = undefined;
        const currentButton = document.getElementById(key);
        if (currentButton) {
          currentButton.disabled = currentButton.dataset.hasFiles !== 'true';
        }
      }
    });
    download.id = key;
    download.dataset.hasFiles = String(files.length>0);
    download.setAttribute('aria-label','Télécharger le pack de prods de '+group.name);
    download.setAttribute('aria-describedby',feedback.id);
    download.disabled = !files.length || activeDownload?.key === key;
    wrap.append(download,feedback);
    return wrap;
  }

  function beatSession(group,date,appointment,byRoom = false) {
    const assigned = appointment ? appointment.beatIds : group.beats[date] || [];
    const sessionLabel = appointment || byRoom ? group.room : group.name;
    const chosen = beatsByIds(assigned);
    const box = el('div',undefined,'session');
    const count = chosen.length+' prod'+(chosen.length>1?'s':'');
    box.append(el('p','Prods choisies pour la session · '+count,'session-title'));
    const canEdit = !appointment || typeof team.changeAppointmentBeat === 'function';
    const saveBeat = (id,add) => appointment ? team.changeAppointmentBeat(appointment.id,id,add) : team.changeSeminarBeat(date,group.id,id,add);
    const drop = el('div','Déposer une prod ici','drop');
    drop.addEventListener('dragover',event => {
      if (!dragged || !event.dataTransfer.types.includes(type)) return;
      event.preventDefault();event.dataTransfer.dropEffect = draggedSource ? 'move' : 'copy';drop.classList.add('over');
    });
    drop.addEventListener('dragleave',event => {if (!drop.contains(event.relatedTarget)) drop.classList.remove('over');});
    drop.addEventListener('drop',event => {
      if (!dragged || !event.dataTransfer.types.includes(type)) return;
      event.preventDefault();drop.classList.remove('over');const beat = dragged;const source = draggedSource;dragged = null;draggedSource = null;
      if (!canEdit) return;
      if (source) {
        if (source.date !== date || appointment || byRoom) {status.textContent = 'Déplace la prod vers un autre groupe du même jour.';return;}
        if (source.groupId !== group.id) change(() => team.moveSeminarBeat(date,source.groupId,group.id,beat),'Prod déplacée vers '+group.name+'.');
      } else change(() => saveBeat(beat,true),'Prod ajoutée à la session.');
    });
    if (canEdit) box.append(drop);
    const select = el('select');select.setAttribute('aria-label','Choisir une prod pour '+sessionLabel);
    const placeholder = el('option','Ajouter une prod…');placeholder.value = '';select.append(placeholder);
    for (const beat of current.beats.filter(item => !assigned.includes(item.id))) {
      const option = el('option',beat.name);option.value = beat.id;select.append(option);
    }
    const add = button('Ajouter',() => {if (select.value) change(() => saveBeat(select.value,true),'Prod ajoutée à la session.');});
    const controls = el('div',undefined,'assign');controls.append(select,add);if (canEdit) box.append(controls);
    if (!chosen.length) box.append(el('p','Aucune prod attribuée.','empty'));
    const list = el('ul',undefined,'beat-list');
    for (const beat of chosen) {
      const row = el('li');row.append(el('span',beat.name));
      if (!appointment && !byRoom && typeof team.moveSeminarBeat === 'function') {
        row.draggable = true;row.title = 'Faire glisser vers un autre groupe du même jour';
        row.addEventListener('dragstart',event => {dragged = beat.id;draggedSource = {date,groupId:group.id};event.dataTransfer.setData(type,beat.id);event.dataTransfer.effectAllowed = 'move';row.classList.add('dragging');});
        row.addEventListener('dragend',() => {dragged = null;draggedSource = null;row.classList.remove('dragging');document.querySelectorAll('.drop.over').forEach(node => node.classList.remove('over'));});
      }
      if (beat.media && /(?:soundcloud\.com|snd\.sc)/i.test(beat.media)) {
        const link = el('a','Ouvrir');link.href = beat.media;link.target = '_blank';link.rel = 'noopener noreferrer';row.append(link);
      }
      const remove = button('×',() => change(() => saveBeat(beat.id,false),'Prod retirée de la session.'));
      remove.setAttribute('aria-label','Retirer '+beat.name+' de '+sessionLabel);if (canEdit) row.append(remove);list.append(row);
    }
    box.append(list);
    const playable = chosen.filter(beat => /^https?:\/\//i.test(beat.media) && !/(?:soundcloud\.com|snd\.sc)/i.test(beat.media));
    const player = el('div',undefined,'player');const caption = el('p',playable.length?'':'Ajoute une prod pour l’écouter ici.');const audio = el('audio');
    audio.controls = true;audio.preload = 'none';audio.dataset.session = appointment ? 'rdv:'+appointment.id : date+':'+group.id;
    audio.setAttribute('aria-label','Lecteur des prods de '+sessionLabel);
    let position = 0;
    function selectBeat(index,play) {
      if (!playable.length) return;
      position = (index+playable.length)%playable.length;const beat = playable[position];
      if (audio.getAttribute('src') !== beat.media) audio.src = beat.media;
      caption.textContent = (position+1)+' / '+playable.length+' · '+beat.name;
      if (play) audio.play().catch(() => {caption.textContent = 'Lecture impossible · '+beat.name;});
    }
    audio.restoreBeat = (url,time,playing) => {
      const index = playable.findIndex(beat => beat.media === url);if (index < 0) return;
      selectBeat(index,false);const seek = () => {try {audio.currentTime = time;} catch {}};
      if (audio.readyState) seek();else audio.addEventListener('loadedmetadata',seek,{once:true});
      if (playing) audio.play().catch(() => {});
    };
    const previous = button('⏮',() => selectBeat(position-1,true));previous.setAttribute('aria-label','Prod précédente');
    const next = button('⏭',() => selectBeat(position+1,true));next.setAttribute('aria-label','Prod suivante');
    previous.disabled = next.disabled = playable.length < 2;
    audio.addEventListener('play',() => document.querySelectorAll('audio').forEach(other => {if (other !== audio) other.pause();}));
    audio.addEventListener('ended',() => {if (position < playable.length-1) selectBeat(position+1,true);});
    selectBeat(0,false);player.append(caption,previous,audio,next);box.append(player);return box;
  }

  const tuesdayDate = '2026-12-22';
  const appointmentStarts = ['20:00','20:30','21:00','21:30','22:00','22:30','23:00','23:30','00:00','00:30','01:00','01:30'];
  function timeLabel(value) {return value.replace(':',' h ');}
  function endTime(value) {
    const minutes = Number(value.slice(0,2))*60 + Number(value.slice(3))+90;
    return String(Math.floor((minutes%1440)/60)).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0');
  }
  function slotMinutes(value,isEnd=false) {
    const h = Number(value.slice(0,2));
    return (h < 12 ? h+24 : h)*60+Number(value.slice(3));
  }
  function roomTaken(appointments,start) {
    const from = slotMinutes(start), end = slotMinutes(endTime(start),true);
    return appointments.some(item => from < slotMinutes(item.end,true) && end > slotMinutes(item.start));
  }
  function rankedArtists(date,ids) {
    const allowed = ids ? new Set(ids) : null;
    return current.artists.filter(artist => !allowed || allowed.has(artist.id))
      .map((artist,index) => ({artist,index,...availability(artist,date)}))
      .sort((a,b) => a.rank-b.rank || a.index-b.index);
  }
  function artistSelect(label,date,initial,exclude = []) {
    const select = el('select');select.setAttribute('aria-label',label);
    const empty = el('option','Choisir un artiste…');empty.value = '';select.append(empty);
    for (const entry of rankedArtists(date)) {
      if (exclude.includes(entry.artist.id)) continue;
      const suffix = entry.available ? ' · libre selon le planning' : entry.radio.length ? ' · radio ce jour' :
        entry.appointments.length ? ' · rendez-vous prévu' : ' · à confirmer';
      const option = el('option',entry.artist.name+suffix);option.value = entry.artist.id;select.append(option);
    }
    select.value = initial || '';return select;
  }
  function tuesdayGantt(ordered) {
    const wrapper=el('section',undefined,'availability-gantt');
    wrapper.append(el('h3','Disponibilités du mardi · 20 h – 3 h'),el('p','Vert : disponible selon la régie · orange : radio et trajet · bleu : rendez-vous · fond sombre : disponibilité à confirmer. Les autres engagements restent à confirmer.','gantt-note'));
    const scroller=el('div',undefined,'gantt-scroll');scroller.setAttribute('tabindex','0');scroller.setAttribute('role','region');scroller.setAttribute('aria-label','Diagramme des disponibilités du mardi');
    const grid=el('div',undefined,'gantt-grid');const top=el('div','Artiste','gantt-name gantt-head');grid.append(top);const ticks=el('div',undefined,'gantt-ticks');for(let h=20;h<=27;h++){const tick=el('span',h===24?'minuit':(h%24)+' h');tick.style.left=((h-20)/7*100)+'%';ticks.append(tick)}grid.append(ticks);
    const parse=value=>{const m=String(value||'').match(/(\d{1,2})\s*(?:h|:)\s*(\d{1,2})?/i);return m?Number(m[1])*60+Number(m[2]||0):null};
    const rows=[...ordered].sort((a,b)=>{const returnTime=x=>x.radio.length?Math.max(...x.radio.map(y=>parse(y.availableAfter)||1200)):1200;return returnTime(a)-returnTime(b)||a.artist.name.localeCompare(b.artist.name,'fr')});
    for(const entry of rows){const name=el('div',undefined,'gantt-name');name.append(el('strong',entry.artist.name));if(entry.radio.length){const last=[...entry.radio].sort((a,b)=>a.show-b.show).at(-1);name.append(el('small','Atelier dès '+(last.availableAfter<'20 h 00'?'20 h 00':last.availableAfter)+' · trajet inclus'))}if(entry.possible.length||entry.tentative)name.append(el('small','À confirmer'));grid.append(name);const track=el('div',undefined,'gantt-track');track.setAttribute('aria-label',entry.artist.name+' : voir les intervalles radio, trajets et rendez-vous');
      const reliable=!entry.possible.length&&!entry.tentative&&entry.radio.every(item=>parse(item.unavailableFrom)!==null&&parse(item.availableAfter)!==null);if(reliable){const base=el('div',undefined,'gantt-segment gantt-free');base.style.left='0%';base.style.width='100%';base.title='Créneau libre selon les informations de la régie';track.append(base)}
      function block(start,end,cls,label){if(start===null||end===null)return;start=Math.max(1200,start);end=Math.min(1620,end);if(end<=start)return;const seg=el('div',undefined,'gantt-segment '+cls);seg.style.left=((start-1200)/420*100)+'%';seg.style.width=((end-start)/420*100)+'%';seg.title=label;seg.setAttribute('aria-label',label);track.append(seg)}
      for(const radio of entry.radio)block(parse(radio.unavailableFrom),parse(radio.availableAfter),'gantt-radio','Émission '+radio.show+' et trajet · '+radio.unavailableFrom+' – '+radio.availableAfter);
      for(const appointment of current.appointments||[])if(appointment.date===tuesdayDate&&appointment.artistIds?.includes(entry.artist.id))block(slotMinutes(appointment.start),slotMinutes(appointment.end,true),'gantt-booked','Rendez-vous · '+appointment.start+' – '+appointment.end);
      grid.append(track)}
    scroller.append(grid);wrapper.append(scroller);return wrapper;
  }

  function tuesdayAvailability() {
    const section = el('section',undefined,'tuesday-availability');
    section.append(el('h2','Qui est dispo mardi ?'));
    const candidates = Array.isArray(current.studioCandidateIds) ? current.studioCandidateIds : current.teams.flatMap(group => group.artistIds);
    const ordered = rankedArtists(tuesdayDate,candidates);
    const line = (title,entries,label,cls) => {
      const row = el('div',undefined,'dispo-row');row.append(el('strong',title+' · '+entries.length));
      const chips = el('div',undefined,'available-artists');
      for (const entry of entries) {const chip = el('span',label(entry),cls);if (entry.why) chip.title = entry.why;chips.append(chip);}
      if (!entries.length) chips.append(el('span','Personne','empty'));
      row.append(chips);return row;
    };
    const free = ordered.filter(entry => entry.available);
    const filmed = ordered.filter(entry => entry.radio.length);
    const pending = ordered.filter(entry => !entry.available && !entry.radio.length).map(entry => ({...entry,why:entry.tentative ? 'Participation au séminaire à confirmer' :
      entry.possible.length ? 'Titre prévu en émission, présence à confirmer' : entry.appointments.length ? 'Déjà inscrit à un rendez-vous' : 'Disponibilité radio à vérifier'}));
    section.append(line('Libres toute la soirée',free,entry => entry.artist.name,'available-chip'));
    section.append(line('Après leur émission',filmed,entry => {
      const after = entry.radio.map(item => item.availableAfter).filter(time => /^\d{2} h \d{2}$/.test(time || '')).sort().at(-1);
      return entry.artist.name+' · É'+entry.radio.map(item => item.show).join('-')+(after && after > '20 h 00' ? ' · dès '+after : '');
    },'busy-chip'));
    if (pending.length) section.append(line('À vérifier',pending,entry => entry.artist.name+' ⓘ','pending-chip'));
    return section;
  }

  function tuesdayPlanning(all) {
    const rows = ['20:00','21:30','23:00','00:30','02:00'];
    const wrap = el('div',undefined,'planning-scroll');wrap.setAttribute('tabindex','0');
    const table = el('table',undefined,'planning-grid');
    const head = el('tr');head.append(el('th','Créneau'));
    for (const group of current.teams) head.append(el('th',group.room));
    table.append(head);
    for (const start of rows) {
      const from = slotMinutes(start), to = Math.min(from + 90, 27*60);
      const tr = el('tr');tr.append(el('th',timeLabel(start)+' – '+(start==='02:00'?'03 h 00':timeLabel(endTime(start)))));
      for (const group of current.teams) {
        const booked = all.filter(item => item.roomId === group.id && slotMinutes(item.start) < to && slotMinutes(item.end,true) > from);
        const td = el('td',undefined,booked.length ? 'taken' : 'free');
        if (!booked.length) td.textContent = 'libre';
        for (const item of booked) {
          const names = item.artistIds.map(id => current.artists.find(artist => artist.id === id)?.name).filter(Boolean).join(' + ');
          td.append(el('span',(item.start !== start ? timeLabel(item.start)+' · ' : '')+(names || 'À préciser')));
        }
        tr.append(td);
      }
      table.append(tr);
    }
    wrap.append(table);return wrap;
  }

  function appointmentCard(group,appointment) {
    const card = el('article',undefined,'appointment');
    card.append(el('strong',timeLabel(appointment.start)+' – '+timeLabel(appointment.end)));
    const names = appointment.artistIds.map(id => current.artists.find(artist => artist.id === id)?.name).filter(Boolean);
    card.append(el('p',names.join(' + ') || 'Artiste à préciser','appointment-artists'));
    card.append(el('p',names.length < 2 ? 'Proposition ouverte à un invité · à confirmer' : 'Proposition de collaboration · à confirmer','appointment-status'));
    for (const warning of [...(appointment.issues?.errors || []),...(appointment.issues?.warnings || [])]) {
      card.append(el('p',warning,'appointment-warning'));
    }
    const feedback = el('p','','form-feedback');feedback.setAttribute('role','status');
    if (typeof team.joinSeminarAppointment === 'function' && appointment.artistIds.length < 3) {
      const select = artistSelect('Rejoindre ce rendez-vous',tuesdayDate,joinDrafts.get(appointment.id),appointment.artistIds);
      select.addEventListener('change',() => joinDrafts.set(appointment.id,select.value));
      const join = button('Ajouter un invité',() => {
        if (!select.value) {feedback.textContent = 'Choisis un artiste à ajouter.';return;}
        change(() => team.joinSeminarAppointment(appointment.id,select.value),'Invité ajouté au rendez-vous.',
          () => joinDrafts.delete(appointment.id),feedback);
      });
      const joinRow = el('div',undefined,'appointment-join');joinRow.append(select,join);card.append(joinRow);
    }
    if (typeof team.deleteSeminarAppointment === 'function') {
      card.append(button('Retirer le rendez-vous',() => change(() => team.deleteSeminarAppointment(appointment.id,appointment),
        'Rendez-vous retiré.',undefined,feedback),'appointment-delete'));
    }
    const prods = el('details',undefined,'appointment-prods');prods.append(el('summary','Prods de cette session'),beatSession(group,tuesdayDate,appointment));
    card.append(feedback,prods);
    return card;
  }

  function appointmentForm(group,appointments) {
    const availableStarts = appointmentStarts.filter(start => !roomTaken(appointments,start));
    let draft = appointmentDrafts.get(group.id);
    if (!draft) {
      draft = {start:availableStarts[0] || '',host:'',guest:'',third:''};appointmentDrafts.set(group.id,draft);
    }
    const form = el('div',undefined,'appointment-form');
    form.append(el('strong','Proposer une session de 1 h 30'));
    const start = el('select');start.setAttribute('aria-label','Créneau · '+group.room);
    const placeholder = el('option','Choisir un créneau…');placeholder.value = '';start.append(placeholder);
    for (const time of appointmentStarts) {
      const taken = roomTaken(appointments,time);
      const end = endTime(time);
      const option = el('option',timeLabel(time)+' – '+timeLabel(end)+(taken?' · studio occupé':''));
      option.value = time;option.disabled = taken;start.append(option);
    }
    start.value = availableStarts.includes(draft.start) ? draft.start : '';
    start.addEventListener('change',() => {draft.start = start.value;});
    const host = artistSelect('Artiste qui propose · '+group.room,tuesdayDate,draft.host);
    const guest = artistSelect('Premier invité · '+group.room,tuesdayDate,draft.guest);
    const third = artistSelect('Deuxième invité · '+group.room,tuesdayDate,draft.third);
    host.addEventListener('change',() => {draft.host = host.value;});
    guest.addEventListener('change',() => {draft.guest = guest.value;});
    third.addEventListener('change',() => {draft.third = third.value;});
    const feedback = el('p','','form-feedback');feedback.setAttribute('role','status');
    const save = button('Proposer le rendez-vous',() => {
      if (!start.value || !host.value) {feedback.textContent = 'Choisis un créneau et un artiste.';return;}
      const input = {id:'rdv-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,10),
        date:tuesdayDate,roomId:group.id,start:start.value,end:endTime(start.value),
        artistIds:[host.value,guest.value,third.value].filter(Boolean)};
      change(() => team.createSeminarAppointment(input),'Rendez-vous proposé dans le planning.',
        () => appointmentDrafts.delete(group.id),feedback);
    });
    const field = (label,control) => {const wrap = el('label');wrap.append(el('span',label),control);return wrap;};
    form.append(field('Créneau de 1 h 30',start),field('Artiste qui propose',host),
      field('Invité 1 · facultatif',guest),field('Invité 2 · facultatif',third),save,feedback,
      el('p','Les invités sont facultatifs. La proposition est visible sur le planning ; aucun message n’est envoyé automatiquement.','appointment-note'));
    return form;
  }

  function tuesdayRooms() {
    const section = el('section',undefined,'tuesday-rooms');
    section.append(el('h2','Studios · rendez-vous du mardi'),
      el('p','Séances de 1 h 30 entre 20 h et 3 h le lendemain. Un artiste propose un créneau et peut inviter jusqu’à deux artistes.','tuesday-note'));
    const rooms = el('div',undefined,'teams');
    const all = Array.isArray(current.appointments) ? current.appointments : [];
    section.append(tuesdayPlanning(all));
    for (const [index,group] of current.teams.entries()) {
      const card = el('article',undefined,'team studio-room');card.dataset.team = String(index);
      card.append(el('h3',group.room),el('p',group.kind,'room'),packDownload(group,tuesdayDate));
      const appointments = all.filter(item => item.roomId === group.id);

      const equipment = el('details',undefined,'studio-details');
      equipment.append(el('summary','Infos du studio et équipe technique'),roomPicture(group),roomConfiguration(group),roles(group,true),
        beatSession(group,tuesdayDate,null,true));card.append(equipment);
      if (!Array.isArray(current.appointments)) card.append(el('p','Rendez-vous en cours d’actualisation.','empty'));
      else if (!appointments.length) card.append(el('p','Aucun rendez-vous proposé.','empty'));
      for (const appointment of appointments) card.append(appointmentCard(group,appointment));
      if (typeof team.createSeminarAppointment === 'function') {
        const propose = el('details',undefined,'appointment-create');propose.append(el('summary','＋ Proposer une session'),appointmentForm(group,appointments));card.append(propose);
      }
      rooms.append(card);
    }
    section.append(rooms);return section;
  }

  function broadcasts(day) {
    const section = el('section',undefined,'broadcasts');
    section.append(el('h2','Enregistrements Skyrock'));
    if (!Array.isArray(current.broadcasts)) {
      section.append(el('p','Horaires en cours d’actualisation.','broadcast-note'));
      return section;
    }
    const shows = current.broadcasts?.find(item => item.date === day.date)?.shows || [];
    if (!shows.length) {
      section.append(el('p','Aucune émission enregistrée ce jour.','broadcast-note'));
      return section;
    }
    const list = el('div',undefined,'broadcast-list');
    const clock = time => typeof time === 'string' ? time.replace(':',' h ') : '';
    for (const show of shows) {
      const card = el('div',undefined,'broadcast-card');
      card.append(el('strong','Émission '+show.number),el('span',clock(show.start)+' – '+clock(show.end)));
      card.append(el('small',show.call ? 'Convocation : '+clock(show.call) : 'Convocation à confirmer'));
      list.append(card);
    }
    section.append(list);
    return section;
  }

  function renderApercu() {
    if (!apercu) return;
    const box = el('section',undefined,'apercu');
    box.append(el('h2','En bref'));
    const grid = el('div',undefined,'apercu-days');
    for (const day of current.days) {
      const card = el('article',undefined,'apercu-day');
      card.append(el('strong',day.label));
      if (day.date === tuesdayDate) {
        const count = Array.isArray(current.appointments) ? current.appointments.length : 0;
        card.append(el('p','Skyrock : émissions 4 et 5 l’après-midi.'),el('p','Studio de 20 h à 3 h le lendemain sur rendez-vous : '+count+' session'+(count>1?'s':'')+' proposée'+(count>1?'s':'')+' dans les 5 studios.'));
      } else {
        if (day.date === '2026-12-21') card.append(el('p','Skyrock : émissions 1, 2 et 3 de 14 h à 17 h.'));
        const list = el('ul');
        for (const group of current.teams) {
          const late = day.date === '2026-12-21' ? group.artistIds.filter(id => (current.radio?.[id] || []).some(item => item.date === day.date && (item.availableAfter || '') > '20 h 00')).length : 0;
          const li = el('li');li.append(el('b',group.room),el('span',' · '+group.name+' · '+group.artistIds.length+' artiste'+(group.artistIds.length>1?'s':'')+(late ? ', dont '+late+' après 20 h' : '')));
          list.append(li);
        }
        card.append(el('p','Studio de 20 h à 3 h le lendemain, un groupe par studio :'),list);
      }
      const go = button('Voir le détail',() => {
        openDays.add(day.date);
        const node = programDays.querySelector?.('[data-date="'+day.date+'"]');
        if (node) {node.open = true;node.scrollIntoView?.({behavior:'smooth',block:'start'});}
      },'apercu-go');
      card.append(go);grid.append(card);
    }
    const notes = el('details',undefined,'apercu-notes');
    notes.append(el('summary','À confirmer · '+NOTES.length));
    const ul = el('ul');for (const note of NOTES) ul.append(el('li',note));notes.append(ul);
    box.append(grid,notes);apercu.replaceChildren(box);
  }

  function render() {
    if (!current) return;
    const content = JSON.stringify(current);
    if (content === signature) return;
    const playing = Array.from(programDays.querySelectorAll('audio')).map(audio => ({session:audio.dataset.session,
      url:audio.getAttribute('src'),time:audio.currentTime || 0,playing:!audio.paused}));
    renderStaff();renderDays();renderApercu();
    const nodes = current.days.map(day => {
      const section = el('details',undefined,'day-accordion');section.dataset.date = day.date;
      section.open = openDays.has(day.date);
      const heading = el('summary');
      heading.append(el('strong',day.label),el('span',day.date === tuesdayDate ?
        '20 h – 3 h · 5 studios · rendez-vous' : '20 h – 3 h · 5 groupes','day-subtitle'));
      section.addEventListener('toggle',() => {if (section.open) openDays.add(day.date);else openDays.delete(day.date);});
      const body = el('div',undefined,'day-body');
      body.append(broadcasts(day));
      if (day.date === tuesdayDate) {
        body.append(tuesdayAvailability(),tuesdayRooms());section.append(heading,body);return section;
      }
      const head = el('div',undefined,'teams-head');
      head.append(el('h2','Les 5 groupes en studio · 20 h – 3 h'),
        el('p','Fond vert : pas d’émission ce jour. Les autres passent d’abord à Skyrock puis rejoignent leur groupe.','availability-legend'));
      body.append(head);
      const conflicts=groupConflicts(day.date);if(conflicts){const fold=el('details',undefined,'conflict-fold');fold.append(el('summary','Points à vérifier · '+conflicts.querySelectorAll('li').length),conflicts);body.append(fold);}
      const teams = el('div',undefined,'teams');
      for (const [index,group] of current.teams.entries()) {
        const card = el('article',undefined,'team');card.dataset.team = String(index);
        card.append(el('h3',group.name),el('p',group.room+' · '+group.kind,'room'));
        const packLink = el('a','Ouvrir et partager le pack de prods');packLink.href='../packs/?g='+index+'&date='+encodeURIComponent(day.date)+'&v=20261214-prods1';packLink.target='_blank';packLink.rel='noopener noreferrer';card.append(packLink,packDownload(group,day.date));
        card.append(el('p',group.artistIds.length+' artiste'+(group.artistIds.length>1?'s':''),'group-count'));
        const names = group.artistIds.map(id => current.artists.find(artist => artist.id === id)?.name?.toLowerCase());
        if (names.includes('thb') && names.includes('trk')) {
          card.append(el('p','Conflit : THB et TRK ne doivent pas être dans le même studio.','group-alert'));
        }
        if (group.id === 'constellations' && names.includes('shado chris')) {
          card.append(el('p','Collaborations à organiser : Shado Chris avec MD et Didi B.','collaboration-note'));
        }
        const prods = el('details',undefined,'session-fold');
        const chosenCount = (group.beats?.[day.date] || []).length;
        prods.append(el('summary','Prods de la session · '+chosenCount),beatSession(group,day.date));
        prods.addEventListener('dragover',() => {if (dragged) prods.open = true;});
        card.append(members(group,day.date),roles(group),prods,roomConfiguration(group));teams.append(card);
      }
      body.append(teams);section.append(heading,body);return section;
    });
    programDays.replaceChildren(...nodes);
    for (const saved of playing) {
      const audio = Array.from(programDays.querySelectorAll('audio')).find(node => node.dataset.session === saved.session);
      audio?.restoreBeat?.(saved.url,saved.time,saved.playing);
    }
    renderCatalog();signature = content;
  }

  async function refresh() {
    if (busy || dragged || draggedArtist || document.hidden) return;
    busy = true;
    try {
      const result = await team.load();
      if (!result.seminar) throw new Error('Séminaire indisponible');
      current = result.seminar;render();status.textContent = 'Séminaire synchronisé avec la régie.';
    } catch {
      status.textContent = current ? 'Connexion interrompue. Le dernier programme reste affiché.' : 'Chargement indisponible. Nouvelle tentative automatique.';
    } finally {busy = false;}
  }
  document.addEventListener('visibilitychange',refresh);
  window.addEventListener('online',refresh);
  setInterval(refresh,30000);refresh();
})();

