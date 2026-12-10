'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {runInNewContext} = require('node:vm');
const SeminarProgram = require('../seminar-program.js');

class Element {
  constructor(tag) {
    this.tagName=tag.toUpperCase();this.children=[];this.dataset={};this.attrs={};this.events={};
    this.className='';this.classList={add(){},remove(){}};this.currentTime=0;this.paused=true;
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
    if(selector==='audio')return nodes.filter(node=>node.tagName==='AUDIO');
    if(selector.startsWith('.'))return nodes.filter(node=>node.className.split(' ').includes(selector.slice(1)));
    return [];
  }
  querySelector(selector){return this.querySelectorAll(selector)[0] || null}
  play(){this.paused=false;this.fire('play');return Promise.resolve()}
  pause(){this.paused=true}
}

test('Le séminaire affiche cinq équipes et dépose une prod sur la journée choisie', async()=>{
  const board={items:[{id:'art',type:'artist',name:'KRM'},
    {id:'b1',type:'beat',name:'Prod test',media:'https://example.test/one.mp3'}],
    shows:Array.from({length:5},()=>({artist:[],track:[],free:[]}))};
  const elements=Object.fromEntries(['days','timeline','teams','catalog','status'].map(id=>[id,new Element('div')]));
  let saved;
  const team={load:async()=>({seminar:SeminarProgram.projectSeminar(board)}),
    changeSeminarBeat:async(date,group,id,add)=>{
      saved={date,group,id,add};board.seminar={teams:{[group]:{beats:{[date]:[id]}}}};
      return {seminar:SeminarProgram.projectSeminar(board)};
    }};
  const document={hidden:false,getElementById:id=>elements[id],createElement:tag=>new Element(tag),
    addEventListener(){},querySelectorAll(){return []}};
  runInNewContext(readFileSync(require.resolve('../seminaire/page.js'),'utf8'),{
    window:{StudioTeam:team,addEventListener(){}},document,setInterval(){},console
  });
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(elements.days.children.length,3);
  assert.equal(elements.teams.children.length,5);
  assert.equal(elements.catalog.querySelectorAll('.prod').length,1);
  const transfer={types:['application/x-planete-rap-prod-seminaire'],setData(){}};
  elements.catalog.querySelector('.prod').fire('dragstart',{dataTransfer:transfer});
  elements.teams.children[0].querySelector('.drop').fire('drop',{dataTransfer:transfer,preventDefault(){}});
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(saved,{date:'2026-12-20',group:'visionnaires',id:'b1',add:true});
  assert.equal(elements.teams.children[0].querySelectorAll('audio').length,1);
});
