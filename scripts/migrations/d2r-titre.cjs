// Renomme le son de D2R en « LES GOS D’ABIDJAN » (demande de Ced du 11/12).
const fs=require('node:fs');
const html=fs.readFileSync('index.html','utf8');
const url=html.match(/const sharedUrl='([^']+)'/)[1];
const apikey=html.match(/const sharedKey='([^']+)'/)[1];
const NAME='LES GOS D’ABIDJAN · D2R';
function apply(board){
  let changed=false;
  for(const s of board.shows)for(const t of s.track){
    if(t.id==='15b4f574-2d69-4480-ad8d-b494b85b84fe'&&t.name!==NAME){t.name=NAME;changed=true;}
  }
  return changed;
}
async function update(){
  for(let attempt=0;attempt<5;attempt++){
    const read=await fetch(url+'&select=revision,data',{headers:{apikey}});
    if(!read.ok)throw Error('Lecture refusée '+read.status);
    const [row]=await read.json();
    if(!apply(row.data)){console.log('Déjà renommé');return;}
    const write=await fetch(url+'&revision=eq.'+row.revision+'&select=revision',{method:'PATCH',headers:{apikey,'Content-Type':'application/json',Prefer:'return=representation'},body:JSON.stringify({revision:row.revision+1,data:row.data})});
    if(!write.ok)throw Error('Écriture refusée '+write.status);
    if((await write.json()).length){console.log('Son de D2R renommé');return;}
  }
  throw Error('Révisions concurrentes');
}
update().catch(e=>{console.error(e.message);process.exitCode=1});
