// Programme DIBY du 10/12 : mise à jour unique de la régie partagée (protégée par le drapeau dibyProgram1012).
const fs=require('node:fs');
const {randomUUID}=require('node:crypto');
const html=fs.readFileSync('index.html','utf8');
const url=html.match(/const sharedUrl='([^']+)'/)[1];
const apikey=html.match(/const sharedKey='([^']+)'/)[1];
const blank=(name,duration,kind)=>({name,duration,id:randomUUID(),...(kind?{kind}:{}),masterDeposited:false,masterReceived:false});
function find(show,re){return show.track.find(t=>re.test(t.name));}
function order(show,list){
  const rest=show.track.filter(t=>!list.includes(t));
  show.track=[...list.filter(Boolean),...rest];
}
function apply(board){
  if(board.dibyProgram1012)return false;
  const [e1,e2,e3,e4,e5]=board.shows;
  // Émission 1
  e1.track=e1.track.filter(t=>!/^A\.B\.F ·/.test(t.name));
  const dppe=find(e1,/^DE PLUS EN PLUS/); if(dppe)dppe.duration='02:50';
  const parIci=find(e1,/^PAR ICI/);
  if(parIci){delete parIci.kind;parIci.duration='02:39';}
  if(!find(e1,/^ATAKABORI/)){
    const atak=blank('ATAKABORI (exclu) · Hoodbaby','02:30','pbo');
    const i=e1.track.findIndex(t=>/^INTRO ·/.test(t.name));
    e1.track.splice(i+1,0,atak);
  }
  const radio1=['BALADER','DE PLUS EN PLUS','SALAIRE','AMADANE','PAR ICI'].map(n=>e1.track.find(t=>t.name.startsWith(n)));
  order(e1,radio1);
  // Émission 2
  const ai=e2.track.findIndex(t=>/^ANUBIS ·/.test(t.name));
  if(ai>=0)e2.track.splice(ai,1,blank('PRESSION · Sindika','02:06','pbo'));
  // Émission 4
  const solo4=find(e4,/^1 SOLO · Sindika/);
  if(solo4){solo4.name='MOULAYE THIEUGUINE · Sindika';solo4.duration='03:02';}
  const b2b=find(e4,/^BACK TO BACK/); if(b2b)b2b.name='BACK-TO-BACK · KRM';
  // Émission 5
  const tete=find(e5,/^TÊTE EN L’AIR/);
  if(tete){tete.kind='pbo';tete.duration='02:45';}
  const pi=e5.track.findIndex(t=>/^PICOLO/.test(t.name));
  if(pi>=0)e5.track.splice(pi,1,blank('SARAH VA DANSER · Sindika','02:12','pbo'));
  const radioPurp=e5.track.findIndex(t=>/^1 SOLO \(radio\) · PurppX/.test(t.name));
  if(radioPurp>=0)e5.track.splice(radioPurp,1,blank('1 SON · MD','À confirmer'));
  const magicien=e5.track.find(t=>t.id==='pbo-purple-pix');
  if(magicien){magicien.name='MAGICIEN · PurppX';magicien.duration='02:13';}
  const add=(re,t)=>{if(!find(e5,re))e5.track.push(t);};
  add(/^OPULENCE/,blank('OPULENCE · Sindika','02:25'));
  if(!e5.track.some(t=>/^1 SON · MD/.test(t.name)&&t.kind==='pbo'))e5.track.push(blank('1 SON · MD','À confirmer','pbo'));
  add(/^VALHALLA/,blank('VALHALLA · Sindika','03:20','pbo'));
  add(/^PURPLE ·/,blank('PURPLE · PurppX x Sindika','02:39','pbo'));
  const by=n=>e5.track.find(t=>t.name.startsWith(n));
  const radioMD=e5.track.find(t=>/^1 SON · MD/.test(t.name)&&!t.kind);
  const freeMD=e5.track.find(t=>/^1 SON · MD/.test(t.name)&&t.kind==='pbo');
  order(e5,[by('RODELA'),by('NOUCHI IN PARIS'),by('FLOCON'),by('OPULENCE'),radioMD,
    by('OMERTA'),by('CONFRÉRIE'),by('SARAH VA DANSER'),freeMD,by('MOULOBEHI 5'),by('TÊTE EN L’AIR'),
    by('VALHALLA'),by('DENCO'),by('1 SOLO · TRK'),by('PURPLE ·'),by('MAGICIEN')]);
  if(!board.items.some(i=>i.id==='roster-md'))board.items.push({id:'roster-md',type:'artist',name:'MD',media:''});
  if(!e5.artist.includes('roster-md'))e5.artist.push('roster-md');
  board.dibyProgram1012=1;
  return true;
}
async function update(){
  for(let attempt=0;attempt<5;attempt++){
    const read=await fetch(url+'&select=revision,data',{headers:{apikey}});
    if(!read.ok)throw Error('Lecture refusée '+read.status);
    const [row]=await read.json();
    const board=row.data;
    if(!apply(board)){console.log('Déjà appliqué');return;}
    const write=await fetch(url+'&revision=eq.'+row.revision+'&select=revision',{method:'PATCH',headers:{apikey,'Content-Type':'application/json',Prefer:'return=representation'},body:JSON.stringify({revision:row.revision+1,data:board})});
    if(!write.ok)throw Error('Écriture refusée '+write.status);
    if((await write.json()).length){console.log('Programme du 10/12 appliqué');return;}
  }
  throw Error('Révisions concurrentes');
}
if(require.main===module)update().catch(e=>{console.error(e.message);process.exitCode=1});
module.exports={apply};
