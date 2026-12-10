'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {runInNewContext} = require('node:vm');
const studio = require('../studio-program.js');

const monday = '2026-12-21';
const tuesday = '2026-12-22';
const afternoon = 'lundi-apres-1';

function makeBoard() {
  const shows = Array.from({length:5}, () => ({artist:[], free:[]}));
  for (const index of [1, 3, 4]) shows[index].artist.push('trk');
  return {items:[{id:'trk', type:'artist', name:'TRK'}], shows};
}

test('Tous les passages radio sont attachés au nom, même sur deux jours', () => {
  const program = studio.projectStudio(makeBoard());
  assert.deepEqual(program.radioByArtist.TRK.map(show => [show.date, show.number]), [
    [monday,2],[tuesday,4],[tuesday,5]
  ]);
  assert.deepEqual(program.radioByArtist.Fababy, []);
});

test('Respecte la marge depuis les nouveaux créneaux et signale les convocations à confirmer', () => {
  const board = makeBoard();
  const check = time => studio.assessStudioMove(board, monday, 'TRK', afternoon, time);
  assert.equal(studio.projectStudio(board).transferMinutes, 45);
  assert.ok(check('15:30').errors.length);
  assert.ok(check('16:44').errors.length);
  assert.equal(check('16:45').errors.length, 0);
  assert.ok(check('14:16').errors.length);
  assert.equal(check('14:15').errors.length, 0);
  assert.match(check('14:15').warnings.join(' '),/convocation.*confirmer/i);
  board.studioSchedule = {transferMinutes:30};
  assert.equal(check('16:30').errors.length, 0);
  const late = studio.assessStudioMove(board,tuesday,'TRK','mardi-apres-5','18:00');
  assert.equal(late.errors.length,0);
  assert.equal(late.warnings.length,0);
});

test('Les trois émissions du lundi et les deux du mardi suivent les créneaux transmis', () => {
  assert.deepEqual(studio.filming.map(show=>[show.start,show.end]),[
    ['14:00','15:00'],['15:00','16:00'],['16:00','17:00'],['14:00','15:00'],['15:00','16:00']
  ]);
  assert.equal(studio.filming[1].call,null);
  assert.equal(studio.filming[2].call,null);
});

test('Revérifie le tournage si une autre personne modifie la régie avant la sauvegarde', async () => {
  const board = makeBoard();
  board.shows[1].artist = [];
  const row = {data:board, revision:1};
  const context = {
    window:{}, StudioProgram:studio,
    readShared:async () => structuredClone(row),
    requestShared:async (_query, options) => {
      const patch = JSON.parse(options.body);
      if (row.revision === 1) {
        // La répétition de l’émission 2 vient d’être ajoutée par un autre régisseur.
        row.data.shows[1].artist.push('trk');
        row.revision++;
        return [];
      }
      Object.assign(row,patch);
      return [structuredClone(row)];
    }
  };
  runInNewContext(readFileSync(require.resolve('../studio/editor.js'),'utf8'),context);
  const team = context.window.StudioTeam;
  assert.equal((await team.assessMove(monday,'TRK',afternoon,'15:30')).errors.length,0);
  await assert.rejects(team.moveArtist(monday,'TRK',afternoon,'15:30',null,[]), {code:'studio-conflict'});
  assert.equal(row.data.studioSchedule,undefined);

  const saved = await team.moveArtist(monday,'TRK',afternoon,'17:05',null,[]);
  assert.equal(saved.assignments[monday].TRK.time,'17:05');
  await assert.rejects(team.moveArtist(monday,'TRK',afternoon,'17:10',null,[]), {code:'schedule-conflict'});
  const restored = await team.moveArtist(monday,'TRK','','',saved.assignments[monday].TRK,[]);
  assert.equal(restored.assignments[monday]?.TRK,undefined);
});
