'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const vm = require('node:vm');
const {buildReader} = require('../scripts/build-reader.cjs');

test('La radio suit les masters ordonnés et ne répète pas un freestyle lié à un titre', () => {
  const html = readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
  const code = html.slice(html.indexOf('function masterItem('),html.indexOf('function showRadio('));
  const state = {recurring:'Ouverture',recurringMaster:{url:'https://example.test/open.mp3'},
    items:[{id:'beat',type:'beat',media:'https://example.test/beat.mp3'}],
    shows:[{track:[{id:'a',name:'Premier',master:{url:'https://example.test/a.mp3'}},
      {id:'b',name:'Deuxième',kind:'pbo',master:{url:'https://example.test/b.mp3'}},
      {id:'missing',name:'Pas encore reçu'}],
      free:[{name:'Artiste 1',sound:{type:'track',id:'b'}},
        {id:'free',name:'Artiste 2',sound:{type:'beat',id:'beat'}}]}]};
  const playlist = vm.runInNewContext(code+'\nmasterPlaylist(0)',{state});
  assert.deepEqual(Array.from(playlist,item => item.name),[
    'Ouverture','Premier','Deuxième','Freestyle · Artiste 2 (instrumentale)'
  ]);
  const reader = buildReader(html);
  assert.match(reader,/function showRadio\(show,index\)/);
  assert.match(reader,/function syncShowRadios\(\)/);
});
