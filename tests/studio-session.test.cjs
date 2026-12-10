'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {runInNewContext} = require('node:vm');
const studio = require('../studio-program.js');

function board() {
  return {
    items:[{id:'b1',type:'beat',name:'Prod 1',media:'https://example.test/1.mp3'},
      {id:'b2',type:'beat',name:'Prod 2',media:'https://example.test/2.mp3'}],
    shows:Array.from({length:5},(_,index) => ({artist:[],free:[],track:index===0 ? [
      {name:'SALAIRE · THB x KRM'}, {name:'TUCIBI · Hoodbaby x OG Mahilet'}
    ] : []}))
  };
}

test('Prods par session et matches symétriques issus des crédits', () => {
  const data = board();
  data.studioSchedule = {beats:{'2026-12-21':{'lundi-premiers':['b1','b1','missing']}}};
  const program = studio.projectStudio(data);
  assert.deepEqual(program.days[0].slots[0].beatIds,['b1']);
  assert.equal(program.beats.length,2);
  assert.match(program.matches.THB.find(item => item.name === 'KRM').reason,/SALAIRE/);
  assert.match(program.matches.KRM.find(item => item.name === 'THB').reason,/SALAIRE/);
  assert.equal(program.matches.KRM.find(item => item.name === 'Big Chekete').reason,'Suggestion de l’équipe');
  assert.match(program.matches['OG Mahilet'].find(item => item.name === 'Hoodbaby').reason,/TUCIBI/);
});

test('Les ajouts concurrents ne remplacent pas les autres prods ou les affectations', async () => {
  const row = {revision:1,data:board()};
  row.data.studioSchedule = {assignments:{'2026-12-21':{trk:{slotId:'lundi-apres-1'}}}};
  const context = {window:{},StudioProgram:studio,
    readShared:async () => structuredClone(row),
    requestShared:async (_query,options) => {
      const patch = JSON.parse(options.body);
      if (row.revision===1) {
        row.data.studioSchedule.beats = {'2026-12-21':{'lundi-premiers':['b2']}};
        row.revision++;
        return [];
      }
      Object.assign(row,patch);
      return [structuredClone(row)];
    }
  };
  runInNewContext(readFileSync(require.resolve('../studio/editor.js'),'utf8'),context);
  const team = context.window.StudioTeam;
  await team.changeSessionBeat('2026-12-21','lundi-premiers','b1',true);
  assert.deepEqual(row.data.studioSchedule.beats['2026-12-21']['lundi-premiers'],['b2','b1']);
  assert.equal(row.data.studioSchedule.assignments['2026-12-21'].trk.slotId,'lundi-apres-1');
  await team.changeSessionBeat('2026-12-21','lundi-premiers','b2',false);
  assert.deepEqual(row.data.studioSchedule.beats['2026-12-21']['lundi-premiers'],['b1']);
  await assert.rejects(team.changeSessionBeat('2026-12-21','lundi-premiers','deleted',true));
  await assert.rejects(team.changeSessionBeat('2026-12-21','unknown','b1',true));
});
