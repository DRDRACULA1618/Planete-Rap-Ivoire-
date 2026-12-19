'use strict';

const SeminarProgram = (() => {
  const studio = typeof module !== 'undefined' && module.exports ? require('./studio-program.js') : StudioProgram;
  const days = [
    {date:'2026-12-20',label:'Dimanche 20 décembre',steps:[{time:'20 h – 3 h (lendemain)',title:'Session studio',detail:'Production, écriture et enregistrement ; horaires des pauses à préciser.'}]},
    {date:'2026-12-21',label:'Lundi 21 décembre',steps:[{time:'20 h – 3 h (lendemain)',title:'Session studio',detail:'Les artistes rejoignent leur groupe après leurs émissions et le trajet.'}]},
    {date:'2026-12-22',label:'Mardi 22 décembre',steps:[{time:'20 h – 3 h (lendemain)',title:'Sessions sur rendez-vous',detail:'Séances de 1 h 30 ; jusqu’à deux invités.'}]}
  ];
  const groups = [
    {id:'visionnaires',name:'La nouvelle génération',room:'Studio voix 1',kind:'Cabine voix'},
    {id:'alchimistes',name:'Babi',room:'Grand studio',kind:'Studio principal'},
    {id:'architectes',name:'Les Girls',room:'Studio voix 2',kind:'Cabine voix'},
    {id:'eclaireurs',name:'225',room:'Studio prod 1',kind:'Micro voix apporté'},
    {id:'constellations',name:'Last Last',room:'Studio prod 2',kind:'Micro voix apporté'}
  ];
  const staffDefaults = [
    {id:'staff-1',name:'Shado Chris',pending:false},
    {id:'staff-3',name:'Dr Dracula',pending:false},
    {id:'staff-2',name:'Daphé',pending:true},
    {id:'staff-4',name:'',pending:false},
    {id:'staff-5',name:'',pending:false}
  ];
  // Plus d'affectation forcée : D2R et Elyaquim passent en émission 3 (programme DIBY du 16/12).
  // Leur groupe studio se règle dans la régie (seminar.artistGroupOverrides).
  const defaultArtists = [];
  // Effectifs transmis pour les studios ; les artistes déjà affectés restent dans le premier groupe.
  const requestedCasts = [null,
    ['Ameka Zrai','L’Oiseau Rare','OG Mahilet','TRK','Sindika','Hoodbaby'],
    ['Dre A','Ameka Zrai','Arii','Bad Jess','Zeinab','Rbib'],
    ['TRK','L’Oiseau Rare','OG Mahilet','Toumalewe','Sindika','Ameka Zrai'],
    ['Sindika','Ameka Zrai','TRK','PurppX','Didi B','Shado Chris','MD']
  ];
  // Les heures après minuit appartiennent au lendemain de la journée du séminaire.
  const toMinutes = value => {const h=Number(value.slice(0,2));return (h < 12 ? h+24 : h)*60 + Number(value.slice(3));};
  const endMinutes = value => toMinutes(value);
  const clock = value => String(Math.floor(Math.max(0,value)/60)).padStart(2,'0')+' h '+String(Math.max(0,value)%60).padStart(2,'0');
  const tuesday = '2026-12-22';

  function defaultArtist(artist) {
    if (!artist || typeof artist.name !== 'string') return null;
    return defaultArtists.find(item => studio.artistKey(item.name) === studio.artistKey(artist.name)) || null;
  }

  function activeDefaultAssignment(board, artistId) {
    const artist = (board.items || []).find(item => item?.type === 'artist' && item.id === artistId);
    const rule = defaultArtist(artist);
    const excluded = Array.isArray(board.seminar?.excludedDefaultArtists) ? board.seminar.excludedDefaultArtists : [];
    if (!rule || excluded.includes(artistId)) return null;
    const assigned = Object.values(board.seminar?.teams || {}).some(team =>
      Array.isArray(team?.artists) && team.artists.includes(artistId));
    return assigned ? null : rule;
  }

  function incompatibleArtists(a,b) {
    if (!a || !b || typeof a.name !== 'string' || typeof b.name !== 'string') return false;
    const keys = [studio.artistKey(a.name),studio.artistKey(b.name)];
    return keys.includes('thb') && keys.includes('trk');
  }

  function randomLineup(board, random = Math.random, includeDefaults = true) {
    const artists = board.items.filter(item => item?.type === 'artist' && typeof item.id === 'string' && typeof item.name === 'string');
    const planned = studio.studioRoster(board).map(roster => artists.find(item =>
      roster.ids.has(item.id) || roster.keys.includes(studio.artistKey(item.name)))).filter(Boolean);
    const assigned = groups.flatMap(group => board.seminar?.teams?.[group.id]?.artists || [])
      .map(id => artists.find(item => item.id === id)).filter(Boolean);
    const defaults = includeDefaults ? artists.filter(item => activeDefaultAssignment(board,item.id)) : [];
    const selected = [...new Map([...planned,...assigned,...defaults].map(item => [item.id,item])).values()];
    const thb = selected.find(item => studio.artistKey(item.name) === 'thb');
    const trk = selected.find(item => studio.artistKey(item.name) === 'trk');
    if (!thb || !trk) throw new Error('THB ou TRK introuvable : répartition non effectuée.');
    for (let i = selected.length-1; i > 0; i--) {
      const j = Math.min(i,Math.max(0,Math.floor(random()*(i+1))));
      [selected[i],selected[j]] = [selected[j],selected[i]];
    }
    const a = selected.findIndex(item => item.id === thb.id);
    const b = selected.findIndex(item => item.id === trk.id);
    if (a%groups.length === b%groups.length) {
      const other = selected.findIndex((item,index) => index%groups.length !== a%groups.length && item.id !== thb.id);
      if (other < 0) throw new Error('Impossible de séparer THB et TRK.');
      [selected[b],selected[other]] = [selected[other],selected[b]];
    }
    const lineup = Object.fromEntries(groups.map(group => [group.id,[]]));
    selected.forEach((item,index) => lineup[groups[index%groups.length].id].push(item.id));
    return lineup;
  }

  function applyLineup(board,lineup,requestId) {
    const seminar = board.seminar ??= {};
    const teams = seminar.teams ??= {};
    const previous = Object.fromEntries(groups.map(group => [group.id,
      Array.isArray(teams[group.id]?.artists) ? [...teams[group.id].artists] : []]));
    if (Object.values(previous).some(ids => ids.length)) {
      seminar.previousLineup = {capturedAt:new Date().toISOString(),groups:previous};
    }
    for (const group of groups) (teams[group.id] ??= {}).artists = [...lineup[group.id]];
    seminar.lastRandomization = {at:new Date().toISOString(),...(requestId ? {requestId} : {})};
    return board;
  }

  function onSite(show, artist) {
    const ids = [...(show.artist || []),show.primaryArtist].filter(Boolean);
    if (ids.includes(artist.id)) return true;
    return (show.free || []).some(entry => {
      if (!entry) return false;
      if (['Visio','Appel audio'].includes(entry.mode)) return false;
      return entry.artistId ? entry.artistId === artist.id :
        typeof entry.name === 'string' && studio.artistKey(entry.name) === studio.artistKey(artist.name);
    });
  }

  function castArtists(board,groupId) {
    const index = groups.findIndex(group => group.id === groupId);
    // Programme DIBY du 16/12 (19h) : émissions 1 et 2 inversées (drapeau de la régie).
    // Les groupes studio gardent leur équipe : « La nouvelle génération » suit OG Mahilet (émission 2), « Babi » suit Ameka Zrai (émission 1).
    // 19/12 (ordre Diby) : Sindika, Hoodbaby (La nouvelle génération), Les Girls, TRK, Ameka Zrai. Chaque groupe suit l'émission de son artiste principal.
    const GROUP_LEAD = ['roster-hoodbaby','roster-amekazrai','roster-drea','roster-trk','roster-sindika'];
    const byLead = (board.shows || []).findIndex(show => show?.primaryArtist === GROUP_LEAD[index]);
    const showIndex = byLead >= 0 ? byLead : ((board.emissions12Inversees || board.seminar?.emissions12Inversees) && index < 2 ? 1 - index : index);
    const show = board.shows?.[showIndex];
    if (index < 0 || !show) return [];
    const artists = (board.items || []).filter(item => item?.type === 'artist' && typeof item.id === 'string' && typeof item.name === 'string');
    const valid = new Set(artists.map(artist => artist.id));
    const ids = [...(Array.isArray(show.artist) ? show.artist : []),show.primaryArtist].filter(id => valid.has(id));
    for (const artist of artists) if (defaultArtist(artist)?.show === showIndex+1) ids.push(artist.id);
    const allowed = requestedCasts[index] && new Set(requestedCasts[index].map(studio.artistKey));
    return [...new Set(ids)].filter(id => !allowed || allowed.has(studio.artistKey(artists.find(artist => artist.id === id).name)));
  }

  function projectSeminar(board, studioData = studio.projectStudio(board)) {
    const artists = board.items.filter(item => item?.type === 'artist' && typeof item.id === 'string' && typeof item.name === 'string')
      .map(item => ({id:item.id,name:item.name,media:typeof item.media === 'string' ? item.media : ''}))
      .sort((a,b) => a.name.localeCompare(b.name,'fr'));
    const beats = studioData.beats || [];
    const validArtists = new Set(artists.map(artist => artist.id));
    const sindikaId = artists.find(artist => studio.artistKey(artist.name) === 'sindika')?.id;
    const validBeats = new Set(beats.map(beat => beat.id));
    const saved = board.seminar?.teams || {};
    const castOwner = new Map();
    for (const group of groups) for (const id of castArtists(board,group.id)) if (!castOwner.has(id)) castOwner.set(id,group.id);
    const overrides = board.seminar?.artistGroupOverrides || {};
    for (const [id,target] of Object.entries(overrides)) {
      if (target === null) castOwner.delete(id);
      else if (groups.some(group => group.id === target)) castOwner.set(id,target);
    }
    const manualOwner = new Map();
    for (const group of groups) for (const id of board.seminar?.castAdjustments?.[group.id]?.added || []) {
      if (!castOwner.has(id) && !manualOwner.has(id)) manualOwner.set(id,group.id);
    }
    const emptySchedule = date => !board.seminar?.beatAllocationInitialized?.[date] &&
      !groups.some(group => (saved[group.id]?.beats?.[date] || []).length);
    const teams = groups.map((group,groupIndex) => {
      const entry = saved[group.id] || {};
      const adjustment = board.seminar?.castAdjustments?.[group.id] || {};
      const removed = new Set(Array.isArray(adjustment.removed) ? adjustment.removed : []);
      const added = Array.isArray(adjustment.added) ? adjustment.added : [];
      const eligibleAdded = added.filter(id => !Object.hasOwn(overrides,id) && (castOwner.get(id) || manualOwner.get(id)) === group.id);
      const moved = Object.entries(overrides).filter(([,target]) => target === group.id).map(([id]) => id);
      const memberIds = [...new Set([...castArtists(board,group.id).filter(id => castOwner.get(id) === group.id && !removed.has(id)),...eligibleAdded,...moved])]
        .filter(id => validArtists.has(id));
      const byDate = Object.fromEntries(days.map(day => [day.date,
        [...new Set((Array.isArray(entry.beats?.[day.date]) && !emptySchedule(day.date) ? entry.beats[day.date] :
          beats.filter((beat,index) => index % groups.length === groupIndex).map(beat => beat.id)).filter(id => validBeats.has(id)))]
      ]));
      // Shado Chris assure aussi le rôle de beatmaker dans le studio de Sindika.
      const plannedBeatmaker = group.id === 'constellations' || memberIds.includes(sindikaId)
        ? 'Shado Chris'
        : '';
      return {...group,artistIds:memberIds,engineer:typeof entry.engineer === 'string' ? entry.engineer : '',
        beatmaker:entry.beatmaker || plannedBeatmaker,beats:byDate};
    });
    const staff = staffDefaults.map(item => {
      const saved = board.seminar?.staff?.[item.id];
      return {id:item.id,name:typeof saved?.name === 'string' ? saved.name : item.name,
        pending:typeof saved?.pending === 'boolean' ? saved.pending : item.pending};
    });
    const transfer = studio.validTransferMinutes(board.studioSchedule?.transferMinutes) ? board.studioSchedule.transferMinutes : 45;
    const radio = {};
    for (const artist of artists) {
      radio[artist.id] = [];
      for (const day of studio.shootDays) for (const index of day.shows) {
        const show = board.shows[index];
        if (!show) continue;
        const onsite = onSite(show,artist) || defaultArtist(artist)?.show === index+1;
        const remote = (show.free || []).find(entry => entry && ['Visio','Appel audio'].includes(entry.mode) &&
          (entry.artistId ? entry.artistId === artist.id : typeof entry.name === 'string' &&
            studio.artistKey(entry.name) === studio.artistKey(artist.name)));
        if (!onsite && !remote) continue;
        const filming = studio.filming[index];
        const end = filming.end || filming.estimatedEnd;
        const travel = onsite ? transfer : 0;
        radio[artist.id].push({date:day.date,show:index+1,
          unavailableFrom:clock(toMinutes(filming.call || filming.start)-travel),
          availableAfter:clock(toMinutes(end)+travel),estimated:!filming.end,
          callUnconfirmed:!filming.call,mode:onsite ? 'En studio' : remote.mode});
      }
    }
    const possibleRadio = Object.fromEntries(artists.map(artist => [artist.id,[]]));
    for (const artist of artists) {
      const key = studio.artistKey(artist.name);
      const aliases = new Set([key]);
      for (const [canonical,variants] of Object.entries(studio.artistAliases)) {
        const names = [canonical,...variants];
        if (names.includes(key)) for (const name of names) aliases.add(name);
      }
      for (const day of studio.shootDays) for (const index of day.shows) {
        const show = board.shows[index];
        if (!show || radio[artist.id].some(item => item.date === day.date && item.show === index+1)) continue;
        const hasCredit = (show.track || []).some(track => {
          if (!track || (track.kind !== 'pbo' && track.mode !== 'En studio') || typeof track.name !== 'string' || !track.name.includes(' · ')) return false;
          const credits = track.name.split(' · ').slice(1).join(' · ')
            .split(/\s+(?:x|feat\.?|ft\.?|avec)\s+|\s*[&,]\s*/i).map(name => studio.artistKey(name.trim()));
          return credits.some(name => aliases.has(name));
        });
        if (hasCredit) possibleRadio[artist.id].push({date:day.date,show:index+1});
      }
    }
    const broadcasts = studio.shootDays.map(day => ({date:day.date,shows:day.shows.map(index => ({
      number:index+1,start:studio.filming[index].start,end:studio.filming[index].end,
      call:studio.filming[index].call
    }))}));
    const rosterIds = new Set();
    for (const roster of studio.studioRoster(board)) for (const artist of artists) {
      if (roster.ids.has(artist.id) || roster.keys.includes(studio.artistKey(artist.name))) rosterIds.add(artist.id);
    }
    for (const group of teams) for (const id of group.artistIds) rosterIds.add(id);
    const tentativeNames = new Set((studioData.days || []).flatMap(day => day.slots || [])
      .flatMap(slot => slot.tentativeArtists || []).map(studio.artistKey));
    const tentativeArtists = artists.filter(artist => tentativeNames.has(studio.artistKey(artist.name))).map(artist => artist.id);
    const appointments = (Array.isArray(board.seminar?.appointments) ? board.seminar.appointments : [])
      .filter(item => item && typeof item.id === 'string' && item.date === tuesday &&
        groups.some(group => group.id === item.roomId) && studio.validArrivalTime(item.start) && studio.validArrivalTime(item.end))
      .map(item => ({id:item.id,date:item.date,roomId:item.roomId,start:item.start,end:item.end,
        artistIds:[...new Set((Array.isArray(item.artistIds) ? item.artistIds : []).filter(id => validArtists.has(id)))],
        beatIds:[...new Set((Array.isArray(item.beatIds) ? item.beatIds : []).filter(id => validBeats.has(id)))]}))
      .sort((a,b) => toMinutes(a.start)-toMinutes(b.start) || a.roomId.localeCompare(b.roomId));
    const featuredArtistIds = [...new Set((board.shows || []).flatMap(show => [...(Array.isArray(show?.artist) ? show.artist : []),show?.primaryArtist]).filter(id => validArtists.has(id)))];
    const model = {days,teams,artists,beats,staff,radio,possibleRadio,broadcasts,appointments,featuredArtistIds,
      studioCandidateIds:[...rosterIds],tentativeArtists,matches:studioData.matches || {},transferMinutes:transfer};
    for (const appointment of appointments) appointment.issues = assessAppointmentModel(model,appointment,appointment.id);
    return model;
  }

  function assessAppointmentModel(model, appointment, excludeId) {
    const errors = [], warnings = [];
    const ids = Array.isArray(appointment?.artistIds) ? appointment.artistIds : [];
    if (appointment?.date !== tuesday || !groups.some(group => group.id === appointment.roomId)) errors.push('Studio ou jour invalide.');
    if (!studio.validArrivalTime(appointment?.start) || !studio.validArrivalTime(appointment?.end)) {
      errors.push('Renseigne une heure de début et une heure de fin valides.');
      return {errors,warnings};
    }
    const start = toMinutes(appointment.start), end = endMinutes(appointment.end);
    if (start < 20*60 || end > 27*60 || end <= start) errors.push('Choisis un créneau entre 20 h et 3 h le lendemain.');
    if (end-start !== 90) errors.push('Les séances du mardi durent 1 h 30.');
    if (ids.length < 1 || ids.length > 3 || new Set(ids).size !== ids.length) errors.push('Choisis un artiste et jusqu’à deux invités différents.');
    const artists = ids.map(id => model.artists.find(artist => artist.id === id));
    if (artists.some(artist => !artist)) errors.push('Un artiste sélectionné est introuvable.');
    if (artists.some(a => artists.some(b => a !== b && incompatibleArtists(a,b)))) errors.push('THB et TRK doivent rester dans deux studios différents.');
    const parseClock = label => Number(label.slice(0,2))*60 + Number(label.slice(-2));
    for (const artist of artists.filter(Boolean)) {
      for (const appearance of model.radio[artist.id] || []) {
        if (appearance.date === tuesday && start < parseClock(appearance.availableAfter) && end > parseClock(appearance.unavailableFrom)) {
          errors.push(artist.name+' est pris par l’émission '+appearance.show+' et son trajet sur ce créneau.');
        }
      }
      if ((model.possibleRadio[artist.id] || []).some(item => item.date === tuesday)) warnings.push(artist.name+' : présence radio à confirmer.');
      if (model.tentativeArtists.includes(artist.id)) warnings.push(artist.name+' : participation au séminaire à confirmer.');
    }
    for (const existing of model.appointments) {
      if (existing.id === excludeId || start >= endMinutes(existing.end) || end <= toMinutes(existing.start)) continue;
      if (existing.roomId === appointment.roomId) errors.push('Ce studio est déjà réservé sur ce créneau.');
      if (existing.artistIds.some(id => ids.includes(id))) errors.push('Un artiste est déjà inscrit à un autre rendez-vous sur ce créneau.');
    }
    return {errors:[...new Set(errors)],warnings:[...new Set(warnings)]};
  }
  function assessAppointment(board, appointment, excludeId) {
    return assessAppointmentModel(projectSeminar(board),appointment,excludeId);
  }
  return {days,groups,staffDefaults,projectSeminar,incompatibleArtists,randomLineup,applyLineup,
    defaultArtist,activeDefaultAssignment,castArtists,assessAppointment};
})();

if (typeof module !== 'undefined' && module.exports) module.exports = SeminarProgram;

