'use strict';

const StudioProgram = (() => {
  const shootDays = [
    {key: 'lundi', label: 'lundi 21 déc.', shows: [0, 1, 2]},
    {key: 'mardi', label: 'mardi 22 déc.', shows: [3, 4]}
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
      return {name, ids};
    }).sort((a, b) => a.name.localeCompare(b.name, 'fr'));

    const days = shootDays.map(day => ({
      label: day.label,
      slots: day.shows.map(index => {
        const show = board.shows[index];
        if (!Array.isArray(show?.artist)) throw new Error('Affectations manquantes pour l’émission ' + (index + 1));
        const onAir = new Set([...show.artist, primaryArtist(show)]);
        const artists = roster.filter(artist => ![...artist.ids].some(id => onAir.has(id)));
        return {number: index + 1, theme: themes[index], artists: artists.map(artist => artist.name)};
      })
    }));
    return {version: 1, days};
  }

  return {artistAliases, artistKey, primaryArtist, shootDays, themes, projectStudio};
})();

if (typeof module !== 'undefined' && module.exports) module.exports = StudioProgram;
