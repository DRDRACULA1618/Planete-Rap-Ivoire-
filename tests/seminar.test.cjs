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
  assert.equal(model.staff.length,5);
  assert.deepEqual(model.staff.slice(0,2).map(person=>[person.name,person.pending]),[['Shado Chris',false],['Daphé',true]]);
  assert.equal(model.staff.filter(person=>!person.name).length,3);
  assert.match(model.days[0].steps[1].detail,/quatre prods/);
  for (const day of model.days) {
    assert.equal(day.steps.find(step=>step.title==='Pause').time,'17 h 30 – 18 h 30');
    assert.equal(day.steps.at(-1).time,'21 h – 22 h');
    assert.ok(day.steps.some(step=>step.time==='16 h 30 – 17 h 30'));
  }
});

function fullRoster() {
  const shows=Array.from({length:5},()=>({artist:[],track:[],free:[]}));
  return {items:StudioProgram.artistNames.map((name,index)=>({id:'artist-'+index,type:'artist',name:name==='LA M1M1'?'Zeinab':name})),shows};
}

test('Le tirage répartit les artistes dans cinq groupes et sépare toujours THB et TRK', () => {
  const data=fullRoster();
  data.items.push({id:'extra',type:'artist',name:'Didi B'});
  data.seminar={teams:{visionnaires:{artists:['extra'],engineer:'Ingé',beats:{'2026-12-20':['beat']}}}};
  const thb=data.items.find(item=>item.name==='THB').id;
  const trk=data.items.find(item=>item.name==='TRK').id;
  for(let attempt=0;attempt<100;attempt++) {
    const lineup=SeminarProgram.randomLineup(data);
    const groups=Object.values(lineup);
    assert.equal(new Set(groups.flat()).size,20);
    assert.ok(groups.every(group=>!(group.includes(thb)&&group.includes(trk))));
    assert.ok(groups.flat().includes('extra'));
    assert.ok(Math.max(...groups.map(group=>group.length))-Math.min(...groups.map(group=>group.length))<=1);
  }
  const lineup=SeminarProgram.randomLineup(data);
  SeminarProgram.applyLineup(data,lineup,'request-1');
  assert.equal(data.seminar.teams.visionnaires.engineer,'Ingé');
  assert.deepEqual(data.seminar.teams.visionnaires.beats['2026-12-20'],['beat']);
  assert.deepEqual(data.seminar.previousLineup.groups.visionnaires,['extra']);
});

test('Une modification manuelle ne peut pas placer THB et TRK dans la même équipe', async () => {
  const row={revision:1,data:fullRoster()};
  const context={window:{},StudioProgram,SeminarProgram,readShared:async()=>structuredClone(row),
    requestShared:async(_query,options)=>{Object.assign(row,JSON.parse(options.body));return [structuredClone(row)]}};
  runInNewContext(readFileSync(require.resolve('../studio/editor.js'),'utf8'),context);
  const team=context.window.StudioTeam;
  const thb=row.data.items.find(item=>item.name==='THB').id;
  const trk=row.data.items.find(item=>item.name==='TRK').id;
  await team.changeSeminarArtist('visionnaires',thb,true);
  await assert.rejects(team.changeSeminarArtist('visionnaires',trk,true),{code:'seminar-incompatible'});
  await team.changeSeminarArtist('alchimistes',trk,true);
});

test('La première répartition est enregistrée une seule fois et conserve les changements concurrents', async () => {
  const row={revision:1,data:fullRoster()};
  row.data.items.push({id:'extra',type:'artist',name:'Didi B'});
  let writes=0;
  const context={window:{},StudioProgram,SeminarProgram,readShared:async()=>structuredClone(row),
    requestShared:async(_query,options)=>{
      writes++;
      if(writes===1) {
        row.data.seminar={teams:{visionnaires:{artists:['extra'],beatmaker:'A',beats:{'2026-12-20':['prod']}}}};
        row.revision++;return [];
      }
      Object.assign(row,JSON.parse(options.body));return [structuredClone(row)];
    }};
  runInNewContext(readFileSync(require.resolve('../studio/editor.js'),'utf8'),context);
  const team=context.window.StudioTeam;
  await team.initializeSeminarLineup();
  const initial=JSON.stringify(row.data.seminar.teams);
  assert.equal(row.data.seminar.teams.visionnaires.beatmaker,'A');
  assert.deepEqual(row.data.seminar.teams.visionnaires.beats['2026-12-20'],['prod']);
  assert.ok(Object.values(row.data.seminar.teams).some(group=>group.artists.includes('extra')));
  await team.initializeSeminarLineup();
  assert.equal(writes,2);
  assert.equal(JSON.stringify(row.data.seminar.teams),initial);
  await team.saveSeminarStaff('staff-3','Nouveau beatmaker',false,{name:'',pending:false});
  assert.equal(row.data.seminar.staff['staff-3'].name,'Nouveau beatmaker');
  assert.deepEqual(SeminarProgram.projectSeminar(row.data).staff.slice(0,2).map(person=>[person.name,person.pending]),[['Shado Chris',false],['Daphé',true]]);
});

test('La radio et les trajets rendent l’artiste indisponible aux bons horaires', () => {
  const model = SeminarProgram.projectSeminar(board());
  assert.deepEqual(model.radio.krm.map(item=>[item.date,item.show,item.unavailableFrom,item.availableAfter,item.estimated]),[
    ['2026-12-21',1,'12 h 45','15 h 45',false],
    ['2026-12-22',4,'12 h 45','15 h 45',false]
  ]);
  assert.deepEqual(model.radio.remote,[]);
  assert.equal(model.radio.krm.some(item=>item.date==='2026-12-20'),false);
});

test('Les cinq équipes suivent les castings, y compris les artistes de plusieurs émissions', () => {
  const data=board();
  data.items.push({id:'thb',type:'artist',name:'THB'},{id:'trk',type:'artist',name:'TRK'},
    {id:'jess',type:'artist',name:'Bad Jess'},{id:'ameka',type:'artist',name:'Ameka Zrai'},
    {id:'d2r',type:'artist',name:'D2R'},{id:'ely',type:'artist',name:'Elyaquim'});
  data.shows[0].artist=['thb','krm'];
  data.shows[1].artist=['trk','ameka'];
  data.shows[2].artist=['jess','ameka'];
  data.shows[3].artist=['trk','ameka'];
  data.shows[4].artist=['trk','ameka'];
  data.seminar={teams:{visionnaires:{artists:['jess'],engineer:'Ingé',beats:{'2026-12-20':['beat-1']}}}};
  const model=SeminarProgram.projectSeminar(data);
  assert.deepEqual(new Set(model.teams[0].artistIds),new Set(['thb','krm','d2r','ely']));
  assert.deepEqual(model.teams[1].artistIds,['trk','ameka']);
  assert.deepEqual(model.teams[2].artistIds,['jess','ameka']);
  assert.deepEqual(model.teams[3].artistIds,['trk','ameka']);
  assert.deepEqual(model.teams[4].artistIds,['trk','ameka']);
  assert.equal(model.teams[0].engineer,'Ingé');
  assert.deepEqual(model.teams[0].beats['2026-12-20'],['beat-1']);
});

test('D2R et Elyaquim rejoignent le groupe 1 avec leur passage à la première émission', () => {
  const data=board();
  data.items.push({id:'d2r',type:'artist',name:'D2R'},{id:'ely',type:'artist',name:'Elyaquim'});
  data.seminar={teams:{visionnaires:{artists:['krm']}}};
  const model=SeminarProgram.projectSeminar(data);
  assert.deepEqual(new Set(model.teams[0].artistIds),new Set(['krm','d2r','ely']));
  for (const id of ['d2r','ely']) {
    assert.deepEqual(model.radio[id].map(item=>[item.date,item.show,item.unavailableFrom,item.availableAfter]),
      [['2026-12-21',1,'12 h 45','15 h 45']]);
  }
  assert.deepEqual(data.shows[0].artist,['krm']);

  data.shows[1].artist.push('d2r');
  const shared=SeminarProgram.projectSeminar(data);
  assert.equal(shared.teams[0].artistIds.includes('d2r'),true);
  assert.equal(shared.teams[1].artistIds.includes('d2r'),true);
  assert.equal(shared.radio.d2r[0].show,1);
});

test('Une affectation proposée peut être retirée ou déplacée sans réapparaître', async () => {
  const row={revision:1,data:board()};
  row.data.items.push({id:'d2r',type:'artist',name:'D2R'});
  const context={window:{},StudioProgram,SeminarProgram,readShared:async()=>structuredClone(row),
    requestShared:async(_query,options)=>{Object.assign(row,JSON.parse(options.body));return [structuredClone(row)]}};
  runInNewContext(readFileSync(require.resolve('../studio/editor.js'),'utf8'),context);
  const team=context.window.StudioTeam;
  await team.changeSeminarArtist('visionnaires','d2r',false);
  assert.equal(SeminarProgram.projectSeminar(row.data).teams[0].artistIds.includes('d2r'),false);
  await team.changeSeminarArtist('alchimistes','d2r',true);
  let model=SeminarProgram.projectSeminar(row.data);
  assert.equal(model.teams[1].artistIds.includes('d2r'),true);
  assert.equal(model.teams[0].artistIds.includes('d2r'),false);
  await team.changeSeminarArtist('alchimistes','d2r',false);
  model=SeminarProgram.projectSeminar(row.data);
  assert.equal(model.teams.some(group=>group.artistIds.includes('d2r')),false);
  await team.changeSeminarArtist('visionnaires','d2r',true);
  assert.equal(SeminarProgram.projectSeminar(row.data).teams[0].artistIds.includes('d2r'),true);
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
  await team.changeSeminarArtist('alchimistes','krm',true);
  assert.equal(SeminarProgram.projectSeminar(row.data).teams[1].artistIds.includes('krm'),true);
  await team.saveSeminarRole('visionnaires','engineer','Camille','');
  await assert.rejects(team.saveSeminarRole('visionnaires','engineer','Autre',''),{code:'seminar-conflict'});
  await team.changeSeminarBeat('2026-12-20','visionnaires','beat-1',true);
  assert.deepEqual(row.data.seminar.teams.visionnaires.beats['2026-12-20'],['beat-2','beat-1']);
  assert.equal(row.data.seminar.teams.visionnaires.engineer,'Camille');
  assert.equal(row.data.studioSchedule.transferMinutes,35);
  assert.deepEqual(row.data.shows[0].artist,['krm']);
});
