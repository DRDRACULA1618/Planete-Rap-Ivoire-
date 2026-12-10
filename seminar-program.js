'use strict';

const SeminarProgram = (() => {
  const studio = typeof module !== 'undefined' && module.exports ? require('./studio-program.js') : StudioProgram;
  const days = [
    {date:'2026-12-20',label:'Dimanche 20 décembre',steps:[
      {time:'14 h – 14 h 30',title:'Accueil et constitution des équipes',detail:'Tous les artistes se retrouvent dans le grand studio.'},
      {time:'14 h 30 – 15 h',title:'Écoute des packs de prods',detail:'Chaque équipe choisit quatre prods dans le grand studio.'},
      {time:'15 h – 16 h 30',title:'Écriture et enregistrement',detail:'Chaque équipe rejoint son studio : priorité aux refrains, top lines et voix ; couplets si possible.'},
      {time:'16 h 30 – 17 h 30',title:'Écoute collective et retours',detail:'Dans le grand studio, écoute des sons et propositions d’amélioration.'},
      {time:'17 h 30 – 18 h 30',title:'Pause',detail:'Une heure de pause pour tous.'},
      {time:'18 h 30 – 19 h',title:'Reprise et brief',detail:'Les équipes se retrouvent dans le grand studio.'},
      {time:'19 h – 19 h 30',title:'Écoute et choix des prods',detail:'Reprendre les prods choisies ou en sélectionner de nouvelles.'},
      {time:'19 h 30 – 21 h',title:'Écriture et enregistrement',detail:'Chaque équipe retrouve son studio.'},
      {time:'21 h – 22 h',title:'Écoute collective',detail:'Retour dans le grand studio pour écouter et commenter les sons.'}
    ]},
    {date:'2026-12-21',label:'Lundi 21 décembre',steps:[
      {time:'14 h – 14 h 30',title:'Brief avec les artistes présents',detail:'Dans le grand studio, en tenant compte des passages radio et des trajets.'},
      {time:'14 h 30 – 15 h',title:'Écoute et choix des prods',detail:'Nouvelles prods et reprise des morceaux du dimanche.'},
      {time:'15 h – 16 h 30',title:'Écriture et enregistrement',detail:'Chaque équipe retrouve son studio avec son ingénieur du son et son beatmaker.'},
      {time:'16 h 30 – 17 h 30',title:'Écoute collective et débrief',detail:'Dans le grand studio, avec les artistes présents.'},
      {time:'17 h 30 – 18 h 30',title:'Pause',detail:'Une heure de pause pour tous.'},
      {time:'18 h 30 – 19 h',title:'Reprise et brief',detail:'Point avec les artistes présents dans le grand studio.'},
      {time:'19 h – 19 h 30',title:'Écoute et choix des prods',detail:'Reprendre les idées en cours ou choisir de nouvelles prods.'},
      {time:'19 h 30 – 21 h',title:'Écriture et enregistrement',detail:'Poursuivre le travail et les sons du dimanche.'},
      {time:'21 h – 22 h',title:'Écoute collective',detail:'Retour au grand studio pour écouter et faire le point.'}
    ]},
    {date:'2026-12-22',label:'Mardi 22 décembre',steps:[
      {time:'14 h – 14 h 30',title:'Accueil et point sur les rendez-vous',detail:'Vérifier les disponibilités, les passages radio et les trajets.'},
      {time:'14 h 30 – 15 h',title:'Organisation des créneaux',detail:'Sessions libres en binômes ou trios : studios et horaires à définir avec la production.'},
      {time:'15 h – 16 h 30',title:'Sessions libres en studio',detail:'Créer des collaborations et avancer sur les morceaux commencés dimanche et lundi.'},
      {time:'16 h 30 – 17 h 30',title:'Écoute collective et débrief',detail:'Dans le grand studio, relever les corrections à terminer.'},
      {time:'17 h 30 – 18 h 30',title:'Pause',detail:'Une heure de pause pour tous.'},
      {time:'18 h 30 – 19 h',title:'Reprise et brief',detail:'Point avec les artistes présents dans le grand studio.'},
      {time:'19 h – 19 h 30',title:'Point sur les prods et les créneaux',detail:'Fixer les collaborations et les dernières priorités de finalisation.'},
      {time:'19 h 30 – 21 h',title:'Sessions libres et finalisation',detail:'Terminer les morceaux commencés et poursuivre les collaborations sur rendez-vous.'},
      {time:'21 h – 22 h',title:'Écoute finale',detail:'Dans le grand studio, écouter les versions obtenues et noter les dernières corrections.'}
    ]}
  ];
  const groups = [
    {id:'visionnaires',name:'La nouvelle génération',room:'Grand studio',kind:'Studio principal'},
    {id:'alchimistes',name:'Babi',room:'Studio voix 1',kind:'Cabine voix'},
    {id:'architectes',name:'Les Girls',room:'Studio voix 2',kind:'Cabine voix'},
    {id:'eclaireurs',name:'225',room:'Studio prod 1',kind:'Micro voix apporté'},
    {id:'constellations',name:'Last Last',room:'Studio prod 2',kind:'Micro voix apporté'}
  ];
  const staffDefaults = [
    {id:'staff-1',name:'Shado Chris',pending:false},
    {id:'staff-2',name:'Daphé',pending:true},
    {id:'staff-3',name:'',pending:false},
    {id:'staff-4',name:'',pending:false},
    {id:'staff-5',name:'',pending:false}
  ];
  // Affectations confirmées pour l'émission 1. Elles restent modifiables dans
  // le séminaire et ne changent pas le casting enregistré dans la régie.
  const defaultArtists = [
    {name:'D2R',groupId:'visionnaires',show:1},
    {name:'Elyaquim',groupId:'visionnaires',show:1}
  ];
  const toMinutes = value => Number(value.slice(0,2))*60 + Number(value.slice(3));
  const clock = value => String(Math.floor(Math.max(0,value)/60)).padStart(2,'0')+' h '+String(Math.max(0,value)%60).padStart(2,'0');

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
      if (['Visio','Appel audio'].includes(entry.mode)) return false;
      return entry.artistId ? entry.artistId === artist.id :
        typeof entry.name === 'string' && studio.artistKey(entry.name) === studio.artistKey(artist.name);
    });
  }

  function castArtists(board,groupId) {
    const index = groups.findIndex(group => group.id === groupId);
    const show = board.shows?.[index];
    if (index < 0 || !show) return [];
    const artists = (board.items || []).filter(item => item?.type === 'artist' && typeof item.id === 'string' && typeof item.name === 'string');
    const valid = new Set(artists.map(artist => artist.id));
    const ids = [...(Array.isArray(show.artist) ? show.artist : []),show.primaryArtist].filter(id => valid.has(id));
    for (const entry of show.free || []) {
      if (['Visio','Appel audio'].includes(entry.mode)) continue;
      const artist = artists.find(item => entry.artistId ? item.id === entry.artistId :
        typeof entry.name === 'string' && studio.artistKey(entry.name) === studio.artistKey(item.name));
      if (artist) ids.push(artist.id);
    }
    for (const artist of artists) if (defaultArtist(artist)?.show === index+1) ids.push(artist.id);
    return [...new Set(ids)];
  }

  function projectSeminar(board, studioData = studio.projectStudio(board)) {
    const artists = board.items.filter(item => item?.type === 'artist' && typeof item.id === 'string' && typeof item.name === 'string')
      .map(item => ({id:item.id,name:item.name,media:typeof item.media === 'string' ? item.media : ''}))
      .sort((a,b) => a.name.localeCompare(b.name,'fr'));
    const beats = studioData.beats || [];
    const validArtists = new Set(artists.map(artist => artist.id));
    const validBeats = new Set(beats.map(beat => beat.id));
    const saved = board.seminar?.teams || {};
    const teams = groups.map(group => {
      const entry = saved[group.id] || {};
      const adjustment = board.seminar?.castAdjustments?.[group.id] || {};
      const removed = new Set(Array.isArray(adjustment.removed) ? adjustment.removed : []);
      const added = Array.isArray(adjustment.added) ? adjustment.added : [];
      const memberIds = [...new Set([...castArtists(board,group.id).filter(id => !removed.has(id)),...added])]
        .filter(id => validArtists.has(id));
      const byDate = Object.fromEntries(days.map(day => [day.date,
        [...new Set((Array.isArray(entry.beats?.[day.date]) ? entry.beats[day.date] : []).filter(id => validBeats.has(id)))]
      ]));
      return {...group,artistIds:memberIds,engineer:typeof entry.engineer === 'string' ? entry.engineer : '',
        beatmaker:typeof entry.beatmaker === 'string' ? entry.beatmaker : '',beats:byDate};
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
        if (!show || (!onSite(show,artist) && defaultArtist(artist)?.show !== index+1)) continue;
        const filming = studio.filming[index];
        const end = filming.end || filming.estimatedEnd;
        radio[artist.id].push({date:day.date,show:index+1,
          unavailableFrom:clock(toMinutes(filming.call || filming.start)-transfer),
          availableAfter:clock(toMinutes(end)+transfer),estimated:!filming.end,
          callUnconfirmed:!filming.call});
      }
    }
    const broadcasts = studio.shootDays.map(day => ({date:day.date,shows:day.shows.map(index => ({
      number:index+1,start:studio.filming[index].start,end:studio.filming[index].end,
      call:studio.filming[index].call
    }))}));
    return {days,teams,artists,beats,staff,radio,broadcasts,matches:studioData.matches || {},transferMinutes:transfer};
  }
  return {days,groups,staffDefaults,projectSeminar,incompatibleArtists,randomLineup,applyLineup,
    defaultArtist,activeDefaultAssignment,castArtists};
})();

if (typeof module !== 'undefined' && module.exports) module.exports = SeminarProgram;
