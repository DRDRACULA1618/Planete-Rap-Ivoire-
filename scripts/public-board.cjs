'use strict';
const {artistNames, artistKey, shootDays, validArrivalTime} = require('../studio-program.js');

const storageOrigin = 'https://hgvwsbpkjqskhinjmgmf.supabase.co';
const storageFile = /^\/storage\/v1\/object\/public\/instrus\/[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}\.(mp3|wav|aiff?|flac|m4a|aac|ogg|opus)$/i;
const text = value => typeof value === 'string' ? value : '';
const strings = value => Array.isArray(value) ? value.filter(entry => typeof entry === 'string') : [];

function publicAudio(value) {
  let url;
  try { url = new URL(value); } catch { return ''; }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return '';
  if (url.origin === storageOrigin && storageFile.test(url.pathname)) return url.origin + url.pathname;
  // Only canonical public track and playlist paths. Private SoundCloud links carry
  // a secret in an extra path segment, a query parameter or an opaque short link.
  const hosts = ['soundcloud.com', 'www.soundcloud.com', 'm.soundcloud.com'];
  const soundPath = /^\/[\w-]+\/(?:sets\/)?[\w-]+\/?$/;
  if (hosts.includes(url.hostname) && soundPath.test(url.pathname) &&
      ![...url.searchParams.keys()].some(key => /secret|token|signature/i.test(key))) {
    return 'https://soundcloud.com' + url.pathname;
  }
  return '';
}

function portrait(value) {
  if (typeof value !== 'string') return '';
  const encoded = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!encoded) return '';
  const header = Buffer.from(encoded[2].slice(0, 24), 'base64');
  if (encoded[1] === 'jpeg' && header.subarray(0, 3).equals(Buffer.from([255,216,255]))) return value;
  if (encoded[1] === 'png' && header.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) return value;
  return encoded[1] === 'webp' && header.toString('ascii',0,4) === 'RIFF' &&
    header.toString('ascii',8,12) === 'WEBP' ? value : '';
}

function downloadName(url, title) {
  const ext = storageFile.exec(new URL(url).pathname)?.[1];
  return ext ? title.replace(/[\\/:*?"<>|]+/g, '-').trim() + '.' + ext.toLowerCase() : '';
}

function publicMaster(master, title) {
  const url = publicAudio(master?.url);
  if (!url) return undefined;
  return {url, fileName:downloadName(url, title)};
}

function publicItem(item) {
  const result = {id:item.id, type:item.type, name:item.name};
  if (item.type === 'artist') return {...result, media:portrait(item.media)};
  const media = publicAudio(item.media);
  return {...result, media, genre:text(item.genre), starred:item.starred === true,
    fileName:media ? downloadName(media, item.name) : ''};
}

function publicEntry(entry) {
  const result = {name:entry.name, duration:text(entry.duration)};
  if (text(entry.id)) result.id = entry.id;
  if (['En studio', 'Appel audio', 'Visio'].includes(entry.mode)) result.mode = entry.mode;
  if (['pbo', 'pur'].includes(entry.kind)) result.kind = entry.kind;
  return result;
}

function namedEntries(value) {
  return Array.isArray(value) ? value.filter(entry => typeof entry?.name === 'string') : [];
}

function publicShow(show) {
  const result = {
    artist:strings(show.artist),
    beat:strings(show.beat),
    noFreestyle:strings(show.noFreestyle),
    influencer:namedEntries(show.influencer).map(entry => ({name:entry.name, handle:text(entry.handle)})),
    staff:namedEntries(show.staff).map(entry => ({name:entry.name, role:text(entry.role)})),
    dj:namedEntries(show.dj).map(entry => ({name:entry.name, handle:text(entry.handle)})),
    extraSeats:show.extraSeats && Number.isFinite(Number(show.extraSeats.count)) ? {count:Math.max(0, Math.min(99, Math.round(Number(show.extraSeats.count)))), note:text(show.extraSeats.note)} : null,
    track:namedEntries(show.track).map(entry => ({
      ...publicEntry(entry), masterDeposited:!!entry.master, masterReceived:entry.masterReceived === true || !!entry.master,
      master:publicMaster(entry.master, entry.name)
    })),
    free:namedEntries(show.free).map(entry => {
      const free = publicEntry(entry);
      if (text(entry.artistId)) free.artistId = entry.artistId;
      if (['track','beat'].includes(entry.sound?.type) && text(entry.sound?.id)) {
        free.sound = {type:entry.sound.type, id:entry.sound.id};
      }
      return free;
    })
  };
  // Older shows infer the principal from the first artist. Explicit null means vacancy.
  if (show.primaryArtist === null || typeof show.primaryArtist === 'string') result.primaryArtist = show.primaryArtist;
  return result;
}

function publicArrivals(arrivals) {
  const result = {};
  for (const {date} of shootDays) {
    const day = arrivals?.[date];
    if (!day || typeof day !== 'object') continue;
    for (const name of artistNames) {
      const key = artistKey(name);
      if (validArrivalTime(day[key])) {
        (result[date] ??= {})[key] = day[key];
      }
    }
  }
  return result;
}

function projectPublicBoard(board) {
  const totalShows = shootDays.reduce((count, day) => count + day.shows.length, 0);
  if (!Array.isArray(board?.items) || !Array.isArray(board.shows) || board.shows.length !== totalShows ||
      !board.shows.every(show => Array.isArray(show?.artist))) {
    throw new Error('Régie incomplète');
  }
  const recurring = text(board.recurring);
  return {
    items:board.items.filter(item => item && ['artist','beat'].includes(item.type) &&
      typeof item.id === 'string' && typeof item.name === 'string').map(publicItem),
    shows:board.shows.map(publicShow),
    recurring, recurringMasterReceived:!!board.recurringMaster,
    recurringMaster:publicMaster(board.recurringMaster, recurring || 'Titre d’ouverture'),
    beatGenres:strings(board.beatGenres),
    studioArrivals:publicArrivals(board.studioArrivals)
  };
}

module.exports = {projectPublicBoard};
