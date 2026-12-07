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
    lastSnapshot = {...projectStudio(row.data), photos:studioPhotos(row.data, defaults)};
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

  return {load, saveArrival, assessMove, moveArtist, saveTransferMinutes};
})();
