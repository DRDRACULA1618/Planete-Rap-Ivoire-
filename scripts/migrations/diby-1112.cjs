// Programme DIBY du 11/12 (« 22 ») : mise à jour unique de la régie (drapeau dibyProgram1112).
const fs=require('node:fs');
const {randomUUID}=require('node:crypto');
const html=fs.readFileSync('index.html','utf8');
const url=html.match(/const sharedUrl='([^']+)'/)[1];
const apikey=html.match(/const sharedKey='([^']+)'/)[1];
const S='https://hgvwsbpkjqskhinjmgmf.supabase.co/storage/v1/object/public/instrus/';
const blank=(name,duration,kind)=>({name,duration,id:randomUUID(),...(kind?{kind}:{}),masterDeposited:false,masterReceived:false});
function apply(board){
  if(board.dibyProgram1112)return false;
  const [e1,e2,e3,e4,e5]=board.shows;
  const all=board.shows.flatMap(s=>s.track);
  const byId=id=>all.find(t=>t.id===id);
  const set=(id,patch)=>{const t=byId(id);if(t)Object.assign(t,patch);return t;};
  const reopen=t=>{if(t){t.masterReceived=false;t.masterDeposited=false;delete t.master;}return t;};
  const radio=t=>{if(t)delete t.kind;return t;};
  const pbo=t=>{if(t)t.kind='pbo';return t;};
  const build=(show,list)=>{show.track=list.filter(Boolean);};
  // Émission 1
  set('c7341d2c-b4cf-47e9-919b-21c0878c3538',{name:'MAYDAY · THB'});
  build(e1,[byId('diby-1-1'),byId('04bb2957-0556-41e4-9bca-2549ba2c97dc'),byId('diby-1-4'),byId('diby-1-5'),byId('49d9d8c8-7e66-460e-9d76-7841da6ec576'),
    byId('44e4b734-967d-4492-8b59-e00939d75746'),byId('c7341d2c-b4cf-47e9-919b-21c0878c3538'),byId('diby-1-3'),byId('e3ec5012-bcdd-4cff-abac-968a84bf88e7'),byId('diby-1-2'),byId('f1354857-b3c8-446d-a742-648cc259dbc4'),
    blank('EIGHTBOY 3 (exclu) · OG Mahilet','02:18','pbo'),byId('diby-1-8'),byId('diby-1-6'),byId('a4f42891-542d-4345-b32e-1d68ad58945f')]);
  // Émission 2
  const sante=radio(byId('diby-2-2'));
  const tatina=reopen(set('74aca66b-aba4-4039-b570-ad854a277a8a',{name:'TATINA (exclu) · Ameka Zrai',duration:'02:10'}));
  const tucibi={name:'TUCIBI · Hoodbaby x OG Mahilet',duration:'02:56',id:'diby-1-7',kind:'pbo',masterDeposited:true,masterReceived:true,master:{url:S+'130d171d-9cfc-4767-baeb-0e95142603d3.wav',fileName:'TUCIBI · Hoodbaby x OG Mahilet.wav'}};
  const boss2=pbo(byId('8390a323-6182-4748-ab47-7de5c6e5217b'));
  const merite=set('diby-2-3',{name:'MÉRITE · L’Oiseau Rare'});
  build(e2,[byId('diby-2-1'),sante,byId('83e7622e-a583-474a-8077-7a76df8e4216'),byId('diby-2-8'),byId('869f9a7c-55be-4821-bfc8-3071d35d3243'),
    tatina,blank('O CHAUD · Ameka Zrai x Carty','02:25','pbo'),byId('diby-2-5'),tucibi,blank('VISION (exclu) · OG Mahilet','02:40','pbo'),byId('eb873e5f-54f4-4d7d-b273-b7b01091baef'),
    boss2,blank('PORT D’ARME (exclu) · Hoodbaby x TRK','02:15','pbo'),blank('BONBON SALÉ (exclu) · Ameka Zrai','01:36','pbo'),merite]);
  // Émission 3
  set('diby-3-2',{name:'TOXIC (exclu) · Dre A'});
  set('085c45ed-b158-4291-a756-ec75e674910f',{name:'1 SON · Dre A'});
  set('98a5dc84-b905-4ffd-af7a-cfea070236b6',{name:'COCODY PRINCESSE (exclu) · Bad Jess x IVD x MK'});
  set('15b4f574-2d69-4480-ad8d-b494b85b84fe',{duration:'02:38'});
  set('de6495e1-0664-41e6-b131-a4bb0bca4f17',{name:'MILLIONS (exclu) · BigCed x Shado Chris x Black Kent'});
  const tsuna={name:'TSUNAMOUSSO · Ameka Zrai',duration:'02:07',id:'db4110c6-dd9b-43ce-bdd7-3c6ef47736a3',masterDeposited:false,masterReceived:false};
  const noj={name:'MOOD A2FO LOVE · Noj',duration:'01:47',id:'pbo-noj',kind:'pbo',masterDeposited:true,masterReceived:true,master:{url:S+'bf6648a4-901f-4fc1-b0db-6b8ea61ec60a.wav',fileName:'Mood A2FO Love · Noj.wav'}};
  build(e3,[byId('diby-3-2'),byId('085c45ed-b158-4291-a756-ec75e674910f'),byId('98a5dc84-b905-4ffd-af7a-cfea070236b6'),byId('75e3e934-caf4-44ba-8ebd-3a70445dc459'),tsuna,
    byId('diby-3-1'),byId('diby-3-4'),byId('09cca00b-52fe-4f1e-b109-5f91941b3561'),byId('diby-3-3'),byId('55be1ae2-883b-4eb8-94d3-f166e41f90a5'),byId('15b4f574-2d69-4480-ad8d-b494b85b84fe'),noj,byId('de6495e1-0664-41e6-b131-a4bb0bca4f17')]);
  if(!e3.artist.includes('roster-noj'))e3.artist.push('roster-noj');
  // Émission 4
  set('diby-4-3',{name:'NO LOVE · L’Oiseau Rare',duration:'03:22'});
  set('8dab1593-8c59-49f5-8284-df936c4995e5',{name:'JE T’AIME (exclu) · TRK'});
  build(e4,[byId('diby-4-1'),byId('diby-4-3'),byId('a7781c57-5d21-4ef1-ba43-958573f0e4c6'),byId('diby-4-8'),byId('diby-4-10'),
    byId('diby-4-2'),byId('diby-4-4'),byId('diby-4-5'),byId('diby-4-6'),blank('BOSS (exclu) · TRK','02:43','pbo'),byId('8dab1593-8c59-49f5-8284-df936c4995e5'),
    byId('04403705-c5d4-4ae3-b414-8ae9ee167ca3'),byId('09d983f9-e31a-48dc-a625-e0c23d1c5d2c'),byId('diby-4-7'),byId('diby-4-9')]);
  // Émission 5
  set('84f5240c-e944-4cee-b6a3-b90cf33589ac',{name:'OVO · Sindika x MD'});
  set('c273d398-d7f3-42a6-8e52-60cd4bdbd5aa',{name:'OPULENCE (exclu) · Sindika'});
  set('06fa2b44-4562-4570-81b9-53149aba780f',{name:'SUR UN CALL (exclu) · MD',duration:'03:05'});
  set('018705aa-0063-424d-a0c0-42738c715770',{name:'PICOLO · Sindika'});
  build(e5,[byId('ccb0065f-0ad2-41fe-9b7f-14548ca04d57'),byId('5bfc3daa-3f4d-4643-864c-92c01d3a3553'),byId('84f5240c-e944-4cee-b6a3-b90cf33589ac'),byId('diby-5-3'),byId('c273d398-d7f3-42a6-8e52-60cd4bdbd5aa'),
    byId('e12ba2d4-546b-47bc-9f80-e44b7360dc03'),byId('018705aa-0063-424d-a0c0-42738c715770'),byId('83b822d9-1f4a-466e-88ef-07374070a200'),blank('MAISON HANTÉE (exclu) · Sindika x MD','02:30','pbo'),
    byId('06fa2b44-4562-4570-81b9-53149aba780f'),byId('diby-5-4'),blank('MUFASA · Sindika','01:52','pbo'),byId('diby-5-1'),byId('cf3b8a3e-f82f-43e9-8fdd-11e2bf1448bf')]);
  board.dibyProgram1112=1;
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
    if((await write.json()).length){console.log('Programme du 11/12 appliqué');return;}
  }
  throw Error('Révisions concurrentes');
}
if(require.main===module)update().catch(e=>{console.error(e.message);process.exitCode=1});
module.exports={apply};
