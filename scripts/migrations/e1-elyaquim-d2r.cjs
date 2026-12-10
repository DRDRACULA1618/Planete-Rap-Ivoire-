// Remet Elyaquim (MashUp) et D2R en freestyle dans l'émission 1 (demande de Ced du 10/12).
const fs=require('node:fs');
const {randomUUID}=require('node:crypto');
const html=fs.readFileSync('index.html','utf8');
const url=html.match(/const sharedUrl='([^']+)'/)[1];
const apikey=html.match(/const sharedKey='([^']+)'/)[1];
function apply(board){
  if(board.e1ElyaquimD2r)return false;
  const e1=board.shows[0];
  for(const id of ['roster-elyaquim','roster-d2r'])if(!e1.artist.includes(id))e1.artist.push(id);
  if(!e1.track.some(t=>/Elyaquim/i.test(t.name)))e1.track.push({name:'MASHUP · Elyaquim',duration:'',id:'55be1ae2-883b-4eb8-94d3-f166e41f90a5',kind:'pbo',masterDeposited:true,masterReceived:true,master:{url:'https://hgvwsbpkjqskhinjmgmf.supabase.co/storage/v1/object/public/instrus/8ced46aa-9e21-45a2-839e-363b3a93b4d4.wav',fileName:'Elyaquim MashUp.wav'}});
  if(!e1.track.some(t=>/D2R/i.test(t.name)))e1.track.push({name:'1 SON · D2R',duration:'À confirmer',id:randomUUID(),kind:'pbo',masterDeposited:false,masterReceived:false});
  board.e1ElyaquimD2r=1;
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
    if((await write.json()).length){console.log('Elyaquim et D2R remis en émission 1');return;}
  }
  throw Error('Révisions concurrentes');
}
update().catch(e=>{console.error(e.message);process.exitCode=1});
