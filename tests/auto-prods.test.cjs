'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {runInNewContext} = require('node:vm');
const StudioProgram = require('../studio-program.js');
const SeminarProgram = require('../seminar-program.js');
const date = '2026-12-20';
function board() {
  return {items:Array.from({length:39},(_,i)=>({id:'beat-'+i,type:'beat',name:'Prod '+i,media:'https://example.com/'+i+'.mp3'})),shows:Array.from({length:5},()=>({artist:[],track:[],free:[]})),seminar:{teams:Object.fromEntries(SeminarProgram.groups.map(g=>[g.id,{beats:{[date]:[]}}]))}};
}
test('répartition équitable à partir de sessions initialement vides',()=>{
 const m=SeminarProgram.projectSeminar(board());
 assert.deepEqual(m.teams.map(t=>t.beats[date].length),[8,8,8,8,7]);
 assert.equal(new Set(m.teams.flatMap(t=>t.beats[date])).size,39);
});
test('déplacement atomique et conservation des autres groupes et des sessions vidées',async()=>{
 const row={revision:1,data:board()};
 const context={window:{},StudioProgram,SeminarProgram,readShared:async()=>structuredClone(row),requestShared:async(_q,o)=>{Object.assign(row,JSON.parse(o.body));return [structuredClone(row)]}};
 runInNewContext(readFileSync(require.resolve('../studio/editor.js'),'utf8'),context);
 const team=context.window.StudioTeam;
 const initial=SeminarProgram.projectSeminar(row.data);
 const id=initial.teams[0].beats[date][0];
 await team.moveSeminarBeat(date,initial.teams[0].id,initial.teams[1].id,id);
 const after=SeminarProgram.projectSeminar(row.data);
 assert.deepEqual(after.teams.map(t=>t.beats[date].length),[7,9,8,8,7]);
 assert.ok(!after.teams[0].beats[date].includes(id));assert.ok(after.teams[1].beats[date].includes(id));
 for (const day of SeminarProgram.days) {
   assert.ok(!after.teams[0].beats[day.date].includes(id));
   assert.ok(after.teams[1].beats[day.date].includes(id));
 }
 for(const beat of [...after.teams[0].beats[date]])await team.changeSeminarBeat(date,after.teams[0].id,beat,false);
 assert.equal(SeminarProgram.projectSeminar(row.data).teams[0].beats[date].length,0);
});
test('une prod ajoutée lundi apparaît lundi et mardi, sans modifier dimanche',async()=>{
 const row={revision:1,data:board()};
 const context={window:{},StudioProgram,SeminarProgram,readShared:async()=>structuredClone(row),requestShared:async(_q,o)=>{Object.assign(row,JSON.parse(o.body));return [structuredClone(row)]}};
 runInNewContext(readFileSync(require.resolve('../studio/editor.js'),'utf8'),context);
 const model=SeminarProgram.projectSeminar(row.data), id=model.teams[1].beats[date][0];
 await context.window.StudioTeam.changeSeminarBeat('2026-12-21',model.teams[0].id,id,true);
 const result=SeminarProgram.projectSeminar(row.data).teams[0].beats;
 assert.ok(!result['2026-12-20'].includes(id));
 assert.ok(result['2026-12-21'].includes(id));
 assert.ok(result['2026-12-22'].includes(id));
});
