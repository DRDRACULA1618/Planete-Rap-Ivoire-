'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),{readFileSync}=require('node:fs'),{runInNewContext}=require('node:vm');
const StudioProgram=require('../studio-program.js'),SeminarProgram=require('../seminar-program.js');
function board(){
 const names=['THB','Rbib','KRM','Lamine Lossa','Hoodbaby','OG Mahilet','Big Chekete','D2R','Elyaquim','Ameka Zrai','L’Oiseau Rare','TRK','Sindika','Dre A','Arii','Bad Jess','Zeinab','Noj','Black Kent','Toumalewe','PurppX','Didi B','Shado Chris','MD'];
 const items=names.map(name=>({id:name,type:'artist',name}));const shows=Array.from({length:5},()=>({artist:[],track:[],free:[],beat:[]}));
 shows[0].artist=['THB','Rbib','KRM','Lamine Lossa','Hoodbaby','OG Mahilet','Big Chekete'];
 shows[1].artist=['Ameka Zrai','L’Oiseau Rare','OG Mahilet','TRK','Sindika','Hoodbaby'];
 shows[2].artist=['Dre A','Ameka Zrai','Arii','Bad Jess','Zeinab','Rbib','Noj','Shado Chris','Black Kent','D2R','Elyaquim'];
 shows[3].artist=['TRK','L’Oiseau Rare','OG Mahilet','Toumalewe','Sindika','Ameka Zrai'];
 shows[4].artist=['Sindika','Ameka Zrai','TRK','PurppX','Didi B','Shado Chris','MD'];
 return {items,shows};
}
test('les cinq studios suivent les captures sans doublons et gardent D2R et Elyaquim dans le premier',()=>{
 const b=board();b.seminar={artistGroupOverrides:{'D2R':'visionnaires','Elyaquim':'visionnaires'}};
 const m=SeminarProgram.projectSeminar(b);
 assert.deepEqual(m.teams.map(g=>g.artistIds),[
  ['THB','Rbib','KRM','Lamine Lossa','Hoodbaby','OG Mahilet','Big Chekete','D2R','Elyaquim'],
  ['Ameka Zrai','L’Oiseau Rare','TRK','Sindika'],['Dre A','Arii','Bad Jess','Zeinab'],['Toumalewe'],['PurppX','Didi B','Shado Chris','MD']]);
 assert.equal(m.teams[1].room,'Grand studio');assert.equal(m.teams[4].beatmaker,'Shado Chris');
 assert.ok(m.days.every(d=>d.steps[0].time==='17 h – minuit'));
});
test('un rendez-vous de 22 h 30 à minuit est accepté et les chevauchements restent interdits',()=>{
 const data=board(),base={date:'2026-12-22',roomId:'visionnaires',start:'22:30',end:'00:00',artistIds:['THB']};
 assert.deepEqual(SeminarProgram.assessAppointment(data,base).errors,[]);
 assert.ok(SeminarProgram.assessAppointment(data,{...base,start:'16:00',end:'17:30'}).errors.some(x=>x.includes('17 h')));
 data.seminar={appointments:[{id:'occupied',...base}]};
 assert.ok(SeminarProgram.assessAppointment(data,{...base,start:'22:00',end:'23:30'}).errors.some(x=>x.includes('déjà réservé')));
 const m=SeminarProgram.projectSeminar(data);assert.equal(m.appointments[0].end,'00:00');
});
test('déplacer un artiste reste unique et bloque THB avec TRK',async()=>{
 const row={revision:1,data:board()};const context={window:{},StudioProgram,SeminarProgram,readShared:async()=>structuredClone(row),requestShared:async(_q,o)=>{Object.assign(row,JSON.parse(o.body));return [structuredClone(row)]}};
 runInNewContext(readFileSync(require.resolve('../studio/editor.js'),'utf8'),context);
 const editor=context.window.StudioTeam;
 await editor.moveSeminarArtist('architectes','constellations','Arii');
 let m=SeminarProgram.projectSeminar(row.data);
 assert.ok(!m.teams[2].artistIds.includes('Arii'));assert.ok(m.teams[4].artistIds.includes('Arii'));
 assert.equal(m.teams.filter(g=>g.artistIds.includes('Arii')).length,1);
 await assert.rejects(editor.moveSeminarArtist('visionnaires','alchimistes','THB'),{code:'seminar-incompatible'});
 await editor.changeSeminarArtist('constellations','Arii',false);
 assert.equal(SeminarProgram.projectSeminar(row.data).teams.some(g=>g.artistIds.includes('Arii')),false);
 await editor.changeSeminarArtist('architectes','Arii',true);
 assert.ok(SeminarProgram.projectSeminar(row.data).teams[2].artistIds.includes('Arii'));
});
