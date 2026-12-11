// Remplace le son d'Elyaquim (MashUp) par « Y A RIEN » et rouvre le dépôt du master (demande de Ced du 11/12).
const fs=require('node:fs');
const html=fs.readFileSync('index.html','utf8');
const url=html.match(/const sharedUrl='([^']+)'/)[1];
const apikey=html.match(/const sharedKey='([^']+)'/)[1];
function apply(board){
  for(const s of board.shows)for(const t of s.track){
    if(t.id==='55be1ae2-883b-4eb8-94d3-f166e41f90a5'&&t.name!=='Y A RIEN · Elyaquim'){
      t.name='Y A RIEN · Elyaquim';t.duration='02:39';
      t.masterReceived=false;t.masterDeposited=false;delete t.master;
      return true;
    }
  }
  return false;
}
async function update(){
  for(let attempt=0;attempt<5;attempt++){
    const read=await fetch(url+'&select=revision,data',{headers:{apikey}});
    if(!read.ok)throw Error('Lecture refusée '+read.status);
    const [row]=await read.json();
    if(!apply(row.data)){console.log('Déjà fait');return;}
    const write=await fetch(url+'&revision=eq.'+row.revision+'&select=revision',{method:'PATCH',headers:{apikey,'Content-Type':'application/json',Prefer:'return=representation'},body:JSON.stringify({revision:row.revision+1,data:row.data})});
    if(!write.ok)throw Error('Écriture refusée '+write.status);
    if((await write.json()).length){console.log('Son d’Elyaquim remplacé par Y A RIEN');return;}
  }
  throw Error('Révisions concurrentes');
}
update().catch(e=>{console.error(e.message);process.exitCode=1});
