'use strict';
const {readFileSync, writeFileSync} = require('node:fs');
const {projectStudio} = require('../studio-program.js');

async function main() {
  // Use the editor's current data source, including after its public key is rotated.
  const editor = readFileSync('index.html', 'utf8');
  const url = editor.match(/const sharedUrl='([^']+)'/)?.[1];
  const key = editor.match(/const sharedKey='([^']+)'/)?.[1];
  if (!url || !key || new URL(url).protocol !== 'https:') throw new Error('Source de la régie indisponible');
  const source = new URL(url);
  source.searchParams.set('select', 'items:data->items,shows:data->shows');
  const response = await fetch(source, {headers:{apikey:key}, signal:AbortSignal.timeout(30000)});
  if (!response.ok) throw new Error('Lecture de la régie impossible (' + response.status + ')');
  const [board] = await response.json();
  if (!Array.isArray(board?.items) || !Array.isArray(board?.shows) || board.shows.length < 5 ||
      !board.shows.every(show => Array.isArray(show?.artist))) {
    throw new Error('Programme incomplet dans la régie');
  }
  const program = projectStudio(board);
  const file = 'programme.json';
  let previous;
  try {
    previous = JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  if (previous?.version === program.version && JSON.stringify(previous.days) === JSON.stringify(program.days)) return;
  writeFileSync(file, JSON.stringify({...program, updatedAt:new Date().toISOString()}, null, 2) + '\n');
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
