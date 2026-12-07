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

  async function saveArrival(date, name, value, previous) {
    if (!shootDays.some(day => day.date === date) || !artistNames.includes(name) ||
        (value !== '' && !validArrivalTime(value))) throw new Error('Entrée invalide');
    const key = artistKey(name);
    for (let attempt = 0; attempt < 5; attempt++) {
      const row = await readShared();
      if (!row?.data) throw new Error('Régie indisponible');
      const board = row.data;
      const recorded = board.studioArrivals?.[date]?.[key] || '';
      if (recorded === value) return snapshot(row);
      if (recorded !== previous) {
        const error = new Error('Cette entrée vient d’être modifiée.');
        error.code = 'arrival-conflict';
        throw error;
      }
      board.studioArrivals ??= {};
      const day = board.studioArrivals[date] ??= {};
      if (value) day[key] = value;
      else delete day[key];
      const [updated] = await requestShared('revision=eq.'+row.revision+'&select=revision,data', {
        method:'PATCH', headers:{'Content-Type':'application/json',Prefer:'return=representation'},
        body:JSON.stringify({revision:row.revision + 1,data:board})
      });
      if (updated) return snapshot(updated);
    }
    throw new Error('Régie en cours de modification');
  }

  return {load,saveArrival};
})();
