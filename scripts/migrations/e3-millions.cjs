// Ajoute le freestyle « MILLIONS » (BigCed x Shado Chris x Black Kent) en émission 3 (demande de Ced du 10/12).
const fs=require('node:fs');
const {randomUUID}=require('node:crypto');
const html=fs.readFileSync('index.html','utf8');
const url=html.match(/const sharedUrl='([^']+)'/)[1];
const apikey=html.match(/const sharedKey='([^']+)'/)[1];
function apply(board){
  const e3=board.shows[2];
  if(e3.track.some(t=>/^MILLIONS ·/i.test(t.name)))return false;
  e3.track.push({name:'MILLIONS · BigCed x Shado Chris x Black Kent',duration:'À confirmer',id:randomUUID(),kind:'pbo',masterDeposited:false,masterReceived:false});
  return true;
}
async function update(){
  for(let attempt=0;attempt<5;attempt++){
    const read=await fetch(url+'&select=revision,data',{headers:{apikey}});
    if(!read.ok)throw Error('Lecture refusée '+read.status);
    const [row]=await read.json();
    if(!apply(row.data)){console.log('Déjà présent');return;}
    const write=await fetch(url+'&revision=eq.'+row.revision+'&select=revision',{method:'PATCH',headers:{apikey,'Content-Type':'application/json',Prefer:'return=representation'},body:JSON.stringify({revision:row.revision+1,data:row.data})});
    if(!write.ok)throw Error('Écriture refusée '+write.status);
    if((await write.json()).length){console.log('MILLIONS ajouté en émission 3');return;}
  }
  throw Error('Révisions concurrentes');
}
update().catch(e=>{console.error(e.message);process.exitCode=1});
