'use strict';

// Archive ZIP sans compression, pour conserver les fichiers audio d’origine.
const ZipArchive = (() => {
  const crcTable=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0}return t})();
  async function create(files,progress){
   if(files.length>0xFFFF)throw new Error('Trop de fichiers pour une archive ZIP');
   const parts=[],central=[];let offset=0;const enc=new TextEncoder();
   const now=new Date(),dosTime=(now.getHours()<<11)|(now.getMinutes()<<5)|(now.getSeconds()>>1),dosDate=((now.getFullYear()-1980)<<9)|((now.getMonth()+1)<<5)|now.getDate();
   for(const [i,file] of files.entries()){
    progress(i,file.name);
    let blob;
    try {
     const response=await fetch(file.url,file.audio ? {credentials:'omit',signal:AbortSignal.timeout(120000)} : undefined);
     if(!response.ok)throw new Error();
     blob=await response.blob();
     if(file.audio && (!blob.size || /^(?:text\/|application\/(?:json|xml))/i.test(blob.type)))throw new Error();
    } catch {
     throw new Error(file.name);
    }
    let crc=0xFFFFFFFF;
    for(let pos=0;pos<blob.size;pos+=8388608){const bytes=new Uint8Array(await blob.slice(pos,pos+8388608).arrayBuffer());for(let j=0;j<bytes.length;j++)crc=crcTable[(crc^bytes[j])&255]^(crc>>>8)}
    crc=(crc^0xFFFFFFFF)>>>0;
    const name=enc.encode(file.name),local=new DataView(new ArrayBuffer(30)),entry=new DataView(new ArrayBuffer(46));
    if(name.length>0xFFFF || offset+30+name.length+blob.size>0xFFFFFFFF)
     throw new Error('Le pack dépasse la taille maximale d’un ZIP');
    local.setUint32(0,0x04034b50,true);local.setUint16(4,20,true);local.setUint16(6,0x0800,true);local.setUint16(10,dosTime,true);local.setUint16(12,dosDate,true);
    local.setUint32(14,crc,true);local.setUint32(18,blob.size,true);local.setUint32(22,blob.size,true);local.setUint16(26,name.length,true);
    entry.setUint32(0,0x02014b50,true);entry.setUint16(4,20,true);entry.setUint16(6,20,true);entry.setUint16(8,0x0800,true);entry.setUint16(12,dosTime,true);entry.setUint16(14,dosDate,true);
    entry.setUint32(16,crc,true);entry.setUint32(20,blob.size,true);entry.setUint32(24,blob.size,true);entry.setUint16(28,name.length,true);entry.setUint32(42,offset,true);
    parts.push(local,name,blob);central.push(entry,name);
    offset+=30+name.length+blob.size;
   }
   const size=central.reduce((sum,part)=>sum+(part.byteLength??part.length),0),end=new DataView(new ArrayBuffer(22));
   if(offset+size+22>0xFFFFFFFF)throw new Error('Le pack dépasse la taille maximale d’un ZIP');
   end.setUint32(0,0x06054b50,true);end.setUint16(8,files.length,true);end.setUint16(10,files.length,true);end.setUint32(12,size,true);end.setUint32(16,offset,true);
   return new Blob([...parts,...central,end],{type:'application/zip'});
  }
  return {create};
})();
