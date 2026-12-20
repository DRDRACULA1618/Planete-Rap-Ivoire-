'use strict';

const ProductionPack = (() => {
  const publicAudio = 'https://hgvwsbpkjqskhinjmgmf.supabase.co/storage/v1/object/public/instrus/';

  function safeFileName(value) {
    return String(value || '').replace(/[\\/:*?"<>|\u0000-\u001f\u007f]/g,'-')
      .replace(/\s+/g,' ').trim().slice(0,100).replace(/[. ]+$/,'');
  }

  function packFiles(beats) {
    return beats.flatMap((beat,index) => {
      if (typeof beat.media !== 'string' || !beat.media.startsWith(publicAudio)) return [];
      const url = new URL(beat.media);
      if (!url.href.startsWith(publicAudio)) return [];
      const ext = url.pathname.match(/\.(mp3|wav|m4a|aac|ogg|opus|flac|aif|aiff|webm|m4b|mp4|wma)$/i)?.[0];
      if (!ext) return [];
      const title = safeFileName(beat.name) || 'Prod';
      const name = title.toLowerCase().endsWith(ext.toLowerCase()) ? title : title+ext.toLowerCase();
      return [{name:String(index+1).padStart(2,'0')+' - '+name,url:beat.media,audio:true}];
    });
  }

  function prepare(beats) {
    const files = packFiles(beats);
    const excluded = beats.length - files.length;
    return {
      files,
      excluded,
      message: !files.length ? 'Aucun fichier audio téléchargeable dans ce pack.' :
        excluded ? excluded+' élément(s) sans fichier audio téléchargeable.' : ''
    };
  }

  async function download(pack,groupName,date,report) {
    const {files,excluded} = pack;
    if (!files.length) throw new Error('Aucun fichier audio téléchargeable');
    report('Préparation du ZIP…');
    const zip = await ZipArchive.create(files,index => {
      report('Préparation du ZIP · '+(index+1)+' / '+files.length);
    });
    const url = URL.createObjectURL(zip);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'Planete Rap Ivoire - '+(safeFileName(groupName)||'Groupe')+' - '+date+'.zip';
    document.body.append(link);
    try {
      link.click();
    } finally {
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url),60000);
    }
    report('ZIP prêt · '+files.length+' fichier(s) audio'+(excluded ? ' · '+excluded+' élément(s) hors ZIP' : '')+'.');
  }

  return {prepare,download};
})();
