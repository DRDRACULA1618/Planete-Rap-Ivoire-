'use strict';

(() => {
  const feed = 'https://raw.githubusercontent.com/DRDRACULA1618/Planete-Rap-Ivoire-/programme-studio-public/programme.json';
  const team = window.StudioTeam;
  const planning = team && window.StudioPlanning;
  const program = document.getElementById('program');
  const status = document.getElementById('status');
  const parisClock = new Intl.DateTimeFormat('fr-FR', {timeZone:'Europe/Paris',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  const parisDate = new Intl.DateTimeFormat('en-CA', {timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit'});
  const validTime = value => typeof value === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
  const displayTime = value => value.replace(':',' h ');
  let signature;
  let editing = null;
  let busy = false;
  let refreshPending = false;
  let editRevision = 0;
  let beatBusy = 0;
  let draggedBeat = null;
  let beatSearch = '';
  let catalogPlayer;
  let catalogOpen = true;
  const beatDragType = 'application/x-planete-rap-prod';

  function el(tag, value, css) {
    const node = document.createElement(tag);
    if (value !== undefined) node.textContent = value;
    if (css) node.className = css;
    return node;
  }

  function button(label, handler, css) {
    const btn = el('button',label,css);
    btn.type = 'button';
    btn.addEventListener('click',handler);
    return btn;
  }

  function validate(data) {
    if (data?.version !== 2 || !Array.isArray(data.days) || !data.days.every(day =>
      typeof day.label === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day.date) && Array.isArray(day.slots) &&
      day.slots.every(slot => typeof slot.id === 'string' && typeof slot.label === 'string' &&
        (slot.time === null || validTime(slot.time)) && Array.isArray(slot.artists) &&
        slot.artists.every(name => typeof name === 'string')))) throw new Error('Programme indisponible');
    return data;
  }

  function portrait(name, source) {
    const face = el('span',name.split(/\s+/).map(word => word[0]).slice(0,2).join('').toUpperCase(),'portrait');
    face.setAttribute('aria-hidden','true');
    if (typeof source === 'string' && /^(?:https:\/\/|data:image\/(?:png|jpe?g|webp|avif);base64,|\.\.?\/|\/[^/])/i.test(source)) {
      const image = el('img');
      image.alt = '';
      image.loading = 'lazy';
      image.decoding = 'async';
      image.addEventListener('error',() => image.remove(),{once:true});
      image.src = source;
      face.prepend(image);
    }
    return face;
  }

  function closeEditor(focus) {
    if (!editing) return;
    const {form,trigger,conflict} = editing;
    form.remove();
    trigger.hidden = false;
    if (focus) trigger.focus();
    editing = null;
    if (conflict) refresh();
  }

  function openEditor(row, date, artist, current, trigger) {
    if (editing?.saving || planning?.isBusy?.()) return;
    closeEditor(false);
    const form = el('form',undefined,'arrival-form');
    form.setAttribute('aria-label','Heure d’entrée de '+artist);
    const label = el('label','Heure réelle d’arrivée · heure de Paris');
    const input = el('input');
    input.type = 'time';
    input.required = true;
    input.value = current || '';
    label.append(input);
    const submit = el('button','Enregistrer','primary');
    submit.type = 'submit';
    const feedback = el('p','','feedback');
    feedback.setAttribute('role','status');
    const cancel = button('Annuler',() => closeEditor(true));
    const controls = [submit,cancel];
    if (date === parisDate.format(new Date())) {
      controls.unshift(button('Maintenant',() => {input.value=parisClock.format(new Date());input.focus();}));
    }
    if (current) controls.push(button('Effacer l’entrée',() => save('')));
    form.append(label,...controls,feedback);
    const edit = {form,trigger,saving:false};
    trigger.hidden = true;
    editing = edit;
    row.append(form);
    input.focus();

    form.addEventListener('submit',event => {
      event.preventDefault();
      if (validTime(input.value)) save(input.value);
    });
    form.addEventListener('keydown',event => {
      if (event.key === 'Escape' && !edit.saving) {event.preventDefault();closeEditor(true);}
    });

    async function save(value) {
      if (edit.saving) return;
      edit.saving = true;
      for (const control of [input,...controls]) control.disabled = true;
      feedback.textContent = 'Enregistrement…';
      try {
        const data = validate(await team.saveArrival(date,artist,value,current));
        editRevision++;
        closeEditor(false);
        render(data);
        const buttons = Array.from(program.querySelectorAll('button[data-artist]'));
        buttons.find(btn => btn.dataset.artist === artist && btn.dataset.date === date)?.focus();
        status.textContent = value ? 'Entrée de '+artist+' enregistrée à '+displayTime(value)+'.' : 'Heure d’entrée de '+artist+' effacée.';
      } catch (error) {
        edit.saving = false;
        for (const control of [input,...controls]) control.disabled = false;
        if (error?.code === 'arrival-conflict') {
          editRevision++;
          edit.conflict = true;
          input.disabled = true;
          for (const control of controls) control.disabled = control !== cancel;
          feedback.textContent = 'L’équipe a modifié cette entrée. Annulez pour voir l’heure à jour.';
        } else {
          feedback.textContent = 'Enregistrement impossible. Réessayez.';
        }
      }
    }
  }

  function radioSchedule(shows) {
    const section = el('div',undefined,'artist-radio');
    section.append(el('strong','Tournages Skyrock','schedule-label'));
    if (!Array.isArray(shows)) {
      section.append(el('span','Horaires en attente de publication.'));
    } else if (!shows.length) {
      section.append(el('span','Aucune émission attribuée.'));
    } else {
      const list = el('ul',undefined,'artist-shows');
      for (const show of shows) {
        const mode = ['Visio','Appel audio'].includes(show.mode) ? ' · '+show.mode : '';
        list.append(el('li',show.dayLabel+' · Émission '+show.number+' · '+show.startDisplay+mode));
      }
      section.append(list);
    }
    return section;
  }

  async function changeBeat(date, slot, beatId, add) {
    if (!team || editing || planning?.isBusy?.()) return;
    beatBusy++;
    status.textContent = 'Enregistrement des prods…';
    try {
      const updated = validate(await team.changeSessionBeat(date,slot.id,beatId,add));
      editRevision++;
      render(updated);
      status.textContent = add ? 'Prod ajoutée à la session.' : 'Prod retirée de la session.';
    } catch {
      status.textContent = 'La modification n’a pas été enregistrée. Réessayez.';
    } finally {beatBusy--;}
  }

  function renderCatalog(data) {
    const sidebar = document.getElementById('studio-beats');
    if (!sidebar || !team) return;
    const beats = data.beats || [];
    const saved = catalogPlayer?.state();
    catalogPlayer = window.StudioLibraryPlayer.create(beats);
    const title = el('h2','Prods · '+beats.length);
    const hint = el('p','Glisse une prod vers une session. Tu peux aussi utiliser le menu « Ajouter une prod ».','catalog-hint');
    const search = el('input');
    search.type = 'search';
    search.placeholder = 'Rechercher une prod';
    search.setAttribute('aria-label','Rechercher une prod');
    search.value = beatSearch;
    const list = el('div',undefined,'catalog-list');
    for (const beat of beats) {
      const card = el('div',undefined,'catalog-beat');
      card.draggable = true;
      card.append(el('strong',beat.name));
      if (beat.genre) card.append(el('span',beat.genre));
      if (/^https?:\/\//i.test(beat.media) && !/(?:soundcloud\.com|snd\.sc)/i.test(beat.media)) {
        const listen = button('▶ Écouter',event => {event.stopPropagation();catalogPlayer.play(beat.id);},'catalog-play');
        listen.draggable = false;listen.setAttribute('aria-label','Écouter '+beat.name+' dans le pack');card.append(listen);
      } else if (/(?:soundcloud\.com|snd\.sc)/i.test(beat.media)) {
        const link = el('a','Ouvrir SoundCloud');link.href = beat.media;link.target = '_blank';link.rel = 'noopener noreferrer';card.append(link);
      }
      card.dataset.search = (beat.name+' '+beat.genre).toLocaleLowerCase('fr');
      card.addEventListener('dragstart',event => {
        draggedBeat = beat.id;
        event.dataTransfer.setData(beatDragType,beat.id);
        event.dataTransfer.effectAllowed = 'copy';
        card.classList.add('beat-dragging');
      });
      card.addEventListener('dragend',() => {
        draggedBeat = null;
        card.classList.remove('beat-dragging');
        document.querySelectorAll('.beat-over').forEach(node => node.classList.remove('beat-over'));
      });
      list.append(card);
    }
    const filter = () => {
      beatSearch = search.value;
      const query = beatSearch.trim().toLocaleLowerCase('fr');
      for (const card of list.children) card.hidden = !card.dataset.search.includes(query);
    };
    search.addEventListener('input',filter);
    filter();
    const scroll = sidebar.querySelector('.catalog-list')?.scrollTop || 0;
    const accordion = el('details',undefined,'catalog-accordion');accordion.open = catalogOpen;
    const header = el('summary');header.append(title,el('span','Replier ou afficher','catalog-toggle'));
    accordion.addEventListener('toggle',() => {catalogOpen = accordion.open;});
    accordion.append(header,hint,catalogPlayer.root,search,list);sidebar.replaceChildren(accordion);
    list.scrollTop = scroll;
    catalogPlayer.restore(saved);
  }

  function sessionBeats(day, slot, data) {
    const all = data.beats || [];
    const chosen = (slot.beatIds || []).map(id => all.find(beat => beat.id === id)).filter(Boolean);
    const box = el('div',undefined,'session-beats');
    box.append(el('strong','Prods de la session · '+chosen.length,'session-beats-title'));
    if (team) {
      const drop = el('div','Déposer une prod ici','beat-drop');
      drop.addEventListener('dragover',event => {
        if (!draggedBeat || !event.dataTransfer.types.includes(beatDragType)) return;
        event.preventDefault();event.dataTransfer.dropEffect = 'copy';drop.classList.add('beat-over');
      });
      drop.addEventListener('dragleave',event => {if (!drop.contains(event.relatedTarget)) drop.classList.remove('beat-over');});
      drop.addEventListener('drop',event => {
        if (!draggedBeat || !event.dataTransfer.types.includes(beatDragType)) return;
        event.preventDefault();drop.classList.remove('beat-over');
        const id = draggedBeat;draggedBeat = null;changeBeat(day.date,slot,id,true);
      });
      const add = el('div',undefined,'beat-add');
      const select = el('select');
      select.setAttribute('aria-label','Choisir une prod pour '+(slot.time ? displayTime(slot.time) : slot.label));
      const placeholder = el('option','Ajouter une prod…');placeholder.value = '';select.append(placeholder);
      for (const beat of all.filter(item => !slot.beatIds?.includes(item.id))) {
        const option = el('option',beat.name);option.value = beat.id;select.append(option);
      }
      const submit = button('Ajouter',() => {if (select.value) changeBeat(day.date,slot,select.value,true);});
      add.append(select,submit);box.append(drop,add);
    }
    if (!chosen.length) box.append(el('p','Aucune prod attribuée.','beat-empty'));
    else {
      const list = el('ul',undefined,'session-beat-list');
      for (const beat of chosen) {
        const row = el('li');row.append(el('span',beat.name));
        if (team) {
          const remove = button('×',() => changeBeat(day.date,slot,beat.id,false));
          remove.setAttribute('aria-label','Retirer '+beat.name+' de cette session');row.append(remove);
        }
        if (beat.media && /(?:soundcloud\.com|snd\.sc)/i.test(beat.media)) {
          const link = el('a','Ouvrir');link.href = beat.media;link.target = '_blank';link.rel = 'noopener noreferrer';row.append(link);
        }
        list.append(row);
      }
      box.append(list);
      const playable = chosen.filter(beat => /^https?:\/\//i.test(beat.media) && !/(?:soundcloud\.com|snd\.sc)/i.test(beat.media));
      if (playable.length) {
        const controls = el('div',undefined,'session-player');
        const title = el('p',undefined,'session-playing');
        const audio = el('audio');audio.controls = true;audio.preload = 'none';audio.dataset.slot = slot.id;
        let position = 0;
        function select(index,play) {
          position = (index+playable.length)%playable.length;
          const beat = playable[position];
          if (audio.getAttribute('src') !== beat.media) audio.src = beat.media;
          title.textContent = (position+1)+' / '+playable.length+' · '+beat.name;
          if (play) audio.play().catch(() => {title.textContent = 'Lecture impossible · '+beat.name;});
        }
        audio.restoreBeat = (url,time,playing) => {
          const index = playable.findIndex(beat => beat.media === url);
          if (index < 0) return;
          select(index,false);
          const seek = () => {try {audio.currentTime = time;} catch {}};
          if (audio.readyState) seek(); else audio.addEventListener('loadedmetadata',seek,{once:true});
          if (playing) audio.play().catch(() => {});
        };
        const previous = button('⏮',() => select(position-1,true));
        previous.setAttribute('aria-label','Prod précédente');
        const next = button('⏭',() => select(position+1,true));
        next.setAttribute('aria-label','Prod suivante');
        previous.disabled = next.disabled = playable.length < 2;
        audio.addEventListener('play',() => document.querySelectorAll('audio').forEach(other => {if (other !== audio) other.pause();}));
        audio.addEventListener('ended',() => {if (position < playable.length-1) select(position+1,true);});
        select(0,false);controls.append(title,previous,audio,next);box.append(controls);
      }
    }
    return box;
  }

  function render(data) {
    const content = JSON.stringify([data.days,data.photos,data.radioByArtist,data.assignments,data.transferMinutes,data.beats,data.matches]);
    if (editing) return;
    if (content === signature) {
      planning?.reportConflicts?.(data);
      return;
    }
    const closed = new Set(Array.from(program.querySelectorAll('details:not([open])'),slot => slot.id));
    const playing = Array.from(program.querySelectorAll('.session-player audio')).map(audio => ({
      slot:audio.dataset.slot,url:audio.getAttribute('src'),time:audio.currentTime || 0,playing:!audio.paused
    }));
    const focused = program.contains(document.activeElement) ? document.activeElement : null;
    const focusedSlot = focused?.closest('details')?.id;
    const fragment = document.createDocumentFragment();
    for (const day of data.days) {
      const section = el('section',undefined,'day');
      section.append(el('h2',day.label));
      const columns = el('div',undefined,'session-columns');
      for (const [group,slot] of day.slots.entries()) {
        const details = el('details',undefined,'session');
        details.dataset.group = String(group+1);
        details.id = slot.id;
        details.open = !closed.has(slot.id);
        const summary = el('summary');
        summary.append(el('span','Groupe '+(group+1),'group-badge'));
        if (slot.time) {
          const time = el('time',displayTime(slot.time),'call-time');
          time.dateTime = day.date+'T'+slot.time;
          time.setAttribute('aria-label','Convocation à '+displayTime(slot.time));
          summary.append(time,el('span',slot.label,'slot-label'));
        } else {
          summary.append(el('strong',slot.label));
        }
        details.append(summary);
        const list = el('ul');
        for (const artist of slot.artists) {
          const row = el('li',undefined,'artist');
          const info = el('div',undefined,'artist-info');
          const name = el('strong',artist,'name');
          if (slot.tentativeArtists?.includes(artist)) name.append(el('span','À confirmer','tentative'));
          const value = slot.arrivalTimes?.[artist];
          const current = validTime(value) ? value : '';
          const arrival = el('span',current ? 'Arrivée à '+displayTime(current) : 'Arrivée non renseignée','arrival'+(current?' present':''));
          const call = slot.callTimes?.[artist] || slot.time;
          const studioCall = el('span','Convocation studio · '+day.label+' · '+(validTime(call) ? displayTime(call) : slot.label),'artist-call');
          const identity = el('div');
          identity.append(name,studioCall,arrival);
          info.append(identity,radioSchedule(data.radioByArtist?.[artist]));
          const matches = (data.matches?.[artist] || []).filter(match => slot.artists.includes(match.name));
          if (matches.length) {
            const matchBox = el('div',undefined,'artist-matches');
            for (const match of matches) matchBox.append(el('p','Match possible : '+match.name+' · '+match.reason));
            info.append(matchBox);
          }
          const issues = slot.issues?.[artist];
          if (team && issues) {
            const conflicts = [...(issues.errors || []),...(issues.warnings || [])];
            if (conflicts.length) info.append(el('p',conflicts.join(' '),'artist-conflict'));
          }
          row.append(portrait(artist,data.photos?.[artist]),info);
          if (team) {
            const edit = button(current ? 'Modifier l’arrivée' : 'Saisir l’arrivée',() => openEditor(row,day.date,artist,current,edit));
            edit.setAttribute('aria-label',(current ? 'Modifier' : 'Saisir')+' l’entrée de '+artist+' · '+day.label);
            edit.dataset.artist = artist;
            edit.dataset.date = day.date;
            row.append(edit);
          }
          planning?.row(row,{date:day.date,artist,slot,program:data});
          list.append(row);
        }
        details.append(slot.artists.length ? list : el('p','Aucun artiste convoqué sur ce créneau.','empty'));
        details.append(sessionBeats(day,slot,data));
        planning?.slot(details,{date:day.date,slot,program:data});
        columns.append(details);
      }
      section.append(columns);
      fragment.append(section);
    }
    program.replaceChildren(fragment);
    for (const saved of playing) program.querySelector('audio[data-slot="'+saved.slot+'"]')?.restoreBeat?.(saved.url,saved.time,saved.playing);
    renderCatalog(data);
    if (planning) planning.config(document.getElementById('studio-planning-config'),data);
    if (focusedSlot) {
      const details = document.getElementById(focusedSlot);
      const edit = Array.from(details?.querySelectorAll('button[data-artist]') || []).find(btn => btn.dataset.artist === focused.dataset.artist);
      (edit || details?.querySelector('summary'))?.focus({preventScroll:true});
    }
    signature = content;
    planning?.reportConflicts?.(data);
  }

  async function readPublic() {
    const response = await fetch(feed,{credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(15000)});
    if (!response.ok) throw new Error('Lecture indisponible');
    return response.json();
  }

  async function refresh() {
    if (document.hidden || editing || beatBusy || draggedBeat || planning?.isBusy?.()) return;
    if (busy) {refreshPending = true;return;}
    busy = true;
    const revision = editRevision;
    try {
      const data = validate(await (team ? team.load() : readPublic()));
      if (editing || planning?.isBusy?.() || revision !== editRevision) return;
      render(data);
      const stamp = new Date(data.updatedAt || NaN);
      status.textContent = Number.isFinite(stamp.getTime()) ? 'Dernière mise à jour le '+stamp.toLocaleString('fr-FR',{
        dateStyle:'short',timeStyle:'short',timeZone:'Europe/Paris'
      })+' (Paris).' : 'Programme synchronisé.';
    } catch {
      if (!editing) status.textContent = signature ? 'Connexion interrompue. Le dernier programme chargé reste affiché.' :
        'Programme momentanément indisponible. Nouvelle tentative automatique.';
    } finally {
      busy = false;
      if (refreshPending) {refreshPending = false;refresh();}
    }
  }

  planning?.bind(team,{
    busy:() => !!editing,
    accept(snapshot) {
      const data = validate(snapshot);
      editRevision++;
      render(data);
    },
    reload:refresh
  });
  document.addEventListener('visibilitychange',refresh);
  window.addEventListener('online',refresh);
  window.addEventListener('pageshow',refresh);
  setInterval(refresh,30000);
  refresh();
})();
