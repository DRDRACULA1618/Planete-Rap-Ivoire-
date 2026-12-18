'use strict';

// Personnel commun aux cinq émissions de Planète Rap Ivoire.
const {randomUUID}=require('node:crypto');
const people=[
  {name:'Nomeledje Diby',role:'Diby Production',aliases:['Nomeledj Diby','M. Nomeledj Diby','M. Nomeledje Diby']},
  {name:'Franck Kacou',role:'Directeur général Universal Music Africa',aliases:['Franck-Alcide Kacou','Franck Alcide Kacou']},
  {name:'Ced',role:'Chef de projet digital',aliases:['Big Ced','Cédric']},
  {name:'Herman',role:'Diby Production',aliases:['Herman de Diby Production']},
  {name:'Dodji',role:'Staff Universal Music Africa',aliases:[]},
  {name:'Fowndi',role:'Staff Universal Music Africa',aliases:[]}
];
const normalize=name=>String(name||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]/g,'');
function apply(board){
  if(!Array.isArray(board.shows)||board.shows.length!==5||board.shows.some(show=>!show))throw Error('Les cinq émissions sont requises.');
  let changed=false;
  for(const show of board.shows){
    const staff=show.staff??=[];
    for(const person of people){
      const names=new Set([person.name,...person.aliases].map(normalize));
      const existing=staff.filter(entry=>names.has(normalize(entry?.name)));
      if(!existing.length){
        staff.push({id:randomUUID(),name:person.name,role:person.role});
        changed=true;
        continue;
      }
      const [keep,...duplicates]=existing;
      if(keep.name!==person.name){keep.name=person.name;changed=true;}
      if(!keep.role){keep.role=existing.find(entry=>entry.role)?.role||person.role;changed=true;}
      for(const duplicate of duplicates){staff.splice(staff.indexOf(duplicate),1);changed=true;}
    }
  }
  return changed;
}

module.exports={apply};
if(require.main===module){
const fs=require('node:fs');
const html=fs.readFileSync('index.html','utf8');
const url=html.match(/const sharedUrl='([^']+)'/)[1];
const apikey=html.match(/const sharedKey='([^']+)'/)[1];
async function update(){
  for(let attempt=0;attempt<5;attempt++){
    const read=await fetch(url+'&select=revision,data',{headers:{apikey}});
    if(!read.ok)throw Error('Lecture refusée '+read.status);
    const [row]=await read.json();
    if(!apply(row.data)){console.log('Déjà appliqué');return;}
    const write=await fetch(url+'&revision=eq.'+row.revision+'&select=revision',{method:'PATCH',headers:{apikey,'Content-Type':'application/json',Prefer:'return=representation'},body:JSON.stringify({revision:row.revision+1,data:row.data})});
    if(!write.ok)throw Error('Écriture refusée '+write.status);
    if((await write.json()).length){console.log('Personnel commun ajouté aux cinq émissions');return;}
  }
  throw Error('Révisions concurrentes');
}
update().catch(e=>{console.error(e.message);process.exitCode=1});
}
