'use strict';
const {readFileSync, writeFileSync} = require('node:fs');
const {projectStudio, studioPhotos} = require('../studio-program.js');
const {projectPublicBoard} = require('./public-board.cjs');
const {projectSeminar} = require('../seminar-program.js');
const {buildReader} = require('./build-reader.cjs');

function writeSnapshot(file, value) {
  let previous;
  try {
    previous = JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  if (previous) {
    delete previous.updatedAt;
    if (JSON.stringify(previous) === JSON.stringify(value)) return;
  }
  writeFileSync(file, JSON.stringify({...value, updatedAt:new Date().toISOString()}) + '\n');
}

async function main() {
  const editor = readFileSync('index.html', 'utf8');
  const reader = buildReader(editor);
  const roster = editor.match(/const artistRoster = (\[[\s\S]+?\n\]);/)?.[1];
  if (!roster) throw new Error('Portraits de la régie introuvables');
  const defaults = Object.fromEntries(JSON.parse(roster));
  const url = editor.match(/const sharedUrl='([^']+)'/)?.[1];
  const key = editor.match(/const sharedKey='([^']+)'/)?.[1];
  if (!url || !key || new URL(url).protocol !== 'https:') throw new Error('Source de la régie indisponible');
  const source = new URL(url);
  source.searchParams.set('select', 'revision,data');
  const response = await fetch(source, {headers:{apikey:key}, signal:AbortSignal.timeout(30000)});
  if (!response.ok) throw new Error('Lecture de la régie impossible (' + response.status + ')');
  const [row] = await response.json();
  const board = projectPublicBoard(row?.data);
  writeSnapshot('regie.json', {version:1, revision:row.revision, board});
  const program = projectStudio({...board, studioSchedule:row.data.studioSchedule});
  writeSnapshot('programme.json', {...program, photos:studioPhotos(board, defaults)});
  writeSnapshot('seminaire.json', {version:1, revision:row.revision,
    seminar:projectSeminar({...board, studioSchedule:row.data.studioSchedule, seminar:row.data.seminar}, program)});
  writeFileSync('regie.html', reader);
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
