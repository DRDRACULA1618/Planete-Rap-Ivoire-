'use strict';

window.StudioLibraryPlayer = (() => {
  function make(tag,text,cls) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (cls) node.className = cls;
    return node;
  }
  function create(beats) {
    const playable = beats.filter(beat => typeof beat.media === 'string' && /^https?:\/\//i.test(beat.media) &&
      !/(?:soundcloud\.com|snd\.sc)/i.test(beat.media));
    const root = make('div',undefined,'library-player');
    const title = make('strong','Lecteur du pack','library-player-label');
    const caption = make('p',playable.length ? '' : 'Aucune prod lisible disponible.','library-player-caption');
    const audio = make('audio');audio.controls = true;audio.preload = 'none';audio.setAttribute('aria-label','Lecteur des prods du catalogue');
    const previous = make('button','⏮');previous.type = 'button';previous.setAttribute('aria-label','Prod précédente du catalogue');
    const next = make('button','⏭');next.type = 'button';next.setAttribute('aria-label','Prod suivante du catalogue');
    previous.disabled = next.disabled = playable.length < 2;
    let position = 0;
    function select(index,play) {
      if (!playable.length) return;
      position = (index+playable.length)%playable.length;
      const beat = playable[position];
      if (audio.getAttribute('src') !== beat.media) audio.src = beat.media;
      caption.textContent = (position+1)+' / '+playable.length+' · '+beat.name;
      if (play) audio.play().catch(() => {caption.textContent = 'Lecture impossible · '+beat.name;});
    }
    previous.addEventListener('click',() => select(position-1,true));
    next.addEventListener('click',() => select(position+1,true));
    audio.addEventListener('play',() => document.querySelectorAll('audio').forEach(other => {if (other !== audio) other.pause();}));
    audio.addEventListener('ended',() => {if (position < playable.length-1) select(position+1,true);});
    if (playable.length) select(0,false);
    root.append(title,caption,previous,audio,next);
    return {
      root,
      play(id) {const index = playable.findIndex(item => item.id === id);if (index >= 0) select(index,true);},
      state() {return {url:audio.getAttribute('src'),time:audio.currentTime || 0,playing:!audio.paused};},
      restore(saved) {
        if (!saved?.url) return;
        const index = playable.findIndex(item => item.media === saved.url);if (index < 0) return;
        select(index,false);
        const seek = () => {try {audio.currentTime = saved.time;} catch {}};
        if (audio.readyState) seek();else audio.addEventListener('loadedmetadata',seek,{once:true});
        if (saved.playing) audio.play().catch(() => {});
      }
    };
  }
  return {create};
})();
