'use strict';

(() => {
  const team = window.StudioTeam;
  if (!team) return;
  const daysNode = document.getElementById('days');
  const programDays = document.getElementById('program-days');
  const catalog = document.getElementById('catalog');
  const status = document.getElementById('status');
  const type = 'application/x-planete-rap-prod-seminaire';
  const drafts = new Map();
  let current, searchText = '', dragged = null, busy = false, signature = '', catalogPlayer;
  const openDays = new Set(['2026-12-20']);

  function el(tag,text,cls) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (cls) node.className = cls;
    return node;
  }
  function button(label,action,cls) {
    const node = el('button',label,cls);node.type = 'button';node.addEventListener('click',action);return node;
  }
  async function change(action,message,done) {
    if (busy) return;
    busy = true;status.textContent = 'Enregistrement…';
    try {
      const result = await action();
      if (done) done();
      current = result.seminar;signature = '';render();
      status.textContent = message;
    } catch (error) {
      status.textContent = error?.code === 'seminar-conflict' ?
        'Une modification vient d’être faite par l’équipe. Recharge la page avant de réessayer.' :
        'La modification n’a pas été enregistrée. Réessaie.';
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

  function renderCatalog() {
    const scroll = catalog.querySelector('.catalog-list')?.scrollTop || 0;
    const saved = catalogPlayer?.state();
    catalogPlayer = window.StudioLibraryPlayer.create(current.beats);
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
        const listen = button('▶ Écouter',event => {event.stopPropagation();catalogPlayer.play(beat.id);},'catalog-play');
        listen.draggable = false;listen.setAttribute('aria-label','Écouter '+beat.name+' dans le pack');row.append(listen);
      } else if (/(?:soundcloud\.com|snd\.sc)/i.test(beat.media)) {
        const link = el('a','Ouvrir SoundCloud');link.href = beat.media;link.target = '_blank';link.rel = 'noopener noreferrer';row.append(link);
      }
      row.addEventListener('dragstart',event => {
        dragged = beat.id;event.dataTransfer.setData(type,beat.id);event.dataTransfer.effectAllowed = 'copy';row.classList.add('dragging');
      });
      row.addEventListener('dragend',() => {
        dragged = null;row.classList.remove('dragging');document.querySelectorAll('.drop.over').forEach(node => node.classList.remove('over'));
      });
      list.append(row);
    }
    function filter() {
      searchText = search.value;
      const query = searchText.trim().toLocaleLowerCase('fr');
      for (const row of list.children) row.hidden = !row.dataset.search.includes(query);
    }
    search.addEventListener('input',filter);filter();catalog.replaceChildren(title,help,catalogPlayer.root,search,list);list.scrollTop = scroll;
    catalogPlayer.restore(saved);
  }

  function members(group,date) {
    const section = el('div');
    section.append(el('span','Artistes','label'));
    const list = el('ul',undefined,'members');
    const members = group.artistIds.map(id => current.artists.find(artist => artist.id === id)).filter(Boolean);
    for (const artist of members) {
      const row = el('li',undefined,'member');
      if (/^data:image\/(?:png|jpe?g|webp);base64,/i.test(artist.media)) {
        const image = el('img',undefined,'portrait');image.alt = '';image.src = artist.media;row.append(image);
      }
      const info = el('div',undefined,'member-main');info.append(el('strong',artist.name));
      for (const radio of (current.radio[artist.id] || []).filter(item => item.date === date)) {
        info.append(el('span','Radio · émission '+radio.show+' : indisponible de '+radio.unavailableFrom+' à '+radio.availableAfter+
          (radio.estimated ? ' (retour estimé)' : '')+' · trajet inclus','radio-conflict'));
      }
      const matches = (current.matches[artist.name] || []).filter(match => members.some(other => other.name === match.name));
      for (const match of matches) info.append(el('p','Match possible : '+match.name+' · '+match.reason,'member-match'));
      const remove = button('×',() => change(() => team.changeSeminarArtist(group.id,artist.id,false),'Artiste retiré de l’équipe.'));
      remove.setAttribute('aria-label','Retirer '+artist.name+' de '+group.name);row.append(info,remove);list.append(row);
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

  function roles(group) {
    const box = el('div',undefined,'roles');
    for (const [field,label] of [['engineer','Ingénieur·e du son'],['beatmaker','Beatmaker']]) {
      const key = group.id+':'+field, existing = drafts.get(key);
      const wrapper = el('div',undefined,'role');
      const text = el('label',label);const input = el('input');
      input.type = 'text';input.maxLength = 120;input.placeholder = 'À renseigner';input.value = existing?.value ?? group[field];
      input.setAttribute('aria-label',label+' · '+group.name);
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

  function beatSession(group,date) {
    const assigned = group.beats[date] || [];
    const chosen = assigned.map(id => current.beats.find(beat => beat.id === id)).filter(Boolean);
    const box = el('div',undefined,'session');
    const count = date === '2026-12-20' ? chosen.length+' / 4 prods' : chosen.length+' prod'+(chosen.length>1?'s':'');
    box.append(el('p','Prods de la session · '+count,'session-title'));
    const drop = el('div','Déposer une prod ici','drop');
    drop.addEventListener('dragover',event => {
      if (!dragged || !event.dataTransfer.types.includes(type)) return;
      event.preventDefault();event.dataTransfer.dropEffect = 'copy';drop.classList.add('over');
    });
    drop.addEventListener('dragleave',event => {if (!drop.contains(event.relatedTarget)) drop.classList.remove('over');});
    drop.addEventListener('drop',event => {
      if (!dragged || !event.dataTransfer.types.includes(type)) return;
      event.preventDefault();drop.classList.remove('over');const beat = dragged;dragged = null;
      change(() => team.changeSeminarBeat(date,group.id,beat,true),'Prod ajoutée à la session.');
    });
    box.append(drop);
    const select = el('select');select.setAttribute('aria-label','Choisir une prod pour '+group.name);
    const placeholder = el('option','Ajouter une prod…');placeholder.value = '';select.append(placeholder);
    for (const beat of current.beats.filter(item => !assigned.includes(item.id))) {
      const option = el('option',beat.name);option.value = beat.id;select.append(option);
    }
    const add = button('Ajouter',() => {if (select.value) change(() => team.changeSeminarBeat(date,group.id,select.value,true),'Prod ajoutée à la session.');});
    const controls = el('div',undefined,'assign');controls.append(select,add);box.append(controls);
    if (!chosen.length) box.append(el('p','Aucune prod attribuée.','empty'));
    const list = el('ul',undefined,'beat-list');
    for (const beat of chosen) {
      const row = el('li');row.append(el('span',beat.name));
      if (beat.media && /(?:soundcloud\.com|snd\.sc)/i.test(beat.media)) {
        const link = el('a','Ouvrir');link.href = beat.media;link.target = '_blank';link.rel = 'noopener noreferrer';row.append(link);
      }
      const remove = button('×',() => change(() => team.changeSeminarBeat(date,group.id,beat.id,false),'Prod retirée de la session.'));
      remove.setAttribute('aria-label','Retirer '+beat.name+' de '+group.name);row.append(remove);list.append(row);
    }
    box.append(list);
    const playable = chosen.filter(beat => /^https?:\/\//i.test(beat.media) && !/(?:soundcloud\.com|snd\.sc)/i.test(beat.media));
    const player = el('div',undefined,'player');const caption = el('p',playable.length?'':'Ajoute une prod pour l’écouter ici.');const audio = el('audio');
    audio.controls = true;audio.preload = 'none';audio.dataset.session = date+':'+group.id;
    audio.setAttribute('aria-label','Lecteur des prods de '+group.name);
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

  function render() {
    if (!current) return;
    const content = JSON.stringify(current);
    if (content === signature) return;
    const playing = Array.from(programDays.querySelectorAll('audio')).map(audio => ({session:audio.dataset.session,
      url:audio.getAttribute('src'),time:audio.currentTime || 0,playing:!audio.paused}));
    renderDays();
    const nodes = current.days.map(day => {
      const section = el('details',undefined,'day-accordion');section.dataset.date = day.date;
      section.open = openDays.has(day.date);
      const heading = el('summary');
      heading.append(el('strong',day.label),el('span','14 h – 22 h · 5 groupes','day-subtitle'));
      section.addEventListener('toggle',() => {if (section.open) openDays.add(day.date);else openDays.delete(day.date);});
      const body = el('div',undefined,'day-body');
      body.append(el('h2','Programme de la journée'));
      const timeline = el('div',undefined,'timeline');
      for (const step of day.steps) {
        const card = el('article',undefined,'step');
        card.append(el('time',step.time),el('strong',step.title),el('p',step.detail));timeline.append(card);
      }
      body.append(timeline);
      const head = el('div',undefined,'teams-head');
      head.append(el('h2','Les 5 équipes · noms proposés'),
        el('p','Convocation générale à 14 h · objectif : environ 5 artistes par équipe. Les passages radio et trajets priment sur la présence au studio.'));
      body.append(head);
      const teams = el('div',undefined,'teams');
      for (const [index,group] of current.teams.entries()) {
        const card = el('article',undefined,'team');card.dataset.team = String(index);
        card.append(el('h3',group.name),el('p',group.room+' · '+group.kind,'room'));
        card.append(el('p',group.artistIds.length+' artiste'+(group.artistIds.length>1?'s':'')+' · objectif 5',
          'group-count'+(group.artistIds.length>5?' over':'')));
        card.append(members(group,day.date),roles(group),beatSession(group,day.date));teams.append(card);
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
    if (busy || dragged || document.hidden) return;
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
