// Programme DIBY du 16/12 à 19h (émissions 1 et 2 inversées) : mise à jour unique de la régie (drapeau dibyProgram1619).
// THB ne fait plus partie de l'opération : OG Mahilet devient l'artiste principal de l'émission 1.
// Sauvegarde des émissions d'avant dans preDiby1619.
const P1619 = [
  {primary:'roster-amekazrai', artists:['roster-amekazrai','roster-loiseaurare','roster-ogmahilet','roster-trk','roster-sindika','roster-hoodbaby','roster-arii','roster-shadochris'],
   radio:[['ADRIANO','02:42','Ameka Zrai'],['SANTÉ','02:32','Ameka Zrai x L’Oiseau Rare'],['A.B.F','03:22','Ameka Zrai x Hoodbaby'],['PRAY FOR ME','02:52','OG Mahilet'],['HAPPIEST','02:37','Ameka Zrai']],
   free:[['CADEAU (exclu)','01:30','Ameka Zrai'],['JEUNESSE ALCOOLISÉE (exclu)','02:32','Ameka Zrai'],['BIEN','03:22','Ameka Zrai x Sindika'],['TUCIBI','02:56','Hoodbaby x OG Mahilet'],['PAVANNER','03:24','Arii x Ameka Zrai'],['PRESSION','02:06','Sindika'],['FREESTYLE BOSS (exclu)','01:08','TRK'],['PORT D’ARME (exclu)','02:15','Hoodbaby x TRK'],['MÉRITE','03:00','L’Oiseau Rare'],['DEMAIN C’EST MAINTENANT (exclu)','02:47','Shado Chris x Ameka Zrai x TRK x Sindika']],
   removeStaff:[], removeInfluencers:['Les Propos du T'], addStaff:[], extra:2},
  {primary:'roster-ogmahilet', artists:['roster-ogmahilet','roster-hoodbaby','roster-rbib','roster-bigchekete','roster-krm','roster-laminelossa'],
   radio:[['YOUNG THUG','02:30','OG Mahilet'],['DE PLUS EN PLUS (exclu)','02:50','Rbib x Ameka Zrai'],['COCODY','02:28','KRM'],['AMADANE','03:14','Lamine Lossa'],['PAR ICI (exclu)','02:39','Hoodbaby']],
   free:[['VISION (exclu)','02:11','OG Mahilet'],['FANETO (exclu)','02:13','OG Mahilet'],['TEQUILA (exclu)','02:28','Rbib'],['AMADJAI (exclu)','02:38','Rbib'],['DERNIER FLOW (exclu)','01:33','Hoodbaby'],['ATAKABORI (exclu)','02:30','Hoodbaby'],['CONNEXION MACABRE','02:59','OG Mahilet x Lamine Lossa'],['COUPE SPORT (exclu)','02:51','Lamine Lossa'],['PHÉNOMÈNE','02:26','KRM'],['FREESTYLE COCODY TRAP, VOL. 3','02:17','Big Chekete']],
   removeStaff:[], removeInfluencers:[], addStaff:[], extra:5},
  {primary:'roster-drea', artists:['roster-drea','roster-amekazrai','roster-arii','roster-djess','roster-zeinab','roster-noj','roster-shadochris','roster-blackkent','roster-elyaquim','roster-d2r','roster-abescar'],
   radio:[['TOXIC (exclu)','03:00','Dre A'],['WOLOSSO (exclu)','02:48','Dre A x Abescar'],['COCODY PRINCESSE (exclu)','03:00','Bad Jess x IVD x MK'],['BOUGE TON CORPS (exclu)','02:05','Arii'],['TSUNAMOUSSO','02:07','Ameka Zrai']],
   free:[['FREESTYLE BADDIES 1','01:45','Dre A'],['ÇA VA (exclu)','02:47','Arii'],['DIOR (exclu)','02:35','Ameka Zrai x Dre A'],['TATINA (exclu)','02:11','Ameka Zrai'],['Y A RIEN','02:39','Elyaquim'],['1 SON','02:38','D2R'],['1 SON','01:47','Noj'],['MILLIONS (exclu)','04:47','BigCed x Shado Chris x Black Kent'],['HENNESSY','03:22','Arii x Bad Jess x Zeinab']],
   removeStaff:[], removeInfluencers:[], addStaff:['Jonnhy'], extra:2},
  {primary:'roster-trk', artists:['roster-trk','roster-loiseaurare','roster-ogmahilet','roster-amekazrai','roster-sindika','roster-toumalewe','roster-krm'],
   radio:[['NUMERO UNO','02:52','TRK'],['NO LOVE','03:22','L’Oiseau Rare'],['MARASSE','03:01','OG Mahilet'],['DEUTCH QUALITAT','02:30','TRK'],['CONTROLLA','02:43','TRK']],
   free:[['KATIKA','02:12','TRK x L’Oiseau Rare'],['BUGATTI (exclu)','02:24','TRK'],['PHÉNOMÈNE','02:32','TRK x OG Mahilet'],['EIGHTBOY 3 (exclu)','02:13','OG Mahilet'],['BOSS (exclu)','02:43','TRK'],['JE T’AIME (exclu)','02:34','TRK'],['AKWABA','02:40','TRK x KRM'],['BACK TO BACK','02:35','KRM'],['F.A.B 1 (exclu)','01:25','Toumalewe'],['DADDY','01:15','Toumalewe'],['TCHE','02:10','Sindika x TRK']],
   removeStaff:[], removeInfluencers:[], addStaff:[], extra:5},
  {primary:'roster-sindika', artists:['roster-sindika','roster-amekazrai','roster-md','roster-purple-pix','roster-didib'],
   radio:[['FLOCON','02:06','Sindika'],['RODELA','03:44','Sindika x Didi B'],['OVO','03:00','Sindika x MD'],['NOUCHI IN PARIS','02:53','Sindika x Ameka Zrai x TRK'],['MACHIN','02:40','Sindika x Fababy']],
   free:[['OPULENCE (exclu)','02:25','Sindika'],['OMERTA','02:01','Sindika'],['PURPLE','02:39','PurppX x Sindika'],['MAISON HANTÉE (exclu)','02:30','Sindika x MD'],['SUR UN CALL (exclu)','03:05','MD'],['CONFRÉRIE','03:32','Sindika x Ameka Zrai'],['KEHOU','02:38','Sindika'],['SARAH VA DANSER (exclu)','02:07','Sindika'],['MOULOBEHI 5 (exclu)','03:10','Sindika']],
   removeStaff:[], removeInfluencers:[], addStaff:[], extra:11}
];

function apply1619(board, uuid) {
  if (board.dibyProgram1619) return false;
  board.preDiby1619 = JSON.parse(JSON.stringify(board.shows));
  // Émissions 1 et 2 inversées : Ameka Zrai le lundi 21 (créneau 1), OG Mahilet le mardi 22 (créneau 2).
  if (board.shows[0].primaryArtist === 'roster-ogmahilet') { const t = board.shows[0]; board.shows[0] = board.shows[1]; board.shows[1] = t; }
  if (!board.items.some(i => i.id === 'roster-abescar')) board.items.push({id: 'roster-abescar', type: 'artist', name: 'Abescar', media: ''});
  const strip = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();
  const normTitle = s => strip(s).replace(/\([^)]*\)/g, '').replace(/[^A-Z0-9]/g, '');
  const normCredits = s => strip(s).split(/\s+X\s+|\s*,\s*|\s+FEAT\.?\s+/).map(x => x.replace(/[^A-Z0-9]/g, '')).filter(Boolean)
    .map(x => x === 'ZRAI' ? 'AMEKAZRAI' : x === 'PURPPX' || x === 'PURPLEPIX' ? 'PURPPX' : x === 'BADJESS' ? 'JESS' : x).sort().join('+');
  const split = name => { const i = String(name).indexOf(' · '); return i < 0 ? [name, ''] : [name.slice(0, i), name.slice(i + 3)]; };
  const generic = t => ['1SON', 'EXCLU', 'SON'].includes(normTitle(t));
  const pool = board.shows.flatMap((show, s) => (show.track || []).map(t => ({t, s, used: false})));
  const report = [];
  P1619.forEach((plan, index) => {
    const show = board.shows[index];
    const out = [];
    const take = (title, duration, credits, isFree) => {
      const nt = normTitle(title), nc = normCredits(credits);
      let hit = null;
      if (generic(title)) hit = pool.find(p => !p.used && p.s === index && normCredits(split(p.t.name)[1]) === nc);
      if (!hit) hit = pool.find(p => !p.used && normTitle(split(p.t.name)[0]) === nt && normCredits(split(p.t.name)[1]) === nc);
      if (!hit) hit = pool.find(p => !p.used && p.s === index && normTitle(split(p.t.name)[0]) === nt);
      if (!hit && nt.length >= 4) hit = pool.find(p => !p.used && p.t.master && normTitle(p.t.master.fileName || '').includes(nt) && normCredits(split(p.t.name)[1]).split('+').some(a => nc.split('+').includes(a)));
      if (!hit) hit = pool.find(p => !p.used && p.s === index && generic(split(p.t.name)[0]) && normCredits(split(p.t.name)[1]) === nc);
      let t;
      if (hit) {
        hit.used = true; t = hit.t;
        if (!generic(title)) t.name = title + ' · ' + credits;
        t.duration = duration;
        report.push('E' + (index + 1) + ' = ' + t.name + (hit.s !== index ? ' (venu de E' + (hit.s + 1) + ')' : ''));
      } else {
        t = {name: title + ' · ' + credits, duration, id: uuid(), masterDeposited: false, masterReceived: false};
        report.push('E' + (index + 1) + ' + ' + t.name);
      }
      if (isFree) t.kind = 'pbo'; else delete t.kind;
      out.push(t);
    };
    plan.radio.forEach(([a, b, c]) => take(a, b, c, false));
    plan.free.forEach(([a, b, c]) => take(a, b, c, true));
    show.track = out;
    show.primaryArtist = plan.primary;
    show.artist = [...plan.artists];
    const inShow = new Set(plan.artists);
    show.free = (show.free || []).filter(f => !f.artistId || inShow.has(f.artistId));
    if (Array.isArray(show.noFreestyle)) show.noFreestyle = show.noFreestyle.filter(id => inShow.has(id));
    const drop = (list, names) => (list || []).filter(p => !names.some(n => strip(p.name).includes(strip(n))));
    show.staff = drop(show.staff, plan.removeStaff);
    show.influencer = drop(show.influencer, plan.removeInfluencers);
    show.extraSeats = {...(show.extraSeats || {}), count: plan.extra};
    for (const name of plan.addStaff) if (!(show.staff || []).some(p => strip(p.name) === strip(name))) (show.staff = show.staff || []).push({id: uuid(), name, role: ''});
  });
  pool.filter(p => !p.used).forEach(p => report.push('E' + (p.s + 1) + ' - ' + p.t.name));
  board.seminar = board.seminar || {};
  board.seminar.artistGroupOverrides = {...(board.seminar.artistGroupOverrides || {}), 'roster-ogmahilet': 'visionnaires', 'roster-hoodbaby': 'visionnaires'};
  board.dibyProgram1619 = 1;
  return report;
}

if (typeof module !== 'undefined') {
  module.exports = {apply1619, P1619};
  if (require.main === module) {
    const fs = require('node:fs');
    const {randomUUID} = require('node:crypto');
    const html = fs.readFileSync('index.html', 'utf8');
    const url = html.match(/const sharedUrl='([^']+)'/)[1];
    const apikey = html.match(/const sharedKey='([^']+)'/)[1];
    (async () => {
      for (let attempt = 0; attempt < 5; attempt++) {
        const read = await fetch(url + '&select=revision,data', {headers: {apikey}});
        if (!read.ok) throw Error('Lecture refusée ' + read.status);
        const [row] = await read.json();
        const report = apply1619(row.data, randomUUID);
        if (!report) { console.log('Déjà appliqué'); return; }
        const write = await fetch(url + '&revision=eq.' + row.revision + '&select=revision', {method: 'PATCH', headers: {apikey, 'Content-Type': 'application/json', Prefer: 'return=representation'}, body: JSON.stringify({revision: row.revision + 1, data: row.data})});
        if (!write.ok) throw Error('Écriture refusée ' + write.status);
        if ((await write.json()).length) { console.log(report.join('\n')); console.log('Programme du 16/12 19h appliqué'); return; }
      }
      throw Error('Révisions concurrentes');
    })().catch(e => { console.error(e.message); process.exitCode = 1; });
  }
}
