'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {runInNewContext} = require('node:vm');
const SeminarProgram = require('../seminar-program.js');
const StudioProgram = require('../studio-program.js');

class Element {
  constructor(tag) {
    this.tagName=tag.toUpperCase();this.children=[];this.style={};this.dataset={};this.attrs={};this.events={};
    this.className='';this.classList={add:(name)=>{this.className+=' '+name},
      remove:(name)=>{this.className=this.className.split(' ').filter(item=>item!==name).join(' ')},
      toggle:(name,on)=>{this.classList.remove(name);if(on)this.classList.add(name)}};this.currentTime=0;this.paused=true;
  }
  append(...nodes){this.children.push(...nodes)}
  replaceChildren(...nodes){this.children=nodes}
  setAttribute(key,value){this.attrs[key]=String(value)}
  getAttribute(key){return this.attrs[key] || null}
  set src(value){this.attrs.src=value}
  addEventListener(name,handler){(this.events[name] ??= []).push(handler)}
  fire(name,event={}){for(const handler of this.events[name] || []) handler(event)}
  querySelectorAll(selector){
    const nodes=this.children.filter(child=>child instanceof Element).flatMap(child=>[child,...child.querySelectorAll('*')]);
    if(selector==='*')return nodes;
    if(/^[a-z]+$/i.test(selector))return nodes.filter(node=>node.tagName===selector.toUpperCase());
    if(selector.startsWith('.'))return nodes.filter(node=>node.className.split(' ').includes(selector.slice(1)));
    return [];
  }
  querySelector(selector){return this.querySelectorAll(selector)[0] || null}
  play(){this.paused=false;this.fire('play');return Promise.resolve()}
  pause(){this.paused=true}
}

test('Le séminaire affiche cinq équipes et dépose une prod sur la journée choisie', async()=>{
  const board={items:[{id:'art',type:'artist',name:'KRM'},
    {id:'b1',type:'beat',name:'Prod test',media:'https://example.test/one.mp3'},
    {id:'b2',type:'beat',name:'Prod suivante',media:'https://example.test/two.mp3'}],
    shows:Array.from({length:5},()=>({artist:[],track:[],free:[]}))};
  const elements=Object.fromEntries(['days','program-days','catalog','status','staffing'].map(id=>[id,new Element('div')]));
  let saved;
  const team={load:async()=>({seminar:SeminarProgram.projectSeminar(board)}),
    initializeSeminarLineup:async()=>({seminar:SeminarProgram.projectSeminar(board)}),
    changeSeminarBeat:async(date,group,id,add)=>{
      saved={date,group,id,add};board.seminar ??= {teams:{}};
      const team=board.seminar.teams[group] ??= {beats:{}};
      const ids=team.beats[date] ??= [];if(add)ids.push(id);
      return {seminar:SeminarProgram.projectSeminar(board)};
    }};
  const document={hidden:false,getElementById:id=>elements[id],createElement:tag=>new Element(tag),
    addEventListener(){},querySelectorAll(){return []}};
  const context={window:{StudioTeam:team,addEventListener(){}},document,setInterval(){},console};
  runInNewContext(readFileSync(require.resolve('../studio/library-player.js'),'utf8'),context);
  runInNewContext(readFileSync(require.resolve('../seminaire/page.js'),'utf8'),context);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(elements.days.children.length,2);
  assert.equal(elements['program-days'].querySelectorAll('.day-accordion').length,3);
  assert.equal(elements['program-days'].querySelectorAll('.team').length,15);
  assert.equal(elements['program-days'].children[0].open,false);
  assert.equal(elements['program-days'].children[1].open,false);
  assert.equal(elements['program-days'].children[2].open,true);
  const mondayShows=elements['program-days'].children[1].querySelectorAll('.broadcast-card');
  assert.deepEqual(mondayShows.map(card=>card.querySelector('span').textContent),['14 h 00 – 15 h 00','15 h 00 – 16 h 00','16 h 00 – 17 h 00']);
  assert.equal(mondayShows[1].querySelector('small').textContent,'Convocation à confirmer');
  const tuesdayShows=elements['program-days'].children[2].querySelectorAll('.broadcast-card');
  assert.deepEqual(tuesdayShows.map(card=>card.querySelector('span').textContent),['14 h 00 – 15 h 00','15 h 00 – 16 h 00']);
  elements.days.children[0].fire('click');
  assert.ok(elements['program-days'].children.every(day=>day.open));
  elements.days.children[1].fire('click');
  assert.ok(elements['program-days'].children.every(day=>!day.open));
  assert.equal(elements.catalog.querySelectorAll('.prod').length,2);
  assert.equal(elements.staffing.querySelectorAll('.staff-card').length,5);
  const daphe=elements.staffing.querySelectorAll('.staff-card')[2];
  assert.match(daphe.className,/pending/);
  assert.equal(daphe.querySelector('input').value,'Daphé');
  assert.equal(daphe.querySelector('.staff-badge').textContent,'À confirmer');
  const pack=elements.catalog.querySelector('.catalog-accordion');
  assert.equal(pack.open,true);pack.open=false;pack.fire('toggle');
  pack.open=true;pack.fire('toggle');
  const preview=elements.catalog.querySelector('.catalog-play');
  preview.fire('click',{stopPropagation(){}});
  assert.equal(elements.catalog.querySelectorAll('audio')[0].paused,false);
  elements.catalog.querySelector('.library-player').children.at(-1).fire('click');
  assert.match(elements.catalog.querySelector('.library-player-caption').textContent,/Prod suivante/);
  const transfer={types:['application/x-planete-rap-prod-seminaire'],setData(){}};
  elements.catalog.querySelector('.prod').fire('dragstart',{dataTransfer:transfer});
  elements['program-days'].children[0].querySelector('.team').querySelector('.drop').fire('drop',{dataTransfer:transfer,preventDefault(){}});
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(saved,{date:'2026-12-20',group:'visionnaires',id:'b1',add:true});
  assert.equal(elements['program-days'].children[0].querySelectorAll('audio').length,5);
  assert.match(elements['program-days'].children[0].querySelector('.player').querySelector('p')?.textContent || '',/Prod test/);
  const folded=elements.catalog.querySelector('.catalog-accordion');folded.open=false;folded.fire('toggle');
  const session=elements['program-days'].children[0].querySelector('.team').querySelector('.session');
  session.querySelector('select').value='b2';session.querySelector('.assign').querySelector('button').fire('click');
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(elements.catalog.querySelector('.catalog-accordion').open,false);
  const player=elements['program-days'].children[0].querySelector('.player');
  player.children.at(-1).fire('click');
  assert.match(player.querySelector('p').textContent,/Prod suivante/);
});

test('D2R et Elyaquim apparaissent dans le groupe 1 avec leur contrainte radio de l’émission 3', async()=>{
  const board={items:[{id:'d2r',type:'artist',name:'D2R'},{id:'ely',type:'artist',name:'Elyaquim'}],
    shows:Array.from({length:5},(_,i)=>({artist:i===2?['d2r','ely']:[],track:[],free:[]})),
    seminar:{artistGroupOverrides:{d2r:'visionnaires',ely:'visionnaires'}}};
  const elements=Object.fromEntries(['days','program-days','catalog','status','staffing'].map(id=>[id,new Element('div')]));
  const team={load:async()=>({seminar:SeminarProgram.projectSeminar(board)}),
    initializeSeminarLineup:async()=>({seminar:SeminarProgram.projectSeminar(board)})};
  const document={hidden:false,getElementById:id=>elements[id],createElement:tag=>new Element(tag),
    addEventListener(){},querySelectorAll(){return []}};
  const context={window:{StudioTeam:team,addEventListener(){}},document,setInterval(){},console};
  runInNewContext(readFileSync(require.resolve('../studio/library-player.js'),'utf8'),context);
  runInNewContext(readFileSync(require.resolve('../seminaire/page.js'),'utf8'),context);
  await new Promise(resolve=>setImmediate(resolve));
  const group=elements['program-days'].children[1].querySelector('.team');
  assert.deepEqual(group.querySelectorAll('.member').map(item=>item.querySelector('strong').textContent),['D2R','Elyaquim']);
  for (const conflict of group.querySelectorAll('.radio-conflict')) {
    assert.match(conflict.textContent,/émission 3/);
    assert.match(conflict.textContent,/16 h 00 – 17 h 00/);
  }
  assert.equal(group.querySelectorAll('.radio-conflict').length,2);
  assert.equal(group.querySelectorAll('.return-available').length,2);
  for (const available of group.querySelectorAll('.return-available')) assert.match(available.textContent,/17 h/);
});

test('Un artiste commun à plusieurs émissions reste dans le premier groupe', async()=>{
  const board={items:[{id:'common',type:'artist',name:'Artiste commun'}],
    shows:Array.from({length:5},()=>({artist:[],track:[],free:[]}))};
  board.shows[0].artist.push('common');board.shows[2].artist.push('common');
  const elements=Object.fromEntries(['days','program-days','catalog','status','staffing'].map(id=>[id,new Element('div')]));
  const team={load:async()=>({seminar:SeminarProgram.projectSeminar(board)})};
  const document={hidden:false,getElementById:id=>elements[id],createElement:tag=>new Element(tag),
    addEventListener(){},querySelectorAll(){return []}};
  const context={window:{StudioTeam:team,addEventListener(){}},document,setInterval(){},console};
  runInNewContext(readFileSync(require.resolve('../studio/library-player.js'),'utf8'),context);
  runInNewContext(readFileSync(require.resolve('../seminaire/page.js'),'utf8'),context);
  await new Promise(resolve=>setImmediate(resolve));
  const teams=elements['program-days'].children[0].querySelectorAll('.team');
  assert.equal(teams[0].querySelector('.member').querySelector('strong').textContent,'Artiste commun');
  assert.equal(teams[2].querySelector('.member'),null);
  assert.equal(teams[0].querySelector('.multi-group'),null);
  const monday=elements['program-days'].children[1].querySelectorAll('.team')[0];
  assert.match(monday.querySelector('.return-available').textContent,/17 h 45/);
  assert.match(monday.querySelector('.group-conflict').textContent,/17 h/);
});

test('Les groupes affichent tous les artistes sans objectif ou limite de nombre', async()=>{
  const artists=Array.from({length:10},(_,index)=>({id:'a'+index,type:'artist',name:'Artiste '+index}));
  const board={items:artists,shows:Array.from({length:5},()=>({artist:[],track:[],free:[]}))};
  board.shows[0].artist=artists.map(artist=>artist.id);
  const elements=Object.fromEntries(['days','program-days','catalog','status','staffing'].map(id=>[id,new Element('div')]));
  const team={load:async()=>({seminar:SeminarProgram.projectSeminar(board)})};
  const document={hidden:false,getElementById:id=>elements[id],createElement:tag=>new Element(tag),
    addEventListener(){},querySelectorAll(){return []}};
  const context={window:{StudioTeam:team,addEventListener(){}},document,setInterval(){},console};
  runInNewContext(readFileSync(require.resolve('../studio/library-player.js'),'utf8'),context);
  runInNewContext(readFileSync(require.resolve('../seminaire/page.js'),'utf8'),context);
  await new Promise(resolve=>setImmediate(resolve));
  const group=elements['program-days'].children[0].querySelector('.team');
  assert.equal(group.querySelectorAll('.member').length,10);
  assert.equal(group.querySelector('.group-count').textContent,'10 artistes');
  assert.doesNotMatch(group.querySelector('.group-count').className,/over/);
});

test('Mardi : artistes libres en tête, studios et rendez-vous avec invités et prods', async()=>{
  const board={items:[{id:'busy',type:'artist',name:'Artiste en radio'},
    {id:'a',type:'artist',name:'Artiste libre'},{id:'b',type:'artist',name:'Artiste invité'},
    {id:'c',type:'artist',name:'Artiste invité 2'},{id:'krm',type:'artist',name:'KRM'},
    {id:'fab',type:'artist',name:'Fababy'},{id:'beat',type:'beat',name:'Prod test',media:'https://example.test/prod.mp3'}],
    shows:Array.from({length:5},()=>({artist:[],track:[],free:[]})),
    seminar:{castAdjustments:{visionnaires:{added:['a','b','c']}},
      teams:{visionnaires:{beats:{'2026-12-22':['beat']}}}}};
  board.shows[0].artist=['busy','krm'];board.shows[4].artist=['busy'];
  board.shows[3].track=[{name:'AKWABA · TRK x KRM',kind:'pbo'}];
  const row={revision:1,data:board};
  const elements=Object.fromEntries(['days','program-days','catalog','status','staffing'].map(id=>[id,new Element('div')]));
  const document={hidden:false,getElementById:id=>elements[id],createElement:tag=>new Element(tag),
    addEventListener(){},querySelectorAll(){return []}};
  const context={window:{addEventListener(){}},document,setInterval(){},console,StudioProgram,SeminarProgram,
    readShared:async()=>structuredClone(row),
    requestShared:async(_query,options)=>{Object.assign(row,JSON.parse(options.body));return [structuredClone(row)]}};
  runInNewContext(readFileSync(require.resolve('../studio/editor.js'),'utf8'),context);
  runInNewContext(readFileSync(require.resolve('../studio/library-player.js'),'utf8'),context);
  runInNewContext(readFileSync(require.resolve('../seminaire/page.js'),'utf8'),context);
  await new Promise(resolve=>setImmediate(resolve));
  const mondayGroup=elements['program-days'].children[1].querySelector('.team');
  const members=mondayGroup.querySelectorAll('.member');
  assert.equal(members[0].querySelector('strong').textContent,'Artiste libre');
  assert.match(members[0].className,/available/);
  assert.equal(members.at(-1).querySelector('strong').textContent,'KRM');
  const tuesday=elements['program-days'].children[2];
  const free=tuesday.querySelectorAll('.available-chip').map(item=>item.textContent);
  assert.ok(free.includes('Artiste libre'));
  assert.ok(!free.includes('Artiste en radio'));
  assert.ok(!free.includes('KRM'));
  assert.ok(!free.includes('Fababy'));
  const rooms=tuesday.querySelectorAll('.studio-room');
  assert.deepEqual(rooms.map(room=>room.children.find(child=>child.tagName==='H3').textContent),
    ['Studio voix 1','Grand studio','Studio voix 2','Studio prod 1','Studio prod 2']);
  assert.match(rooms[0].querySelector('.player').querySelector('p').textContent,/Prod test/);
  const form=rooms[0].querySelector('.appointment-form');
  const selects=form.querySelectorAll('select');
  selects[1].value='a';selects[1].fire('change');selects[2].value='b';selects[2].fire('change');
  form.querySelector('button').fire('click');
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(row.data.seminar.appointments.length,1);
  assert.deepEqual(row.data.seminar.appointments[0].artistIds,['a','b']);
  assert.equal(row.data.seminar.appointments[0].start,'17:00');
  assert.equal(row.data.seminar.appointments[0].end,'18:30');
  let room=elements['program-days'].children[2].querySelector('.studio-room');
  assert.equal(room.querySelectorAll('.appointment').length,1);
  assert.equal(room.querySelector('.appointment').querySelectorAll('audio').length,1);
  const transfer={types:['application/x-planete-rap-prod-seminaire'],setData(){}};
  elements.catalog.querySelector('.prod').fire('dragstart',{dataTransfer:transfer});
  room.querySelector('.appointment').querySelector('.drop').fire('drop',{dataTransfer:transfer,preventDefault(){}});
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(row.data.seminar.appointments[0].beatIds,['beat']);
  room=elements['program-days'].children[2].querySelector('.studio-room');
  const join=room.querySelector('.appointment-join');
  join.querySelector('select').value='c';join.querySelector('select').fire('change');join.querySelector('button').fire('click');
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(row.data.seminar.appointments[0].artistIds,['a','b','c']);
});

test('La version de consultation affiche les rendez-vous sans commandes de modification', async()=>{
  const board={items:[{id:'a',type:'artist',name:'Artiste A'},{id:'beat',type:'beat',name:'Prod test',media:'https://example.test/beat.mp3'}],
    shows:Array.from({length:5},()=>({artist:[],track:[],free:[]})),
    seminar:{appointments:[{id:'rdv-read',date:'2026-12-22',roomId:'visionnaires',start:'17:00',end:'18:30',artistIds:['a'],beatIds:['beat']}]}};
  const elements=Object.fromEntries(['days','program-days','catalog','status','staffing'].map(id=>[id,new Element('div')]));
  const document={hidden:false,getElementById:id=>elements[id],createElement:tag=>new Element(tag),
    addEventListener(){},querySelectorAll(){return []}};
  const context={window:{StudioTeam:{load:async()=>({seminar:SeminarProgram.projectSeminar(board)})},addEventListener(){}},
    document,setInterval(){},console};
  runInNewContext(readFileSync(require.resolve('../studio/library-player.js'),'utf8'),context);
  runInNewContext(readFileSync(require.resolve('../seminaire/page.js'),'utf8'),context);
  await new Promise(resolve=>setImmediate(resolve));
  const room=elements['program-days'].children[2].querySelector('.studio-room');
  assert.equal(room.querySelectorAll('.appointment-form').length,0);
  assert.equal(room.querySelectorAll('.appointment').length,1);
  assert.equal(room.querySelector('.appointment').querySelectorAll('audio').length,1);
  assert.equal(room.querySelector('.appointment').querySelectorAll('.drop').length,0);
});

