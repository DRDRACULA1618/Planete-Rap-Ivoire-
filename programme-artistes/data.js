'use strict';
// Programme par artiste · Planète Rap Ivoire
// Tout est calculé à partir des données publiées par la régie (branche programme-studio-public).
const PRI = (() => {
  const BASE = 'https://raw.githubusercontent.com/DRDRACULA1618/Planete-Rap-Ivoire-/programme-studio-public/';
  const JOURS = [
    {date: '2026-12-19', court: 'Sam 19', label: 'Samedi 19 décembre'},
    {date: '2026-12-20', court: 'Dim 20', label: 'Dimanche 20 décembre'},
    {date: '2026-12-21', court: 'Lun 21', label: 'Lundi 21 décembre'},
    {date: '2026-12-22', court: 'Mar 22', label: 'Mardi 22 décembre'}
  ];
  const ATELIER = 'Atelier Saint-Jacques';
  // Artistes qui vivent déjà en France : pas de vol aller ni retour.
  const DEJA_EN_FRANCE = new Set(['roster-krm', 'roster-d2r', 'roster-elyaquim', 'roster-md', 'roster-purple-pix', 'roster-noj']);
  const min = t => { if (!t) return null; const m = String(t).match(/(\d{1,2})\s*(?:h|:)\s*(\d{2})?/); return m ? (+m[1]) * 60 + (+(m[2] || 0)) : null; };
  const hh = m => { if (m == null) return ''; m = ((m % 1440) + 1440) % 1440; const h = Math.floor(m / 60), x = m % 60; return h + ' h' + (x ? ' ' + String(x).padStart(2, '0') : ''); };

  async function charger() {
    const t = Date.now();
    const [a, b] = await Promise.all([
      fetch(BASE + 'seminaire.json?t=' + t, {cache: 'no-store'}),
      fetch(BASE + 'regie.json?t=' + t, {cache: 'no-store'})
    ]);
    if (!a.ok || !b.ok) throw new Error('Données de la régie indisponibles');
    const sem = (await a.json()).seminar, board = (await b.json()).board;
    // Mêmes règles que le programme global : artistes de chaque émission selon la régie.
    const showArtists = board.shows.map(s => new Set([...(s.artist || []), s.primaryArtist].filter(Boolean)));
    // Présence confirmée de TRK aux deux émissions du mardi 22 décembre.
    // Cet ajout complète le programme sans modifier les affectations des groupes.
    const trkId = 'roster-trk';
    const trkShow = (sem.broadcasts || []).flatMap(d =>
      d.shows.map(s => ({date: d.date, ...s}))
    ).find(s => s.date === '2026-12-22' && s.number === 5);
    if (trkShow && sem.artists.some(a => a.id === trkId) &&
        min(trkShow.start) != null && min(trkShow.end) != null) {
      if (showArtists[4]) showArtists[4].add(trkId);
      sem.radio = sem.radio || {};
      const appearances = sem.radio[trkId] || (sem.radio[trkId] = []);
      if (!appearances.some(x => x.date === trkShow.date && x.show === 5)) {
        const transfert = sem.transferMinutes || 45;
        appearances.push({
          date: trkShow.date, show: 5,
          unavailableFrom: hh(min(trkShow.start) - transfert),
          availableAfter: hh(min(trkShow.end) + transfert),
          estimated: false, callUnconfirmed: !trkShow.call, mode: 'En studio'
        });
      }
    }
    const emissions = {};
    (sem.broadcasts || []).forEach(d => d.shows.forEach(s => emissions[s.number] = {date: d.date, debut: min(s.start), fin: min(s.end), convocation: min(s.call)}));
    const equipeDe = {};
    (sem.teams || []).forEach(tm => tm.artistIds.forEach(id => equipeDe[id] = tm));
    const ids = new Set([...(sem.featuredArtistIds || []), ...Object.keys(equipeDe)]);
    const transfert = sem.transferMinutes || 45;
    const artistes = [];
    for (const id of ids) {
      const a = sem.artists.find(x => x.id === id);
      if (!a) continue;
      const equipe = equipeDe[id] || null;
      const radio = (sem.radio[id] || []).filter(x => showArtists[x.show - 1] && showArtists[x.show - 1].has(id));
      const possible = (sem.possibleRadio && sem.possibleRadio[id]) || [];
      const jours = JOURS.map(j => ({...j, items: []}));
      const J = d => jours.find(x => x.date === d);
      // Samedi : voyage
      const surPlace = DEJA_EN_FRANCE.has(id);
      if (surPlace) J('2026-12-19').items.push({debut: null, titre: 'Pas de voyage pour toi', detail: 'Tu es déjà en France. Le reste de l’équipe arrive d’Abidjan ce soir. Rendez-vous ' + (equipe ? 'dimanche à l’' + ATELIER + '.' : 'pour ton émission.'), type: 'libre'});
      else J('2026-12-19').items.push(
        {debut: 15 * 60, titre: 'Départ d’Abidjan', detail: 'Heure d’Abidjan. Vol Air France vers Paris, référence du vol à confirmer.', type: 'voyage', approx: true},
        {debut: 21 * 60, titre: 'Arrivée à Paris', detail: 'Heure d’Abidjan (22 h à Paris), à confirmer. Installation à l’hôtel.', type: 'voyage', approx: true}
      );
      // Dimanche : séminaire
      if (equipe) J('2026-12-20').items.push(
        {debut: null, titre: (surPlace ? 'Arrivée à l’' : 'Départ pour l’') + ATELIER, detail: surPlace ? 'Rendez-vous sur place, heure à confirmer.' : 'Horaire de départ et trajet à confirmer.', type: 'trajet', approx: true},
        {debut: 20 * 60, fin: 27 * 60, titre: 'Studio · ' + equipe.name, detail: ATELIER + ', ' + equipe.room + '. Production, écriture et enregistrement.', type: 'studio'}
      ); else J('2026-12-20').items.push({debut: null, titre: 'Quartier libre', detail: 'Pas de session studio prévue pour toi ce jour-là.', type: 'libre'});
      // Lundi et mardi : radio puis studio
      for (const d of ['2026-12-21', '2026-12-22']) {
        const jour = J(d), slots = radio.filter(x => x.date === d).sort((x, y) => x.show - y.show);
        let dispo = null;
        if (slots.length) {
          const departConfirme = id === trkId && d === '2026-12-22';
          const dep = departConfirme ? 11 * 60 + 45 : min(slots[0].unavailableFrom);
          jour.items.push({debut: dep, titre: departConfirme ? 'Départ de l’hôtel pour Skyrock' : 'Départ pour Skyrock', detail: departConfirme ? 'Départ de l’hôtel confirmé à 11 h 45.' : 'Trajet d’environ ' + transfert + ' min.', type: 'trajet', heureConfirmee: departConfirme});
          slots.forEach((s, k) => {
            const e = emissions[s.show] || {};
            const conv = k === 0 ? (e.convocation != null ? e.convocation : (dep != null ? dep + transfert : null)) : null;
            jour.items.push({debut: e.debut, fin: e.fin, convocation: conv, titre: 'Planète Rap · émission ' + s.show, detail: k > 0 ? 'Tu restes à Skyrock entre les deux émissions.' : (e.convocation != null ? 'Convocation à ' + hh(e.convocation) + ' à Skyrock.' : 'Arrivée à Skyrock vers ' + hh(conv) + ', heure de convocation à confirmer.'), type: 'radio', approx: !!s.callUnconfirmed, emission: s.show});
          });
          dispo = min(slots[slots.length - 1].availableAfter);
        }
        possible.filter(x => x.date === d).forEach(x => {
          const e = emissions[x.show] || {};
          jour.items.push({debut: e.debut, fin: e.fin, titre: 'Émission ' + x.show + ' possible', detail: 'Ton passage reste à confirmer.', type: 'radio', approx: true, emission: x.show});
        });
        if (equipe) {
          const debutStudio = Math.max(20 * 60, dispo || 0);
          if (dispo && slots.length) jour.items.push({debut: dispo - transfert, fin: dispo, titre: 'Trajet vers l’' + ATELIER, detail: 'De Skyrock au studio, arrivée estimée à ' + hh(dispo) + '.', type: 'trajet', approx: true});
          else if (!slots.length) jour.items.push({debut: null, titre: (surPlace ? 'Arrivée à l’' : 'Départ pour l’') + ATELIER, detail: surPlace ? 'Rendez-vous sur place, heure à confirmer.' : 'Horaire de départ et trajet à confirmer.', type: 'trajet', approx: true});
          if (d === '2026-12-21') jour.items.push({debut: debutStudio, fin: 27 * 60, titre: 'Studio · ' + equipe.name, detail: ATELIER + ', ' + equipe.room + (dispo && dispo > 20 * 60 ? '. Tu rejoins ton groupe après ton émission.' : '.'), type: 'studio'});
          else { const rdvConfirme = id === trkId && d === '2026-12-22'; jour.items.push({debut: debutStudio, fin: 27 * 60, titre: 'Studio sur rendez-vous', detail: ATELIER + (rdvConfirme ? '. Séminaire à 20 h. Ancien rendez-vous à 17 h : nouvel horaire à confirmer.' : '. Séances de 1 h 30, ton horaire te sera communiqué.'), type: 'studio', approx: true}); }
        }
        if (!jour.items.length) jour.items.push({debut: null, titre: 'Quartier libre', detail: 'Pas d’émission ni de studio prévus pour toi ce jour-là.', type: 'libre'});
        if (d === '2026-12-22' && !surPlace) jour.items.push({debut: null, titre: 'Retour à Abidjan', detail: 'Après le séminaire. Date et horaire du vol retour à confirmer.', type: 'voyage', approx: true});
        jour.items.sort((x, y) => (x.debut == null ? (x.titre === 'Retour à Abidjan' ? Infinity : -1) : x.debut) - (y.debut == null ? (y.titre === 'Retour à Abidjan' ? Infinity : -1) : y.debut));
      }
      const nomArtiste = a.name.trim().toLocaleLowerCase('fr');
      const autresStudios = (sem.teams || []).filter(team =>
        team.id !== equipe?.id && team.beatmaker?.trim().toLocaleLowerCase('fr') === nomArtiste
      );
      if (autresStudios.length) {
        const groupes = autresStudios.map(team => team.name + ' (' + team.room + ')').join(', ');
        for (const jour of jours) {
          const session = jour.items.find(item => item.type === 'studio');
          if (session) session.detail += ' Également beatmaker pour ' + groupes + '.';
        }
      }
      const em = [...new Set(radio.map(x => x.show))].sort();
      if (surPlace) jours.forEach(j => { j.items = j.items.filter(i => !i.titre.startsWith('Arrivée à l’')); });
      artistes.push({id, slug: id.replace(/^roster-/, ''), nom: a.name, surPlace, photo: a.media || '', equipe, emissions: em, jours});
    }
    // DJ des émissions (demande de Ced du 18/12) : programme individuel construit à partir du champ DJ de chaque émission.
    // DJ Trixx vit en France : pas de vol, pas de session studio.
    const djs = new Map();
    board.shows.forEach((s, i) => (s.dj || []).forEach(dj => {
      const nom = (dj && dj.name || '').trim();
      if (nom) (djs.get(nom) || djs.set(nom, []).get(nom)).push(i + 1);
    }));
    for (const [nom, nums] of djs) {
      const slug = 'dj-' + nom.toLocaleLowerCase('fr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').replace(/^dj-/, '');
      if (artistes.some(x => x.slug === slug)) continue;
      const jours = JOURS.map(j => ({...j, items: []}));
      for (const jour of jours) {
        const slots = nums.filter(n => emissions[n] && emissions[n].date === jour.date).sort((x, y) => x - y);
        if (!slots.length) { jour.items.push({debut: null, titre: 'Pas de rendez-vous', detail: 'Rien de prévu pour toi ce jour-là.', type: 'libre'}); continue; }
        const e0 = emissions[slots[0]];
        const conv = e0.convocation != null ? e0.convocation : (e0.debut != null ? e0.debut - 30 : null);
        jour.items.push({debut: conv != null ? conv - transfert : null, titre: 'Départ pour Skyrock', detail: 'Trajet d’environ ' + transfert + ' min.', type: 'trajet'});
        slots.forEach((n, k) => {
          const e = emissions[n] || {};
          jour.items.push({debut: e.debut, fin: e.fin, convocation: k === 0 ? conv : null, titre: 'Planète Rap · émission ' + n + ' (DJ)',
            detail: k > 0 ? 'Tu restes à Skyrock entre les émissions.' : (e.convocation != null ? 'Convocation à ' + hh(e.convocation) + ' à Skyrock.' : 'Arrivée à Skyrock vers ' + hh(conv) + ', heure de convocation à confirmer.'),
            type: 'radio', approx: k === 0 && e.convocation == null, emission: n});
        });
      }
      artistes.push({id: slug, slug, nom, surPlace: true, photo: '', equipe: null, emissions: nums.slice().sort((x, y) => x - y), jours, dj: true});
    }
    const ordre = (sem.teams || []).map(t => t.id);
    artistes.sort((x, y) => {
      const ex = x.equipe ? ordre.indexOf(x.equipe.id) : 99, ey = y.equipe ? ordre.indexOf(y.equipe.id) : 99;
      return ex - ey || x.nom.localeCompare(y.nom, 'fr');
    });
    const nomDe = id => (sem.artists.find(x => x.id === id) || {}).name;
    const listeEmissions = board.shows.map((s, i) => {
      const e = emissions[i + 1] || {};
      const tous = [...showArtists[i]];
      const staff = [...(s.staff || [])];
      if (!staff.some(x => (x.name || '').trim().toLocaleLowerCase('fr') === 'herman')) staff.push({name:'Herman', role:'Diby Production'});
      return {num: i + 1, date: e.date, debut: e.debut, fin: e.fin, convocation: e.convocation,
        principal: nomDe(s.primaryArtist) || '', invites: tous.filter(id => id !== s.primaryArtist).map(nomDe).filter(Boolean),
        equipe: staff.filter(x => x.name).map(x => x.name + (x.role && x.role !== 'à préciser' ? ' (' + x.role + ')' : '')),
        influenceurs: (s.influencer || []).map(x => x.name).filter(Boolean)};
    });
    const equipeStudio = [...new Set((sem.teams || []).flatMap(t => [t.engineer, t.beatmaker]).concat((sem.staff || []).filter(x => x.name).map(x => x.name + (x.pending ? ' (à confirmer)' : ''))).filter(Boolean))];
    return {artistes, equipes: sem.teams || [], emissions: listeEmissions, equipeStudio, jours: JOURS, maj: sem.updatedAt || null};
  }
  // Programme individuel : chaque rendez-vous est donné une heure plus tôt que l'heure réelle
  // (demande de Ced du 16/12). Les vols et l'horaire d'antenne des émissions ne bougent pas ;
  // la convocation de l'émission, elle, avance aussi d'une heure.
  const AVANCE = 60;
  function avancer(a, avance = AVANCE) {
    // Seules les heures de rendez-vous (« à 13 h 30 », « vers 15 h ») avancent, pas les durées.
    const decale = t => t.replace(/(à|vers) (\d{1,2}) h(?: (\d{2}))?/g, (_, mot, h, m) => mot + ' ' + hh((+h) * 60 + (+(m || 0)) - avance));
    const jours = a.jours.map(j => {
      // Ce qui suit une émission dépend de la fin réelle de l'émission : on n'y touche pas.
      const radio = j.items.filter(it => it.type === 'radio' && it.debut != null).map(it => it.debut);
      const premiere = radio.length ? Math.min(...radio) : Infinity;
      return {...j, items: j.items.map(it => {
        if (it.type === 'voyage' || it.type === 'libre' || it.type === 'studio' || it.heureConfirmee) return it;
        const x = {...it};
        if (x.type === 'radio') {
          if (x.convocation != null) x.convocation -= avance;
          if (x.detail) x.detail = decale(x.detail);
          return x;
        }
        if (x.debut == null || x.debut >= premiere || x.debut >= 24 * 60) return it;
        x.debut -= avance;
        if (x.detail) x.detail = decale(x.detail);
        return x;
      })};
    });
    return {...a, jours};
  }
  return {charger, hh, JOURS, ATELIER, avancer};
})();
