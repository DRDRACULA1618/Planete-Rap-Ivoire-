'use strict';

window.StudioTeam = (() => {
  const {artistKey, artistNames, projectStudio, shootDays, studioPhotos, validArrivalTime} = StudioProgram;
  const publicProgram = 'https://raw.githubusercontent.com/DRDRACULA1618/Planete-Rap-Ivoire-/programme-studio-public/programme.json';
  let defaults = {};
  let haveDefaults = false;
  let lastRevision = -1;
  let lastSnapshot;

  function snapshot(row) {
    if (!row?.data) throw new Error('Programme indisponible');
    if (row.revision < lastRevision) return lastSnapshot;
    lastRevision = row.revision;
    const projected = projectStudio(row.data);
    lastSnapshot = {...projected, photos:studioPhotos(row.data, defaults),
      seminar:typeof SeminarProgram === 'undefined' ? undefined : SeminarProgram.projectSeminar(row.data,projected)};
    return lastSnapshot;
  }

  async function load() {
    if (!haveDefaults) {
      try {
        const response = await fetch(publicProgram, {credentials:'omit',cache:'no-cache',signal:AbortSignal.timeout(4000)});
        if (response.ok) {
          defaults = (await response.json()).photos || {};
          haveDefaults = true;
        }
      } catch { /* The team can still work directly from the live board. */ }
    }
    const current = await readShared('select=revision');
    if (lastSnapshot && current?.revision === lastRevision) return lastSnapshot;
    return snapshot(await readShared());
  }

  function conflict(code, message, issues) {
    const error = new Error(message);
    error.code = code;
    if (issues) error.issues = issues;
    return error;
  }

  // Rejouer chaque changement sur la dernière révision préserve les autres
  // affectations si deux régisseurs interviennent pendant la même session.
  async function changeBoard(change) {
    for (let attempt = 0; attempt < 5; attempt++) {
      const row = await readShared();
      if (!row?.data) throw new Error('Régie indisponible');
      if (!change(row.data)) return snapshot(row);
      const [updated] = await requestShared('revision=eq.'+row.revision+'&select=revision,data', {
        method:'PATCH', headers:{'Content-Type':'application/json',Prefer:'return=representation'},
        body:JSON.stringify({revision:row.revision + 1,data:row.data})
      });
      if (updated) return snapshot(updated);
    }
    throw new Error('Régie en cours de modification');
  }

  async function saveArrival(date, name, value, previous) {
    if (!shootDays.some(day => day.date === date) || !artistNames.includes(name) ||
        (value !== '' && !validArrivalTime(value))) throw new Error('Entrée invalide');
    const key = artistKey(name);
    return changeBoard(board => {
      const recorded = board.studioArrivals?.[date]?.[key] || '';
      if (recorded === value) return false;
      if (recorded !== previous) throw conflict('arrival-conflict','Cette entrée vient d’être modifiée.');
      board.studioArrivals ??= {};
      const day = board.studioArrivals[date] ??= {};
      if (value) day[key] = value;
      else delete day[key];
      return true;
    });
  }

  async function assessMove(date, name, slotId, time) {
    const row = await readShared();
    if (!row?.data) throw new Error('Régie indisponible');
    return StudioProgram.assessStudioMove(row.data, date, name, slotId, time);
  }

  function sameAssignment(a, b) {
    return (a?.slotId || '') === (b?.slotId || '') && (a?.time || '') === (b?.time || '');
  }

  async function moveArtist(date, name, slotId, time, previous, acceptedWarnings = []) {
    return changeBoard(board => {
      const issues = StudioProgram.assessStudioMove(board, date, name, slotId, time);
      if (issues.errors.length || issues.warnings.some(reason =>
          !Array.isArray(acceptedWarnings) || !acceptedWarnings.includes(reason))) {
        throw conflict('studio-conflict','Vérifiez le créneau demandé.',issues);
      }
      const key = artistKey(name);
      const old = projectStudio(board).assignments?.[date]?.[name] || null;
      const next = slotId ? (time ? {slotId,time} : {slotId}) : null;
      if (sameAssignment(next, old)) return false;
      if (!sameAssignment(previous, old)) throw conflict('schedule-conflict','Cette convocation a été modifiée par un autre membre de l’équipe.');
      const schedule = board.studioSchedule ??= {};
      const assignments = schedule.assignments ??= {};
      const day = assignments[date] ??= {};
      if (next) day[key] = next;
      else delete day[key];
      return true;
    });
  }

  async function saveTransferMinutes(value, previous) {
    if (!Number.isInteger(value) || value < 0 || value > 240) throw new Error('Marge de trajet invalide');
    return changeBoard(board => {
      const current = projectStudio(board).transferMinutes;
      if (current === value) return false;
      if (current !== previous) throw conflict('schedule-conflict','La marge de trajet a été modifiée par un autre membre de l’équipe.');
      (board.studioSchedule ??= {}).transferMinutes = value;
      return true;
    });
  }

  async function changeSessionBeat(date, slotId, beatId, add) {
    return changeBoard(board => {
      const slot = projectStudio(board).days.find(day => day.date === date)?.slots.find(entry => entry.id === slotId);
      if (!slot) throw new Error('Session inconnue');
      if (add && !board.items.some(item => item?.type === 'beat' && item.id === beatId)) {
        throw new Error('Cette prod n’est plus disponible');
      }
      const has = slot.beatIds.includes(beatId);
      if (has === add) return false;
      const schedule = board.studioSchedule ??= {};
      const byDay = schedule.beats ??= {};
      const day = byDay[date] ??= {};
      // Rejouer une opération ciblée sur la dernière révision, sans remplacer
      // les autres prods ajoutées simultanément par l'équipe.
      const current = Array.isArray(day[slotId]) ? day[slotId] : [];
      day[slotId] = add ? [...current, beatId] : current.filter(id => id !== beatId);
      return true;
    });
  }

  async function changeSeminarArtist(groupId, artistId, add) {
    if (!SeminarProgram.groups.some(group => group.id === groupId)) throw new Error('Équipe inconnue');
    return changeBoard(board => {
      if (add && !board.items.some(item => item?.type === 'artist' && item.id === artistId)) throw new Error('Artiste indisponible');
      const teams = board.seminar?.teams || {};
      const existing = Array.isArray(teams[groupId]?.artists) ? teams[groupId].artists : [];
      const fallback = SeminarProgram.activeDefaultAssignment(board,artistId);
      const present = existing.includes(artistId) || fallback?.groupId === groupId;
      if (present === add) return false;
      if (add && fallback && fallback.groupId !== groupId) {
        throw conflict('seminar-conflict','Cet artiste est déjà attribué à une autre équipe.');
      }
      if (add && Object.entries(teams).some(([id,group]) => id !== groupId && Array.isArray(group?.artists) && group.artists.includes(artistId))) {
        throw conflict('seminar-conflict','Cet artiste vient d’être attribué à une autre équipe.');
      }
      if (add) {
        const candidate = board.items.find(item => item?.type === 'artist' && item.id === artistId);
        const incompatible = existing.some(id => SeminarProgram.incompatibleArtists(candidate,board.items.find(item => item.id === id)));
        if (incompatible) throw conflict('seminar-incompatible','THB et TRK doivent rester dans deux studios différents.');
      }
      const seminar = board.seminar ??= {};
      const all = seminar.teams ??= {};
      const group = all[groupId] ??= {};
      group.artists = add ? [...existing,artistId] : existing.filter(id => id !== artistId);
      const rule = SeminarProgram.defaultArtist(board.items.find(item => item.id === artistId));
      if (rule?.groupId === groupId) {
        const excluded = Array.isArray(seminar.excludedDefaultArtists) ? seminar.excludedDefaultArtists : [];
        seminar.excludedDefaultArtists = add ? excluded.filter(id => id !== artistId) : [...new Set([...excluded,artistId])];
      }
      return true;
    });
  }

  async function saveSeminarRole(groupId, field, value, previous) {
    if (!SeminarProgram.groups.some(group => group.id === groupId) || !['engineer','beatmaker'].includes(field) ||
        typeof value !== 'string' || value.length > 120) throw new Error('Rôle invalide');
    const next = value.trim();
    return changeBoard(board => {
      const current = board.seminar?.teams?.[groupId]?.[field] || '';
      if (current === next) return false;
      if (current !== previous) throw conflict('seminar-conflict','Ce rôle vient d’être modifié.');
      const seminar = board.seminar ??= {};
      const teams = seminar.teams ??= {};
      (teams[groupId] ??= {})[field] = next;
      return true;
    });
  }

  async function changeSeminarBeat(date, groupId, beatId, add) {
    if (!SeminarProgram.days.some(day => day.date === date) || !SeminarProgram.groups.some(group => group.id === groupId)) {
      throw new Error('Session inconnue');
    }
    return changeBoard(board => {
      if (add && !board.items.some(item => item?.type === 'beat' && item.id === beatId)) throw new Error('Prod indisponible');
      const current = board.seminar?.teams?.[groupId]?.beats?.[date];
      const list = Array.isArray(current) ? current : [];
      if (list.includes(beatId) === add) return false;
      const seminar = board.seminar ??= {};
      const teams = seminar.teams ??= {};
      const group = teams[groupId] ??= {};
      const byDate = group.beats ??= {};
      byDate[date] = add ? [...list,beatId] : list.filter(id => id !== beatId);
      return true;
    });
  }

  async function saveSeminarStaff(id, name, pending, previous) {
    const defaults = SeminarProgram.staffDefaults.find(item => item.id === id);
    if (!defaults || typeof name !== 'string' || name.length > 120 || typeof pending !== 'boolean') throw new Error('Membre invalide');
    const next = {name:name.trim(),pending};
    return changeBoard(board => {
      const saved = board.seminar?.staff?.[id];
      const current = {name:typeof saved?.name === 'string' ? saved.name : defaults.name,
        pending:typeof saved?.pending === 'boolean' ? saved.pending : defaults.pending};
      if (current.name === next.name && current.pending === next.pending) return false;
      if (current.name !== previous?.name || current.pending !== previous?.pending) {
        throw conflict('seminar-conflict','Ce poste vient d’être modifié.');
      }
      const seminar = board.seminar ??= {};
      const staff = seminar.staff ??= {};
      staff[id] = next;
      return true;
    });
  }

  async function randomizeSeminar() {
    return changeBoard(board => {
      SeminarProgram.applyLineup(board,SeminarProgram.randomLineup(board));
      return true;
    });
  }

  async function initializeSeminarLineup() {
    const requestId = 'seminaire-repartition-2026-12-10';
    return changeBoard(board => {
      if (board.seminar?.initialRandomizationId === requestId) return false;
      SeminarProgram.applyLineup(board,SeminarProgram.randomLineup(board,Math.random,false),requestId);
      board.seminar.initialRandomizationId = requestId;
      return true;
    });
  }

  return {load, saveArrival, assessMove, moveArtist, saveTransferMinutes, changeSessionBeat,
    changeSeminarArtist, saveSeminarRole, changeSeminarBeat, saveSeminarStaff, randomizeSeminar, initializeSeminarLineup};
})();
