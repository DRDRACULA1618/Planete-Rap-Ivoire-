'use strict';

const SeminarProgram = (() => {
  const studio = typeof module !== 'undefined' && module.exports ? require('./studio-program.js') : StudioProgram;
  const days = [
    {date:'2026-12-20',label:'Dimanche 20 décembre',steps:[
      {time:'14 h – 14 h 30',title:'Accueil et constitution des équipes',detail:'Tous les artistes se retrouvent dans le grand studio.'},
      {time:'14 h 30 – 15 h',title:'Écoute des packs de prods',detail:'Chaque équipe choisit quatre prods dans le grand studio.'},
      {time:'15 h – 16 h 30',title:'Écriture et enregistrement',detail:'Chaque équipe rejoint son studio : priorité aux refrains, top lines et voix ; couplets si possible.'},
      {time:'Dernière heure · horaire à confirmer',title:'Écoute collective et retours',detail:'Dans le grand studio, écoute des sons du jour et propositions d’amélioration.'}
    ]},
    {date:'2026-12-21',label:'Lundi 21 décembre',steps:[
      {time:'À partir de 14 h',title:'Brief avec les artistes présents',detail:'Dans le grand studio, en tenant compte des passages radio et des trajets.'},
      {time:'Ensuite',title:'Nouvelles prods et écriture',detail:'Chaque équipe retrouve son studio, son ingénieur du son et son beatmaker.'},
      {time:'Suite de journée',title:'Reprise des sons du dimanche',detail:'Compléter les refrains, enregistrer les voix et avancer vers une version terminée.'},
      {time:'Dernière heure · horaire à confirmer',title:'Écoute collective et débrief',detail:'Retour au grand studio avec les artistes présents.'}
    ]},
    {date:'2026-12-22',label:'Mardi 22 décembre',steps:[
      {time:'À partir de 14 h',title:'Brief avec les artistes présents',detail:'Dans le grand studio, en tenant compte des passages radio et des trajets.'},
      {time:'Ensuite',title:'Dernière journée en studio',detail:'Chaque équipe retrouve son studio, son ingénieur du son et son beatmaker.'},
      {time:'Priorité du jour',title:'Terminer les sons',detail:'Finaliser en priorité les morceaux commencés dimanche et lundi.'},
      {time:'Dernière heure · horaire à confirmer',title:'Écoute finale et débrief',detail:'Écouter les versions obtenues dans le grand studio et relever les dernières corrections.'}
    ]}
  ];
  const groups = [
    {id:'visionnaires',name:'Babi Volt',room:'Grand studio',kind:'Studio principal'},
    {id:'alchimistes',name:'Laté Club',room:'Studio voix 1',kind:'Cabine voix'},
    {id:'architectes',name:'Gbonhi Lab',room:'Studio voix 2',kind:'Cabine voix'},
    {id:'eclaireurs',name:'Cocody Wave',room:'Studio prod 1',kind:'Micro voix apporté'},
    {id:'constellations',name:'Lagune Noire',room:'Studio prod 2',kind:'Micro voix apporté'}
  ];
  const toMinutes = value => Number(value.slice(0,2))*60 + Number(value.slice(3));
  const clock = value => String(Math.floor(Math.max(0,value)/60)).padStart(2,'0')+' h '+String(Math.max(0,value)%60).padStart(2,'0');

  function onSite(show, artist) {
    const ids = [...(show.artist || []),show.primaryArtist].filter(Boolean);
    if (ids.includes(artist.id)) return true;
    return (show.free || []).some(entry => {
      if (['Visio','Appel audio'].includes(entry.mode)) return false;
      return entry.artistId ? entry.artistId === artist.id :
        typeof entry.name === 'string' && studio.artistKey(entry.name) === studio.artistKey(artist.name);
    });
  }

  function projectSeminar(board, studioData = studio.projectStudio(board)) {
    const artists = board.items.filter(item => item?.type === 'artist' && typeof item.id === 'string' && typeof item.name === 'string')
      .map(item => ({id:item.id,name:item.name,media:typeof item.media === 'string' ? item.media : ''}))
      .sort((a,b) => a.name.localeCompare(b.name,'fr'));
    const beats = studioData.beats || [];
    const validArtists = new Set(artists.map(artist => artist.id));
    const validBeats = new Set(beats.map(beat => beat.id));
    const saved = board.seminar?.teams || {};
    const used = new Set();
    const teams = groups.map(group => {
      const entry = saved[group.id] || {};
      const memberIds = (Array.isArray(entry.artists) ? entry.artists : []).filter(id => {
        if (!validArtists.has(id) || used.has(id)) return false;
        used.add(id);return true;
      });
      const byDate = Object.fromEntries(days.map(day => [day.date,
        [...new Set((Array.isArray(entry.beats?.[day.date]) ? entry.beats[day.date] : []).filter(id => validBeats.has(id)))]
      ]));
      return {...group,artistIds:memberIds,engineer:typeof entry.engineer === 'string' ? entry.engineer : '',
        beatmaker:typeof entry.beatmaker === 'string' ? entry.beatmaker : '',beats:byDate};
    });
    const transfer = studio.validTransferMinutes(board.studioSchedule?.transferMinutes) ? board.studioSchedule.transferMinutes : 45;
    const radio = {};
    for (const artist of artists) {
      radio[artist.id] = [];
      for (const day of studio.shootDays) for (const index of day.shows) {
        const show = board.shows[index];
        if (!show || !onSite(show,artist)) continue;
        const filming = studio.filming[index];
        const end = filming.end || filming.estimatedEnd;
        radio[artist.id].push({date:day.date,show:index+1,
          unavailableFrom:clock(toMinutes(filming.call)-transfer),
          availableAfter:clock(toMinutes(end)+transfer),estimated:!filming.end});
      }
    }
    return {days,teams,artists,beats,radio,matches:studioData.matches || {},transferMinutes:transfer};
  }
  return {days,groups,projectSeminar};
})();

if (typeof module !== 'undefined' && module.exports) module.exports = SeminarProgram;
