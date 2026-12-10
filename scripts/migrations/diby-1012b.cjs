// Programme DIBY « New » du 10/12 au soir : mise à jour unique de la régie (drapeau dibyProgram1012b).
const fs=require('node:fs');
const {randomUUID}=require('node:crypto');
const html=fs.readFileSync('index.html','utf8');
const url=html.match(/const sharedUrl='([^']+)'/)[1];
const apikey=html.match(/const sharedKey='([^']+)'/)[1];
const blank=(name,duration,kind)=>({name,duration,id:randomUUID(),...(kind?{kind}:{}),masterDeposited:false,masterReceived:false});
function apply(board){
  if(board.dibyProgram1012b)return false;
  const [e1,e2,e3,e4,e5]=board.shows;
  const get=(s,id)=>s.track.find(t=>t.id===id);
  const set=(s,id,patch)=>{const t=get(s,id);if(t)Object.assign(t,patch);return t;};
  const drop=(s,ids)=>{s.track=s.track.filter(t=>!ids.includes(t.id));};
  const order=(s,ids)=>{const list=ids.map(id=>get(s,id)).filter(Boolean);s.track=[...list,...s.track.filter(t=>!list.includes(t))];};
  // Émission 1
  set(e1,'diby-1-2',{name:'DERNIER FLOW (exclu) · Hoodbaby'});
  set(e1,'diby-1-8',{name:'PHÉNOMÈNE · KRM'});
  // Émission 2
  const sante=get(e2,'diby-2-2'); if(sante)sante.kind='pbo';
  const best=e2.track.find(t=>t.id.startsWith('1eec8c33')); if(best)delete best.kind;
  const dado=e2.track.find(t=>t.id.startsWith('74aca66b')); if(dado)dado.name='TATINA · Ameka Zrai';
  set(e2,'diby-2-3',{name:'1 SON · L’Oiseau Rare'});
  const id2=p=>e2.track.find(t=>t.id.startsWith(p))?.id;
  order(e2,['diby-2-1',id2('1eec8c33'),id2('83e7622e'),'diby-2-8',id2('869f9a7c'),'diby-2-4',id2('74aca66b'),'diby-2-5','diby-2-6','diby-2-7',id2('eb873e5f'),'diby-2-9','diby-5-6','diby-2-2','diby-2-3']);
  // Émission 3
  const id3=p=>e3.track.find(t=>t.id.startsWith(p))?.id;
  drop(e3,['diby-3-6','diby-3-5',id3('db4110c6')]);
  set(e3,'diby-3-8',{name:'1 SON · Emmaa',duration:'À confirmer'});
  const solo=get(e3,id3('ac626aa4')); if(solo){solo.name='1 SON · Emmaa';solo.duration='À confirmer';}
  if(!e3.track.some(t=>/^1 SON · Emmaa x Ameka Zrai/.test(t.name)))e3.track.push(blank('1 SON · Emmaa x Ameka Zrai','À confirmer','pbo'));
  const millions=get(e3,id3('de6495e1')); if(millions)millions.duration='04:47';
  const duo=e3.track.find(t=>/^1 SON · Emmaa x Ameka Zrai/.test(t.name)).id;
  order(e3,['diby-3-2',id3('085c45ed'),id3('98a5dc84'),id3('75e3e934'),'diby-3-8','diby-3-1',duo,'diby-3-4',id3('09cca00b'),id3('ac626aa4'),'diby-3-3',id3('55be1ae2'),id3('15b4f574'),id3('de6495e1')]);
  e3.artist=e3.artist.filter(a=>a!=='roster-lejuiice');
  if(!board.items.some(i=>i.id==='roster-emmaa'))board.items.push({id:'roster-emmaa',type:'artist',name:'Emmaa',media:''});
  if(!e3.artist.includes('roster-emmaa'))e3.artist.push('roster-emmaa');
  // Émission 4
  const id4=p=>e4.track.find(t=>t.id.startsWith(p))?.id;
  set(e4,'diby-4-3',{name:'1 SON · L’Oiseau Rare'});
  set(e4,'diby-4-4',{name:'BUGATTI (exclu) · TRK',duration:'02:24'});
  set(e4,id4('8390a323'),{name:'FREESTYLE BOSS (exclu) · TRK',duration:'01:08'});
  set(e4,id4('8dab1593'),{name:'JE T’AIME · TRK',duration:'02:34'});
  drop(e4,[id4('6d670d2f'),id4('113dd710')]);
  // Émission 5
  const id5=p=>e5.track.find(t=>t.id.startsWith(p))?.id;
  set(e5,'diby-5-4',{name:'CONFRÉRIE · Sindika x Ameka Zrai'});
  set(e5,id5('cf3b8a3e'),{duration:'03:10'});
  set(e5,id5('018705aa'),{name:'PICOLO · Sindika x Didi B'});
  drop(e5,[id5('872abe34'),id5('bc04633d'),'pbo-purple-pix']);
  e5.free=(e5.free||[]).filter(f=>!(f.sound&&f.sound.id==='pbo-purple-pix'));
  board.dibyProgram1012b=1;
  return true;
}
async function update(){
  for(let attempt=0;attempt<5;attempt++){
    const read=await fetch(url+'&select=revision,data',{headers:{apikey}});
    if(!read.ok)throw Error('Lecture refusée '+read.status);
    const [row]=await read.json();
    if(!apply(row.data)){console.log('Déjà appliqué');return;}
    const write=await fetch(url+'&revision=eq.'+row.revision+'&select=revision',{method:'PATCH',headers:{apikey,'Content-Type':'application/json',Prefer:'return=representation'},body:JSON.stringify({revision:row.revision+1,data:row.data})});
    if(!write.ok)throw Error('Écriture refusée '+write.status);
    if((await write.json()).length){console.log('Programme New du 10/12 appliqué');return;}
  }
  throw Error('Révisions concurrentes');
}
if(require.main===module)update().catch(e=>{console.error(e.message);process.exitCode=1});
module.exports={apply};
