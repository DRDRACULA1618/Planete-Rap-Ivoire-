// Liste de présence DIBY du 11/12 : émissions 3 et 5 (drapeau presenceList1112).
const fs=require('node:fs');
const {randomUUID}=require('node:crypto');
const html=fs.readFileSync('index.html','utf8');
const url=html.match(/const sharedUrl='([^']+)'/)[1];
const apikey=html.match(/const sharedKey='([^']+)'/)[1];
function person(sample,name,role){const p={name,role};if(sample&&'id' in sample)p.id=randomUUID();return p;}
function apply(board){
  if(board.presenceList1112)return false;
  const e3=board.shows[2],e5=board.shows[4];
  e3.artist=e3.artist.filter(a=>a!=='roster-emmaa');
  if(!board.items.some(i=>i.id==='roster-blackkent'))board.items.push({id:'roster-blackkent',type:'artist',name:'Black Kent',media:''});
  if(!e3.artist.includes('roster-blackkent'))e3.artist.push('roster-blackkent');
  e3.staff=e3.staff||[];
  if(!e3.staff.some(p=>/big ced/i.test(p.name)))e3.staff.unshift(person(e3.staff[0],'Big Ced','Chef de projet digital'));
  e3.extraSeats={count:4,note:''};
  e5.artist=e5.artist.filter(a=>a!=='roster-hoodbaby');
  e5.staff=e5.staff||[];
  if(!e5.staff.some(p=>/lo[iï]c/i.test(p.name)))e5.staff.push(person(e5.staff[0],'Loïc',''));
  e5.extraSeats={count:3,note:''};
  board.presenceList1112=1;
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
    if((await write.json()).length){console.log('Liste de présence du 11/12 appliquée');return;}
  }
  throw Error('Révisions concurrentes');
}
update().catch(e=>{console.error(e.message);process.exitCode=1});
