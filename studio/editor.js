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
      const model = SeminarProgram.projectSeminar(board);
      const group = model.teams.find(item => item.id === groupId);
      const existing = group?.artistIds || [];
      const present = existing.includes(artistId);
      if (present === add) return false;
      if (add) {
        const assigned = model.teams.find(item => item.artistIds.includes(artistId));
        if (assigned && assigned.id !== groupId) throw conflict('seminar-first-group','Cet artiste est déjà dans '+assigned.name+' ; utilise Déplacer.');
        const candidate = board.items.find(item => item?.type === 'artist' && item.id === artistId);
        const incompatible = existing.some(id => SeminarProgram.incompatibleArtists(candidate,board.items.find(item => item.id === id)));
        if (incompatible) throw conflict('seminar-incompatible','THB et TRK doivent rester dans deux studios différents.');
      }
      const overrides = (board.seminar ??= {}).artistGroupOverrides ??= {};
      overrides[artistId] = add ? groupId : null;
      return true;
    });
  }

  async function moveSeminarArtist(fromGroup,toGroup,artistId) {
    if (fromGroup === toGroup || !SeminarProgram.groups.some(group => group.id === fromGroup) ||
        !SeminarProgram.groups.some(group => group.id === toGroup)) throw new Error('Équipe inconnue');
    return changeBoard(board => {
      const model = SeminarProgram.projectSeminar(board);
      const source = model.teams.find(group => group.id === fromGroup);
      const target = model.teams.find(group => group.id === toGroup);
      if (!source?.artistIds.includes(artistId)) throw conflict('seminar-conflict','Cet artiste vient d’être déplacé.');
      const artist = board.items.find(item => item?.type === 'artist' && item.id === artistId);
      if (!artist) throw new Error('Artiste indisponible');
      if (target.artistIds.some(id => SeminarProgram.incompatibleArtists(artist,board.items.find(item => item.id === id)))) {
        throw conflict('seminar-incompatible','THB et TRK doivent rester dans deux studios différents.');
      }
      const overrides = (board.seminar ??= {}).artistGroupOverrides ??= {};
      overrides[artistId] = toGroup;
      return true;
    });
  }

  async function saveSeminarRole(groupId, field, value, previous) {
    if (!SeminarProgram.groups.some(group => group.id === groupId) || !['engineer','beatmaker'].includes(field) ||
        typeof value !== 'string' || value.length > 120) throw new Error('Rôle invalide');
    const next = value.trim();
    return changeBoard(board => {
      const current = SeminarProgram.projectSeminar(board).teams.find(item => item.id === groupId)?.[field] || '';
      if (current === next) return false;
      if (current !== previous) throw conflict('seminar-conflict','Ce rôle vient d’être modifié.');
      const seminar = board.seminar ??= {};
      const teams = seminar.teams ??= {};
      (teams[groupId] ??= {})[field] = next;
      return true;
    });
  }

  function saveProjectedBeatDay(board,date,model) {
    const seminar = board.seminar ??= {};
    const teams = seminar.teams ??= {};
    if (!seminar.beatAllocationInitialized?.[date]) {
      for (const group of model.teams) ((teams[group.id] ??= {}).beats ??= {})[date] = [...group.beats[date]];
    }
    (seminar.beatAllocationInitialized ??= {})[date] = true;
    return teams;
  }

  async function changeSeminarBeat(date, groupId, beatId, add) {
    if (!SeminarProgram.days.some(day => day.date === date) || !SeminarProgram.groups.some(group => group.id === groupId)) {
      throw new Error('Session inconnue');
    }
    return changeBoard(board => {
      if (add && !board.items.some(item => item?.type === 'beat' && item.id === beatId)) throw new Error('Prod indisponible');
      const model = SeminarProgram.projectSeminar(board);
      const current = model.teams.find(item => item.id === groupId)?.beats?.[date];
      const list = Array.isArray(current) ? current : [];
      if (list.includes(beatId) === add) return false;
      for (const day of SeminarProgram.days) {
        if (add && day.date < date) continue;
        const dayList = model.teams.find(item => item.id === groupId)?.beats?.[day.date] || [];
        const teams = saveProjectedBeatDay(board,day.date,model);
        const group = teams[groupId] ??= {};
        const byDate = group.beats ??= {};
        byDate[day.date] = add ? (dayList.includes(beatId) ? dayList : [...dayList,beatId]) : dayList.filter(id => id !== beatId);
      }
      return true;
    });
  }

  async function moveSeminarBeat(date,fromGroup,toGroup,beatId) {
    if (!SeminarProgram.days.some(day => day.date === date) || fromGroup === toGroup ||
        !SeminarProgram.groups.some(group => group.id === fromGroup) || !SeminarProgram.groups.some(group => group.id === toGroup)) throw new Error('Session inconnue');
    return changeBoard(board => {
      const model = SeminarProgram.projectSeminar(board);
      const source = model.teams.find(group => group.id === fromGroup)?.beats?.[date] || [];
      if (!source.includes(beatId)) throw conflict('seminar-conflict','Cette prod vient d’être déplacée.');
      for (const day of SeminarProgram.days) {
        const daySource = model.teams.find(group => group.id === fromGroup)?.beats?.[day.date] || [];
        const dayTarget = model.teams.find(group => group.id === toGroup)?.beats?.[day.date] || [];
        const teams = saveProjectedBeatDay(board,day.date,model);
        const from = teams[fromGroup] ??= {};
        const to = teams[toGroup] ??= {};
        (from.beats ??= {})[day.date] = daySource.filter(id => id !== beatId);
        (to.beats ??= {})[day.date] = dayTarget.includes(beatId) ? dayTarget : [...dayTarget,beatId];
      }
      return true;
    });
  }

  async function createSeminarAppointment(input) {
    if (!input || typeof input.id !== 'string' || !/^[a-z0-9-]{5,100}$/i.test(input.id)) throw new Error('Rendez-vous invalide');
    return changeBoard(board => {
      const existing = board.seminar?.appointments;
      if (existing != null && !Array.isArray(existing)) throw new Error('Planning des rendez-vous indisponible');
      if ((existing || []).some(item => item?.id === input.id)) throw conflict('seminar-conflict','Ce rendez-vous existe déjà.');
      const issues = SeminarProgram.assessAppointment(board,input);
      if (issues.errors.length) throw conflict('seminar-appointment',issues.errors.join(' '),issues);
      const seminar = board.seminar ??= {};
      const appointments = seminar.appointments ??= [];
      appointments.push({id:input.id,date:input.date,roomId:input.roomId,start:input.start,end:input.end,
        artistIds:[...input.artistIds],beatIds:[]});
      return true;
    });
  }

  async function joinSeminarAppointment(id,artistId) {
    return changeBoard(board => {
      const appointment = (board.seminar?.appointments || []).find(item => item?.id === id);
      if (!appointment) throw conflict('seminar-conflict','Ce rendez-vous n’existe plus.');
      const ids = Array.isArray(appointment.artistIds) ? appointment.artistIds : [];
      if (ids.includes(artistId)) return false;
      const next = {...appointment,artistIds:[...ids,artistId]};
      const issues = SeminarProgram.assessAppointment(board,next,id);
      if (issues.errors.length) throw conflict('seminar-appointment',issues.errors.join(' '),issues);
      appointment.artistIds = next.artistIds;
      return true;
    });
  }

  async function deleteSeminarAppointment(id,previous) {
    return changeBoard(board => {
      const appointments = board.seminar?.appointments;
      const index = Array.isArray(appointments) ? appointments.findIndex(item => item?.id === id) : -1;
      if (index < 0) return false;
      const current = SeminarProgram.projectSeminar(board).appointments.find(item => item.id === id);
      const signature = item => JSON.stringify([item.roomId,item.start,item.end,item.artistIds || [],item.beatIds || []]);
      if (!previous || !current || signature(current) !== signature(previous)) throw conflict('seminar-conflict','Ce rendez-vous vient d’être modifié.');
      appointments.splice(index,1);
      return true;
    });
  }

  async function changeAppointmentBeat(id,beatId,add) {
    return changeBoard(board => {
      const appointment = (board.seminar?.appointments || []).find(item => item?.id === id);
      if (!appointment) throw conflict('seminar-conflict','Ce rendez-vous n’existe plus.');
      if (add && !board.items.some(item => item?.type === 'beat' && item.id === beatId)) throw new Error('Prod indisponible');
      const list = Array.isArray(appointment.beatIds) ? appointment.beatIds : [];
      if (list.includes(beatId) === add) return false;
      appointment.beatIds = add ? [...list,beatId] : list.filter(item => item !== beatId);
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
    changeSeminarArtist, moveSeminarArtist, saveSeminarRole, changeSeminarBeat, moveSeminarBeat, saveSeminarStaff, randomizeSeminar, initializeSeminarLineup,
    createSeminarAppointment,joinSeminarAppointment,deleteSeminarAppointment,changeAppointmentBeat};
})();

