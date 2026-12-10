// Déplace Elyaquim et D2R de l'émission 1 vers l'émission 3 (« chez les filles », demande de Ced du 10/12).
const fs=require('node:fs');
const html=fs.readFileSync('index.html','utf8');
const url=html.match(/const sharedUrl='([^']+)'/)[1];
const apikey=html.match(/const sharedKey='([^']+)'/)[1];
const isThem=t=>/· (Elyaquim|D2R)$/i.test(t.name);
function apply(board){
  if(board.e3ElyaquimD2r)return false;
  const [e1,,e3]=board.shows;
  const moved=e1.track.filter(isThem);
  e1.track=e1.track.filter(t=>!isThem(t));
  e1.artist=e1.artist.filter(id=>id!=='roster-elyaquim'&&id!=='roster-d2r');
  e1.free=(e1.free||[]).filter(f=>f.artistId!=='roster-elyaquim'&&f.artistId!=='roster-d2r');
  for(const t of moved)if(!e3.track.some(x=>x.id===t.id))e3.track.push(t);
  for(const id of ['roster-elyaquim','roster-d2r'])if(!e3.artist.includes(id))e3.artist.push(id);
  board.e3ElyaquimD2r=1;
  return moved.length>0;
}
async function update(){
  for(let attempt=0;attempt<5;attempt++){
    const read=await fetch(url+'&select=revision,data',{headers:{apikey}});
    if(!read.ok)throw Error('Lecture refusée '+read.status);
    const [row]=await read.json();
    if(!apply(row.data)){console.log('Rien à déplacer');return;}
    const write=await fetch(url+'&revision=eq.'+row.revision+'&select=revision',{method:'PATCH',headers:{apikey,'Content-Type':'application/json',Prefer:'return=representation'},body:JSON.stringify({revision:row.revision+1,data:row.data})});
    if(!write.ok)throw Error('Écriture refusée '+write.status);
    if((await write.json()).length){console.log('Elyaquim et D2R déplacés en émission 3');return;}
  }
  throw Error('Révisions concurrentes');
}
update().catch(e=>{console.error(e.message);process.exitCode=1});
