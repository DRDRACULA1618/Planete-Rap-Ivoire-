'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {runInNewContext} = require('node:vm');
const SeminarProgram = require('../seminar-program.js');

class Element {
  constructor(tag) {
    this.tagName=tag.toUpperCase();this.children=[];this.dataset={};this.attrs={};this.events={};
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
  assert.equal(elements['program-days'].children[0].open,true);
  assert.equal(elements['program-days'].children[1].open,false);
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
  const daphe=elements.staffing.querySelectorAll('.staff-card')[1];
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

test('D2R et Elyaquim apparaissent dans le groupe 1 avec leur contrainte radio du lundi', async()=>{
  const board={items:[{id:'d2r',type:'artist',name:'D2R'},{id:'ely',type:'artist',name:'Elyaquim'}],
    shows:Array.from({length:5},()=>({artist:[],track:[],free:[]}))};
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
    assert.match(conflict.textContent,/émission 1/);
    assert.match(conflict.textContent,/15 h 45/);
  }
  assert.equal(group.querySelectorAll('.radio-conflict').length,2);
});

test('Un artiste commun à plusieurs émissions apparaît dans chaque groupe avec une alerte de rotation', async()=>{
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
  assert.equal(teams[2].querySelector('.member').querySelector('strong').textContent,'Artiste commun');
  assert.match(teams[0].querySelector('.multi-group').textContent,/Les Girls.*roulement/);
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
