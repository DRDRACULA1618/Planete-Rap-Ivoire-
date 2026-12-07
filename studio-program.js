'use strict';

const StudioProgram = (() => {
  const shootDays = [
    {key: 'lundi', date: '2026-12-21', label: 'Lundi 21 décembre', shows: [0, 1, 2]},
    {key: 'mardi', date: '2026-12-22', label: 'Mardi 22 décembre', shows: [3, 4]}
  ];
  const themes = ['La nouvelle génération', 'Ameka Zrai', 'Dre A / Les Girls', 'TRK', 'Sindika'];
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
      ['lundi-premiers', '13:30', 'Priorité aux artistes qui tournent mardi'],
      ['lundi-apres-1', '17:00', 'Après l’émission 1'],
      ['lundi-apres-2', '18:00', 'Après l’émission 2'],
      ['lundi-apres-3', '19:00', 'Après l’émission 3']
    ],
    [
      ['mardi-premiers', '13:30', 'Premier groupe sans tournage mardi'],
      ['mardi-seconds', '15:30', 'Deuxième groupe sans tournage mardi'],
      ['mardi-apres-4', null, 'Après l’émission 4 · heure à confirmer'],
      ['mardi-apres-5', null, 'Après l’émission 5 · heure à confirmer']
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

  function projectStudio(board) {
    if (!Array.isArray(board?.items) || !Array.isArray(board.shows)) {
      throw new Error('Affectations studio indisponibles.');
    }
    const artistItems = board.items.filter(item => item?.type === 'artist' && typeof item.name === 'string');
    const roster = artistNames.map(name => {
      const key = artistKey(name);
      const keys = [key, ...(artistAliases[key] || [])];
      // Les anciennes affectations peuvent référencer une fiche, un alias ou un identifiant de catalogue.
      const ids = new Set(keys.map(value => 'roster-' + value));
      for (const item of artistItems) {
        if (keys.includes(artistKey(item.name)) || ids.has(item.id)) ids.add(item.id);
      }
      return {name, key, keys, ids};
    }).sort((a, b) => a.name.localeCompare(b.name, 'fr'));

    const days = shootDays.map((day, index) => ({
      label: day.label,
      date: day.date,
      slots: calls[index].map(([id, time, label]) => ({
        id, time, label, artists: [], tentativeArtists: [], arrivalTimes: {}
      }))
    }));

    // Une fiche invitée, un artiste principal ou un freestyle sur place engage l’artiste.
    // Les crédits d’un morceau et les freestyles à distance ne le retiennent pas au plateau.
    const lastShows = shootDays.map(day => {
      const last = new Map();
      for (const index of day.shows) {
        const show = board.shows[index];
        if (!Array.isArray(show?.artist)) throw new Error('Affectations manquantes pour l’émission ' + (index + 1));
        const ids = new Set([...show.artist, primaryArtist(show)]);
        const names = new Set();
        for (const free of show.free || []) {
          if (!free || free.mode === 'Visio' || free.mode === 'Appel audio') continue;
          if (free.artistId) ids.add(free.artistId);
          else if (typeof free.name === 'string') names.add(artistKey(free.name));
        }
        for (const artist of roster) {
          if ([...artist.ids].some(id => ids.has(id)) || artist.keys.some(key => names.has(key))) last.set(artist.key, index);
        }
      }
      return last;
    });

    for (const [dayIndex, day] of days.entries()) {
      const arrivals = board.studioArrivals?.[day.date];
      for (const artist of roster) {
        const monday = lastShows[0].get(artist.key);
        const tuesday = lastShows[1].get(artist.key);
        let group;
        if (dayIndex === 0) group = monday === undefined ? 0 : monday + 1;
        else if (tuesday !== undefined) group = tuesday === 3 ? 2 : 3;
        else group = monday === 0 ? 0 : 1;
        const slot = day.slots[group];
        slot.artists.push(artist.name);
        if (artist.key === 'fababy') slot.tentativeArtists.push(artist.name);
        const time = arrivals?.[artist.key];
        if (validArrivalTime(time)) slot.arrivalTimes[artist.name] = time;
      }
    }
    // À 13 h 30 lundi, les artistes de mardi passent en premier dans la liste.
    const hasTuesdayShow = name => Number(lastShows[1].has(artistKey(name)));
    days[0].slots[0].artists.sort((a, b) => hasTuesdayShow(b) - hasTuesdayShow(a));
    return {version: 2, days};
  }

  return {artistAliases, artistKey, artistNames, primaryArtist, shootDays, themes, projectStudio, studioPhotos, validArrivalTime};
})();

if (typeof module !== 'undefined' && module.exports) module.exports = StudioProgram;
