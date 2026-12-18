'use strict';

const StudioProgram = (() => {
  const shootDays = [
    {key: 'lundi', date: '2026-12-21', label: 'Lundi 21 décembre', shows: [0, 2, 1]},
    {key: 'mardi', date: '2026-12-22', label: 'Mardi 22 décembre', shows: [3, 4]}
  ];
  const themes = ['Ameka Zrai', 'TRK', 'Dre A / Les Girls', 'La nouvelle génération', 'Sindika'];
  const artistNames = [
    'TRK', 'Ameka Zrai', 'Sindika', 'OG Mahilet', 'Goh Dedi', 'KRM', 'L’Oiseau Rare',
    'THB', 'Hoodbaby', 'Big Chekete', 'LA M1M1', 'Bad Jess', 'Rbib', 'Dre A',
    'Toumalewe', 'Lamine Lossa', 'Arii', 'Le Juiice', 'Fababy'
  ];
  const artistAliases = {badjess: ['postbadjess', 'djess'], lam1m1: ['zeinab']};
  const artistKey = name => name.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

  function primaryArtist(show) {
    return show.primaryArtist === undefined ? show.artist[0] ?? null : show.primaryArtist;
  }

  const calls = [
    [
      ['lundi-premiers', '20:00', 'Priorité aux artistes qui tournent mardi'],
      ['lundi-apres-1', '20:00', 'Après l’émission 1'],
      ['lundi-apres-2', '20:00', 'Après l’émission 2'],
      ['lundi-apres-3', '20:00', 'Après l’émission 3']
    ],
    [
      ['mardi-premiers', '20:00', 'Premier groupe sans tournage mardi'],
      ['mardi-seconds', '20:00', 'Deuxième groupe sans tournage mardi'],
      ['mardi-apres-4', '20:00', 'Après l’émission 4'],
      ['mardi-apres-5', '20:00', 'Après l’émission 5']
    ]
  ];

  function validArrivalTime(value) {
    return typeof value === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
  }

  function studioPhotos(board, defaults = {}) {
    const result = {};
    const portraits = board.items.filter(item => item?.type === 'artist' &&
      typeof item.name === 'string' && typeof item.media === 'string' &&
      /^data:image\/(?:jpeg|png|webp);base64,/i.test(item.media));
    for (const name of artistNames) {
      const key = artistKey(name);
      const keys = [key, ...(artistAliases[key] || [])];
      const item = portraits.find(artist => keys.includes(artistKey(artist.name)) ||
        keys.some(alias => artist.id === 'roster-' + alias));
      const image = item?.media || defaults[name];
      if (image) result[name] = image;
    }
    return result;
  }

  // Créneaux communiqués par la production, en heure de Paris. Les convocations
  // des émissions 2 et 3 restent à confirmer ; leur début sert de référence.
  const filming = [
    {call:'13:30', start:'14:00', startDisplay:'14 h 00', end:'15:00'},
    // 18/12 : TRK (émission 2) tourne en 3e créneau du lundi, Dre A (émission 3) en 2e.
    {call:null, start:'16:00', startDisplay:'16 h 00', end:'17:00'},
    {call:null, start:'15:00', startDisplay:'15 h 00', end:'16:00'},
    {call:'13:30', start:'14:00', startDisplay:'14 h 00', end:'15:00'},
    {call:'15:00', start:'15:00', startDisplay:'15 h 00', end:'16:00'}
  ];
  const defaultTransferMinutes = 45;
  const validTransferMinutes = value => Number.isInteger(value) && value >= 0 && value <= 240;
  const minutes = time => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
  const clockLabel = time => time.replace(':', ' h ');
  const clockAt = minute => Math.floor(minute / 60) + ' h ' + String(minute % 60).padStart(2, '0');

  function studioRoster(board) {
    if (!Array.isArray(board?.items) || !Array.isArray(board.shows)) {
      throw new Error('Affectations studio indisponibles.');
    }
    const artistItems = board.items.filter(item => item?.type === 'artist' && typeof item.name === 'string');
    return artistNames.map(name => {
      const key = artistKey(name);
      const keys = [key, ...(artistAliases[key] || [])];
      const ids = new Set(keys.map(value => 'roster-' + value));
      for (const item of artistItems) {
        if (keys.includes(artistKey(item.name)) || ids.has(item.id)) ids.add(item.id);
      }
      return {name, key, keys, ids};
    }).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  }

  function radioAssignments(board, roster) {
    const result = Object.fromEntries(roster.map(artist => [artist.name, []]));
    for (const day of shootDays) {
      for (const index of day.shows) {
        const show = board.shows[index];
        if (!Array.isArray(show?.artist)) throw new Error('Affectations manquantes pour l’émission ' + (index + 1));
        const onSite = new Set([...show.artist, primaryArtist(show)]);
        for (const artist of roster) {
          const free = (show.free || []).filter(entry => entry && (entry.artistId ?
            artist.ids.has(entry.artistId) : typeof entry.name === 'string' && artist.keys.includes(artistKey(entry.name))));
          const physical = [...artist.ids].some(id => onSite.has(id)) ||
            free.some(entry => !['Visio','Appel audio'].includes(entry.mode));
          if (physical || free.length) {
            result[artist.name].push({
              number:index + 1, date:day.date, dayLabel:day.label, ...filming[index],
              releaseKnown:filming[index].end !== null, mode:physical ? 'En studio' : free[0].mode
            });
          }
        }
      }
    }
    return result;
  }

  // Les rapprochements proviennent des crédits des titres réellement inscrits
  // dans la régie. Une suggestion reste distincte d'une collaboration connue.
  function possibleMatches(board, roster) {
    const result = Object.fromEntries(roster.map(artist => [artist.name, []]));
    function add(a, b, reason) {
      if (a === b || result[a].some(match => match.name === b)) return;
      result[a].push({name:b, reason});
    }
    for (const [index, show] of board.shows.entries()) {
      for (const track of show.track || []) {
        if (typeof track?.name !== 'string' || !track.name.includes(' · ')) continue;
        const [title, credits] = track.name.split(' · ');
        const names = credits.split(/\s+(?:x|feat\.?|ft\.?|avec)\s+|\s*[&,]\s*/i)
          .map(name => artistKey(name.trim()));
        const artists = roster.filter(artist => artist.keys.some(key => names.includes(key)));
        for (const a of artists) for (const b of artists) {
          if (a !== b) add(a.name,b.name,'Titre commun : '+title+' · émission '+(index+1));
        }
      }
    }
    add('Big Chekete','KRM','Suggestion de l’équipe');
    add('KRM','Big Chekete','Suggestion de l’équipe');
    return result;
  }

  function timingIssues(radio, date, time, transfer) {
    const errors = [], warnings = [];
    if (!time) {
      warnings.push('L’heure de la convocation studio reste à fixer. La compatibilité avec le plateau et le trajet reste à vérifier.');
      return {errors,warnings};
    }
    const rawTarget = minutes(time);
    const target = rawTarget < 3*60 ? rawTarget + 24*60 : rawTarget;
    if (target < 20*60 || target >= 27*60) warnings.push('Horaire hors séminaire : 20 h à 3 h le lendemain. À vérifier.');
    for (const show of radio) {
      if (show.date !== date || show.mode !== 'En studio') continue;
      const reference = show.call || show.start;
      const call = minutes(reference);
      const label = 'l’émission '+show.number;
      if (!show.call && target < minutes(show.end || show.estimatedEnd)) {
        warnings.push('La convocation à Skyrock pour '+label+' reste à confirmer. Le trajet est calculé depuis le début du créneau à '+clockLabel(show.start)+'.');
      }
      if (target < call) {
        if (call - target < transfer) {
          errors.push('Il reste '+(call-target)+' min avant '+(show.call?'le rendez-vous':'le début du créneau')+' à Skyrock à '+clockLabel(reference)+
            ' pour '+label+'. Avec '+transfer+' min de trajet, départ de l’Atelier au plus tard à '+clockAt(call-transfer)+'.');
        }
        continue;
      }
      const end = minutes(show.end || show.estimatedEnd);
      if (target < end) {
        errors.push('Présence prévue à Skyrock pour '+label+' dès '+clockLabel(reference)+
          ', jusqu’à environ '+clockLabel(show.end || show.estimatedEnd)+
          (show.releaseKnown ? '.' : ' d’après la durée estimée. La sortie reste à confirmer.'));
      } else if (target-end < transfer) {
        errors.push('Après '+label+', la sortie est estimée à '+clockLabel(show.end || show.estimatedEnd)+
          (show.releaseKnown ? '.' : ' (à confirmer).')+' Il reste '+(target-end)+
          ' min pour rejoindre l’Atelier. Avec '+transfer+' min de trajet, arrivée possible à partir de '+clockAt(end+transfer)+'.');
      } else if (!show.releaseKnown) {
        warnings.push('La fin de '+label+' reste à confirmer (estimation '+clockLabel(show.estimatedEnd)+
          '). Vérifiez la sortie du plateau avant le départ pour l’Atelier.');
      }
    }
    return {errors,warnings};
  }

  function defaultGroup(radio, dayIndex) {
    const visits = radio.filter(show => show.mode === 'En studio');
    const monday = visits.filter(show => show.date === shootDays[0].date).at(-1)?.number;
    if (dayIndex === 0) return monday ?? 0;
    const tuesday = visits.filter(show => show.date === shootDays[1].date).at(-1)?.number;
    if (tuesday) return tuesday === 4 ? 2 : 3;
    return monday === 1 ? 0 : 1;
  }

  function assessStudioMove(board, date, name, slotId, time, transferMinutes) {
    const dayIndex = shootDays.findIndex(day => day.date === date);
    if (dayIndex < 0 || !artistNames.includes(name)) return {errors:['Artiste ou jour inconnu.'],warnings:[]};
    if (slotId === '' && time) return {errors:['Le créneau automatique suit l’heure de convocation proposée.'],warnings:[]};
    if (time != null && time !== '' && !validArrivalTime(time)) {
      return {errors:['Saisissez une heure de convocation valide.'],warnings:[]};
    }
    const saved = board.studioSchedule?.transferMinutes;
    const transfer = transferMinutes === undefined ? (validTransferMinutes(saved) ? saved : defaultTransferMinutes) : transferMinutes;
    if (!validTransferMinutes(transfer)) return {errors:['Le trajet doit durer de 0 à 240 minutes entières.'],warnings:[]};
    const radio = radioAssignments(board,studioRoster(board))[name];
    const slot = slotId === '' ? calls[dayIndex][defaultGroup(radio, dayIndex)] : calls[dayIndex].find(([id]) => id === slotId);
    if (!slot) return {errors:['Créneau inconnu pour ce jour.'],warnings:[]};
    return timingIssues(radio, date, time || slot[1], transfer);
  }

  function projectStudio(board) {
    const roster = studioRoster(board);
    const radioByArtist = radioAssignments(board, roster);
    const matches = possibleMatches(board, roster);
    const schedule = board.studioSchedule || {};
    const beats = board.items.filter(item => item?.type === 'beat' && typeof item.id === 'string' &&
      typeof item.name === 'string').map(item => ({id:item.id,name:item.name,
        genre:typeof item.genre === 'string' ? item.genre : '',
        media:typeof item.media === 'string' && /^https?:\/\//i.test(item.media) ? item.media : ''}));
    const beatIds = new Set(beats.map(beat => beat.id));
    const transferMinutes = validTransferMinutes(schedule.transferMinutes) ? schedule.transferMinutes : defaultTransferMinutes;
    const assignments = {};
    const days = shootDays.map((day, index) => ({
      label: day.label,
      date: day.date,
      slots: calls[index].map(([id, time, label]) => ({
        id, time, label, artists: [], tentativeArtists: [], arrivalTimes: {}, callTimes: {}, issues: {},
        beatIds:[...new Set((Array.isArray(schedule.beats?.[day.date]?.[id]) ? schedule.beats[day.date][id] : [])
          .filter(beat => typeof beat === 'string' && beatIds.has(beat)))]
      }))
    }));

    for (const [dayIndex, day] of days.entries()) {
      const arrivals = board.studioArrivals?.[day.date];
      for (const artist of roster) {
        const visits = radioByArtist[artist.name];
        const override = schedule.assignments?.[day.date]?.[artist.key];
        let slot = day.slots[defaultGroup(visits, dayIndex)];
        const requested = day.slots.find(candidate => candidate.id === override?.slotId);
        if (requested && (override.time == null || override.time === '' || validArrivalTime(override.time))) {
          slot = requested;
          const assignment = {slotId:slot.id};
          if (override.time) {
            assignment.time = override.time;
            slot.callTimes[artist.name] = override.time;
          }
          (assignments[day.date] ??= {})[artist.name] = assignment;
        }
        slot.artists.push(artist.name);
        if (artist.key === 'fababy') slot.tentativeArtists.push(artist.name);
        const time = arrivals?.[artist.key];
        if (validArrivalTime(time)) slot.arrivalTimes[artist.name] = time;
        const issues = timingIssues(visits, day.date, slot.callTimes[artist.name] || slot.time, transferMinutes);
        if (issues.errors.length || issues.warnings.length) slot.issues[artist.name] = issues;
      }
    }
    const hasTuesdayShow = name => Number(radioByArtist[name].some(show =>
      show.date === days[1].date && show.mode === 'En studio'));
    days[0].slots[0].artists.sort((a, b) => hasTuesdayShow(b) - hasTuesdayShow(a));
    return {version:2, days, radioByArtist, transferMinutes, assignments, beats, matches};
  }

  return {artistAliases, artistKey, artistNames, primaryArtist, shootDays, themes, filming, projectStudio, studioPhotos, studioRoster,
    validArrivalTime, validTransferMinutes, assessStudioMove};
})();

if (typeof module !== 'undefined' && module.exports) module.exports = StudioProgram;
