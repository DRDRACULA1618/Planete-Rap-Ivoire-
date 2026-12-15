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

test('Trois journées et cinq studios', () => {
  const model = SeminarProgram.projectSeminar(board());
  assert.deepEqual(model.days.map(day=>day.date),['2026-12-20','2026-12-21','2026-12-22']);
  assert.equal(model.teams.length,5);
  assert.equal(model.teams[1].room,'Grand studio');
  assert.equal(model.teams.filter(team=>team.kind === 'Cabine voix').length,2);
  assert.equal(model.teams.filter(team=>team.kind === 'Micro voix apporté').length,2);
  assert.equal(model.staff.length,5);
  assert.deepEqual(model.staff.slice(0,3).map(person=>[person.name,person.pending]),[['Shado Chris',false],['Dr Dracula',false],['Daphé',true]]);
  assert.equal(model.staff.filter(person=>!person.name).length,2);
  assert.equal(model.days[2].steps[0].time,'17 h – minuit');
  for (const day of model.days) {
    assert.ok(day.steps.length > 0);
    assert.equal(day.steps.at(-1).time,'17 h – minuit');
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
  await team.saveSeminarStaff('staff-4','Nouveau beatmaker',false,{name:'',pending:false});
  assert.equal(row.data.seminar.staff['staff-4'].name,'Nouveau beatmaker');
  assert.deepEqual(SeminarProgram.projectSeminar(row.data).staff.slice(0,3).map(person=>[person.name,person.pending]),[['Shado Chris',false],['Dr Dracula',false],['Daphé',true]]);
});

test('La radio et les trajets rendent l’artiste indisponible aux bons horaires', () => {
  const model = SeminarProgram.projectSeminar(board());
  assert.deepEqual(model.radio.krm.map(item=>[item.date,item.show,item.unavailableFrom,item.availableAfter,item.estimated]),[
    ['2026-12-21',1,'12 h 45','15 h 45',false],
    ['2026-12-22',4,'12 h 45','15 h 45',false]
  ]);
  assert.deepEqual(model.radio.remote.map(item=>[item.date,item.show,item.unavailableFrom,item.availableAfter,item.mode]),
    [['2026-12-21',2,'15 h 00','16 h 00','Visio']]);
  assert.equal(model.radio.krm.some(item=>item.date==='2026-12-20'),false);
});

test('Un crédit en performance sans présence confirmée reste à vérifier', () => {
  const data=board();
  data.shows[3].artist=[];
  data.shows[3].track=[{name:'AKWABA · TRK x KRM',kind:'pbo'}];
  const model=SeminarProgram.projectSeminar(data);
  assert.deepEqual(model.possibleRadio.krm,[{date:'2026-12-22',show:4}]);
  assert.equal(model.radio.krm.some(item=>item.date==='2026-12-22'),false);
});

test('Les rendez-vous du mardi contrôlent les horaires, la radio et les doubles réservations', async () => {
  const row={revision:1,data:board()};
  row.data.items.push({id:'a',type:'artist',name:'Artist A'},{id:'b',type:'artist',name:'Artist B'},
    {id:'thb',type:'artist',name:'THB'},{id:'trk',type:'artist',name:'TRK'});
  const context={window:{},StudioProgram,SeminarProgram,readShared:async()=>structuredClone(row),
    requestShared:async(_query,options)=>{Object.assign(row,JSON.parse(options.body));return [structuredClone(row)]}};
  runInNewContext(readFileSync(require.resolve('../studio/editor.js'),'utf8'),context);
  const team=context.window.StudioTeam;
  const first={id:'rdv-001',date:'2026-12-22',roomId:'visionnaires',start:'17:00',end:'18:30',artistIds:['a']};
  await team.createSeminarAppointment(first);
  await team.joinSeminarAppointment('rdv-001','b');
  await team.changeAppointmentBeat('rdv-001','beat-1',true);
  let model=SeminarProgram.projectSeminar(row.data);
  assert.deepEqual(model.appointments[0].artistIds,['a','b']);
  assert.deepEqual(model.appointments[0].beatIds,['beat-1']);
  await assert.rejects(team.createSeminarAppointment({...first,id:'rdv-002',artistIds:['thb']}),{code:'seminar-appointment'});
  await assert.rejects(team.createSeminarAppointment({...first,id:'rdv-003',roomId:'alchimistes',artistIds:['b']}),{code:'seminar-appointment'});
  await assert.rejects(team.createSeminarAppointment({...first,id:'rdv-004',roomId:'alchimistes',start:'14:00',end:'15:30',artistIds:['krm']}),{code:'seminar-appointment'});
  await assert.rejects(team.createSeminarAppointment({...first,id:'rdv-005',roomId:'alchimistes',artistIds:['thb','trk']}),{code:'seminar-appointment'});
  await assert.rejects(team.createSeminarAppointment({...first,id:'rdv-006',roomId:'alchimistes',end:'18:00',artistIds:['thb']}),{code:'seminar-appointment'});
  const free=SeminarProgram.assessAppointment(row.data,{...first,id:'rdv-007',roomId:'alchimistes',start:'18:30',end:'20:00',artistIds:['thb']});
  assert.equal(free.errors.length,0);
  await assert.rejects(team.deleteSeminarAppointment('rdv-001',first),{code:'seminar-conflict'});
  await team.deleteSeminarAppointment('rdv-001',model.appointments[0]);
  model=SeminarProgram.projectSeminar(row.data);
  assert.equal(model.appointments.length,0);
});

test('Une réservation concurrente est revérifiée sans écraser le rendez-vous déjà créé', async () => {
  const row={revision:1,data:board()};
  row.data.items.push({id:'a',type:'artist',name:'Artist A'},{id:'b',type:'artist',name:'Artist B'});
  const context={window:{},StudioProgram,SeminarProgram,readShared:async()=>structuredClone(row),
    requestShared:async(_query,options)=>{
      if (row.revision===1) {
        row.data.seminar={appointments:[{id:'rdv-other',date:'2026-12-22',roomId:'visionnaires',
          start:'17:00',end:'18:30',artistIds:['b'],beatIds:[]}]};
        row.revision++;return [];
      }
      Object.assign(row,JSON.parse(options.body));return [structuredClone(row)];
    }};
  runInNewContext(readFileSync(require.resolve('../studio/editor.js'),'utf8'),context);
  await assert.rejects(context.window.StudioTeam.createSeminarAppointment({id:'rdv-user',date:'2026-12-22',
    roomId:'visionnaires',start:'17:00',end:'18:30',artistIds:['a']}),{code:'seminar-appointment'});
  assert.equal(row.data.seminar.appointments.length,1);
  assert.equal(row.data.seminar.appointments[0].id,'rdv-other');
});

test('Une participation à distance rend l’artiste indisponible pendant son émission', () => {
  const data=board();
  data.shows[4].free.push({name:'Distant',artistId:'remote',mode:'Visio'});
  const early={id:'rdv-visio',date:'2026-12-22',roomId:'visionnaires',start:'14:00',end:'15:30',artistIds:['remote']};
  assert.match(SeminarProgram.assessAppointment(data,early).errors.join(' '),/émission 5/);
  assert.equal(SeminarProgram.assessAppointment(data,{...early,start:'17:00',end:'18:30'}).errors.length,0);
});

test('Chaque artiste rejoint le groupe de sa première émission', () => {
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
  assert.deepEqual(model.teams[2].artistIds,['jess']);
  assert.deepEqual(model.teams[3].artistIds,[]);
  assert.deepEqual(model.teams[4].artistIds,[]);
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
  assert.equal(shared.teams[1].artistIds.includes('d2r'),false);
  assert.equal(shared.radio.d2r[0].show,1);
});

test('Une affectation peut être retirée, déplacée et rétablie', async () => {
  const row={revision:1,data:board()};
  row.data.items.push({id:'d2r',type:'artist',name:'D2R'});
  const context={window:{},StudioProgram,SeminarProgram,readShared:async()=>structuredClone(row),
    requestShared:async(_query,options)=>{Object.assign(row,JSON.parse(options.body));return [structuredClone(row)]}};
  runInNewContext(readFileSync(require.resolve('../studio/editor.js'),'utf8'),context);
  const team=context.window.StudioTeam;
  await team.changeSeminarArtist('visionnaires','d2r',false);
  assert.equal(SeminarProgram.projectSeminar(row.data).teams[0].artistIds.includes('d2r'),false);
  await team.changeSeminarArtist('alchimistes','d2r',true);
  assert.equal(SeminarProgram.projectSeminar(row.data).teams[1].artistIds.includes('d2r'),true);
  await team.changeSeminarArtist('alchimistes','d2r',false);
  await team.changeSeminarArtist('visionnaires','d2r',true);
  assert.equal(SeminarProgram.projectSeminar(row.data).teams[0].artistIds.includes('d2r'),true);
});

test('Rbib, OG Mahilet, TRK et Zeinab conservent le groupe de leur première émission', () => {
  const data=board();
  data.items.push(...['Rbib','OG Mahilet','TRK','Zeinab'].map(name=>({id:name,type:'artist',name})));
  data.shows[0].artist.push('Rbib','OG Mahilet');
  data.shows[1].artist.push('TRK','OG Mahilet');
  data.shows[2].artist.push('Zeinab','Rbib');
  data.shows[3].artist.push('OG Mahilet','TRK','Zeinab');
  data.shows[4].artist.push('TRK');
  data.seminar={castAdjustments:{eclaireurs:{added:['OG Mahilet','TRK','Zeinab']}}};
  const model=SeminarProgram.projectSeminar(data);
  for (const [name,index] of [['Rbib',0],['OG Mahilet',0],['TRK',1],['Zeinab',2]]) {
    assert.deepEqual(model.teams.flatMap((team,i)=>team.artistIds.includes(name)?[i]:[]),[index]);
  }
  assert.equal(model.radio['OG Mahilet'].length,3);
});

test('Les rôles, équipes et prods sont enregistrés sans écraser les autres données', async () => {
  const row = {revision:1,data:board()};
  row.data.studioSchedule = {transferMinutes:35};
  row.data.items.push({id:'new',type:'artist',name:'Nouvel artiste'});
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
  await team.changeSeminarArtist('alchimistes','new',true);
  assert.equal(SeminarProgram.projectSeminar(row.data).teams[1].artistIds.includes('new'),true);
  await team.saveSeminarRole('visionnaires','engineer','Camille','');
  await assert.rejects(team.saveSeminarRole('visionnaires','engineer','Autre',''),{code:'seminar-conflict'});
  await team.changeSeminarBeat('2026-12-20','visionnaires','beat-1',true);
  assert.deepEqual(row.data.seminar.teams.visionnaires.beats['2026-12-20'],['beat-2','beat-1']);
  assert.equal(row.data.seminar.teams.visionnaires.engineer,'Camille');
  assert.equal(row.data.studioSchedule.transferMinutes,35);
  assert.deepEqual(row.data.shows[0].artist,['krm']);
});

