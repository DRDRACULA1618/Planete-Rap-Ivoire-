'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {runInNewContext} = require('node:vm');
const StudioProgram = require('../studio-program.js');
const SeminarProgram = require('../seminar-program.js');

function board() {
  const shows = Array.from({length:5},()=>({artist:[],track:[],free:[]}));
  shows[0].artist.push('krm');shows[3].artist.push('krm');
  shows[1].free.push({artistId:'remote',name:'Distant',mode:'Visio'});
  return {items:[{id:'krm',type:'artist',name:'KRM'},{id:'remote',type:'artist',name:'Distant'},
    {id:'beat-1',type:'beat',name:'Prod 1',media:'https://example.test/1.mp3'},
    {id:'beat-2',type:'beat',name:'Prod 2',media:'https://example.test/2.mp3'}],shows};
}

test('Trois journées, cinq studios et quatre prods par équipe le dimanche', () => {
  const model = SeminarProgram.projectSeminar(board());
  assert.deepEqual(model.days.map(day=>day.date),['2026-12-20','2026-12-21','2026-12-22']);
  assert.equal(model.teams.length,5);
  assert.equal(model.teams[0].room,'Grand studio');
  assert.equal(model.teams.filter(team=>team.kind === 'Cabine voix').length,2);
  assert.equal(model.teams.filter(team=>team.kind === 'Micro voix apporté').length,2);
  assert.match(model.days[0].steps[1].detail,/quatre prods/);
  for (const day of model.days) {
    assert.equal(day.steps.find(step=>step.title==='Pause').time,'17 h 30 – 18 h 30');
    assert.equal(day.steps.at(-1).time,'21 h – 22 h');
    assert.ok(day.steps.some(step=>step.time==='16 h 30 – 17 h 30'));
  }
});

test('La radio et les trajets rendent l’artiste indisponible aux bons horaires', () => {
  const model = SeminarProgram.projectSeminar(board());
  assert.deepEqual(model.radio.krm.map(item=>[item.date,item.show,item.unavailableFrom,item.availableAfter,item.estimated]),[
    ['2026-12-21',1,'12 h 45','15 h 45',false],
    ['2026-12-22',4,'12 h 45','15 h 45',true]
  ]);
  assert.deepEqual(model.radio.remote,[]);
  assert.equal(model.radio.krm.some(item=>item.date==='2026-12-20'),false);
});

test('Les rôles, équipes et prods sont enregistrés sans écraser les autres données', async () => {
  const row = {revision:1,data:board()};
  row.data.studioSchedule = {transferMinutes:35};
  const context = {window:{},StudioProgram,SeminarProgram,
    readShared:async()=>structuredClone(row),
    requestShared:async(_query,options)=>{
      const patch = JSON.parse(options.body);
      if (row.revision===1) {
        row.data.seminar={teams:{visionnaires:{beats:{'2026-12-20':['beat-2']}}}};
        row.revision++;return [];
      }
      Object.assign(row,patch);return [structuredClone(row)];
    }};
  runInNewContext(readFileSync(require.resolve('../studio/editor.js'),'utf8'),context);
  const team = context.window.StudioTeam;
  await team.changeSeminarArtist('visionnaires','krm',true);
  await assert.rejects(team.changeSeminarArtist('alchimistes','krm',true),{code:'seminar-conflict'});
  await team.saveSeminarRole('visionnaires','engineer','Camille','');
  await assert.rejects(team.saveSeminarRole('visionnaires','engineer','Autre',''),{code:'seminar-conflict'});
  await team.changeSeminarBeat('2026-12-20','visionnaires','beat-1',true);
  assert.deepEqual(row.data.seminar.teams.visionnaires.beats['2026-12-20'],['beat-2','beat-1']);
  assert.equal(row.data.seminar.teams.visionnaires.engineer,'Camille');
  assert.equal(row.data.studioSchedule.transferMinutes,35);
  assert.deepEqual(row.data.shows[0].artist,['krm']);
});
