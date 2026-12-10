'use strict';
// Version publique du Programme Studio & Séminaire : lecture du flux publié, aucune écriture.
window.StudioTeam = (() => {
  const feed = 'https://raw.githubusercontent.com/DRDRACULA1618/Planete-Rap-Ivoire-/programme-studio-public/seminaire.json';
  let last;
  async function load() {
    const response = await fetch(feed + '?t=' + Date.now(), {credentials:'omit', cache:'no-store'});
    if (!response.ok) throw new Error('Programme indisponible');
    const data = await response.json();
    if (!data?.seminar) throw new Error('Programme indisponible');
    last = {seminar:data.seminar};
    return last;
  }
  const refuse = async () => {throw new Error('Version en lecture seule');};
  return {load, initializeSeminarLineup:load, randomizeSeminar:refuse, changeSeminarArtist:refuse,
    saveSeminarRole:refuse, changeSeminarBeat:refuse, saveSeminarStaff:refuse};
})();

document.addEventListener('DOMContentLoaded', () => {
  const lock = () => {
    for (const node of document.querySelectorAll('button')) {
      if (['Mélanger les artistes','Enregistrer','Ajouter','×'].includes(node.textContent.trim())) node.hidden = true;
    }
    for (const input of document.querySelectorAll('.staff-card input, .role input')) {input.readOnly = true;input.tabIndex = -1;}
    for (const row of document.querySelectorAll('[draggable="true"]')) row.draggable = false;
  };
  const main = document.querySelector('main');
  const note = document.createElement('p');
  note.className = 'readonly-note';
  note.textContent = 'Version en lecture seule, mise à jour automatiquement depuis la régie.';
  main.querySelector('header')?.after(note);
  new MutationObserver(lock).observe(main, {childList:true, subtree:true});
  lock();
});
