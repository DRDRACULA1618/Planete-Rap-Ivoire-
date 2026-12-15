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
test('déplacement des artistes et signalement des arrivées après 17 h',async()=>{
 const board={items:[{id:'a',type:'artist',name:'Dre A'},{id:'b',type:'artist',name:'THB'},{id:'n',type:'artist',name:'Noj'}],shows:Array.from({length:5},()=>({artist:[],track:[],free:[],beat:[]}))};
 board.shows[0].artist=['b'];board.shows[2].artist=['a','n'];
 const elements=Object.fromEntries(['days','program-days','catalog','status','staffing'].map(id=>[id,new Element('div')]));
 let moved;
 const team={load:async()=>({seminar:SeminarProgram.projectSeminar(board)}),moveSeminarArtist:async(from,to,id)=>{moved={from,to,id};board.seminar={artistGroupOverrides:{[id]:to}};return {seminar:SeminarProgram.projectSeminar(board)}}};
 const document={hidden:false,getElementById:id=>elements[id],createElement:tag=>new Element(tag),addEventListener(){},querySelectorAll(){return []}};
 const context={window:{StudioTeam:team,addEventListener(){}},document,setInterval(){},console};
 runInNewContext(readFileSync(require.resolve('../studio/library-player.js'),'utf8'),context);
 runInNewContext(readFileSync(require.resolve('../seminaire/page.js'),'utf8'),context);
 await new Promise(resolve=>setImmediate(resolve));
 const monday=elements['program-days'].children[1];
 assert.ok(monday.querySelector('.conflict-summary').querySelectorAll('li').some(row=>/Dre A.*17 h 45/.test(row.textContent)));
 assert.ok(monday.querySelector('.conflict-summary').querySelectorAll('li').some(row=>/Casting radio sans groupe studio : Noj/.test(row.textContent))); 
 const groups=monday.querySelectorAll('.team');
 const from=groups[2].querySelector('.member');const drop=groups[4].querySelector('.artist-drop');
 const transfer={types:['application/x-planete-rap-artiste-seminaire'],setData(){}};
 from.fire('dragstart',{dataTransfer:transfer});drop.fire('drop',{dataTransfer:transfer,preventDefault(){}});
 await new Promise(resolve=>setImmediate(resolve));
 assert.deepEqual(moved,{from:'architectes',to:'constellations',id:'a'});
});
