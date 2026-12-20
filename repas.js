'use strict';
/* ===== Onglet Repas : menus des soirs, courses, préparation du dimanche ===== */
let rep=null,repSous='menus',repAlt=[],repVus=[],repJour=null,repArme=false,repServ='soir';
const CAT={viande:['Viande','#c0563b'],poisson:['Poisson','#3b7fc0'],vege:['Végé','#4a9a52'],leger:['Léger','#d09a2a'],apero:['Apéro','#8a63b8']};
const RAYONS=['boucher','poissonier','primeur','supermarché','picard'];
const MOIS_C=['janv.','févr.','mars','avr.','mai','juin','juil.','août','sept.','oct.','nov.','déc.'];
const dateLocale=s=>{const [a,m,j]=s.split('-').map(Number);return new Date(a,m-1,j)};
const iso=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const jc=s=>{const d=dateLocale(s);return d.getDate()+' '+MOIS_C[d.getMonth()]};
const titreSemaine=()=>rep?('Semaine du '+jc(rep.debut)):'Repas';
function decalerSemaine(n){const d=dateLocale(rep.debut);d.setDate(d.getDate()+7*n);repSous='menus';chargerRepas(iso(d))}

async function chargerRepas(debut){
  try{rep=await rpc('repas_semaine',debut?{p_debut:debut}:{});etat('À jour')}
  catch(e){etat('Hors ligne – réessai…',true);if(!rep)return}
  rendre();
}
async function rafraichirRepas(){
  if(!rep||document.querySelector('#d-plat[open]'))return;
  try{rep=await rpc('repas_semaine',{p_debut:rep.debut});rendre()}catch(e){}
}
async function agir(nom,args){
  try{rep=await rpc(nom,Object.assign({p_debut:rep.debut},args));etat('Enregistré ✓');rendre();return true}
  catch(e){toast('Pas enregistré : '+e.message);return false}
}

/* ---- rendu ---- */
function rendreRepas(){
  const S=$('#v-repas');S.replaceChildren();
  if(!rep){S.append(el('div','vide','Chargement…'));return}
  const sous=el('div','semaines');
  for(const [k,t] of [['menus','Menus'],['courses','Courses'],['dimanche','Dimanche']]){
    const b=el('button',k===repSous?'actif':'',t);b.onclick=()=>{repSous=k;rendreRepas()};sous.append(b)}
  S.append(sous);
  if(!rep.existe){
    const v=el('div','vide');
    v.append(el('p',null,'Pas encore de menus pour cette semaine.'));
    const b=el('button','primaire','Proposer les repas du soir');b.onclick=async()=>{b.disabled=true;b.textContent='Je cherche…';await agir('repas_proposer',{})};
    v.append(b);S.append(v);return;
  }
  if(repSous==='menus')menus(S);else if(repSous==='courses')vueCourses(S);else vueDimanche(S);
}
function puceCat(c){const [t,col]=CAT[c]||[c,'#888'];const s=el('span','cat',t);s.style.setProperty('--c',col);return s}
function menus(S){
  rep.jours.forEach((j,i)=>{
    const c=el('div','rjour');
    const gauche=el('div','rhaut');
    gauche.append(el('b',null,j.jour),el('small',null,jc(j.date)));
    c.append(gauche);
    const corps=el('button','rplat'+(j.plat||j.libre?'':' vide-p'));
    if(j.plat){corps.append(el('span','rnom',j.plat.nom),puceCat(j.plat.categorie));if(j.libre)corps.append(el('small','rorig',j.libre))}
    else if(j.libre){corps.append(el('span','rnom',j.libre),el('span','cat libre','libre'))}
    else corps.append(el('span','rnom','Rien de prévu – toucher pour choisir'));
    corps.onclick=()=>ouvrirSheet(i,'soir');
    c.append(corps);
    const fl=el('div','rfl');
    const h=el('button',null,'▲');h.setAttribute('aria-label','Intervertir avec '+(i>0?rep.jours[i-1].jour:''));h.disabled=i===0;h.onclick=()=>agir('repas_echanger',{p_jour1:i,p_jour2:i-1});
    const b=el('button',null,'▼');b.setAttribute('aria-label','Intervertir avec '+(i<6?rep.jours[i+1].jour:''));b.disabled=i===6;b.onclick=()=>agir('repas_echanger',{p_jour1:i,p_jour2:i+1});
    fl.append(h,b);c.append(fl);
    const m=j.midi,mb=el('button','rmidi'+(m?'':' vide-p'));
    mb.append(el('b',null,'Midi'));
    if(m&&m.plat){mb.append(el('span','rnom',m.plat.nom));if(m.libre&&m.libre!==m.plat.nom)mb.append(el('small','rorig',m.libre))}
    else if(m&&m.libre)mb.append(el('span','rnom',m.libre));
    else mb.append(el('span','rnom','+ ajouter'));
    mb.onclick=()=>ouvrirSheet(i,'midi');
    c.append(mb);
    S.append(c);
  });
  const r=el('button','secondaire','↻ Nouvelle proposition pour toute la semaine');
  r.onclick=async()=>{
    if(!repArme){repArme=true;r.textContent='Appuyer encore pour tout remplacer';r.classList.add('arme');setTimeout(()=>{repArme=false;if(r.isConnected){r.textContent='↻ Nouvelle proposition pour toute la semaine';r.classList.remove('arme')}},4000);return}
    repArme=false;r.disabled=true;await agir('repas_proposer',{p_regenerer:true});
  };
  S.append(r);
  S.append(el('p','aide','Toucher un soir pour changer le plat, l’échanger avec un autre soir ou écrire un texte libre (resto, invités…). ▲ ▼ échangent avec le soir voisin. La ligne « Midi » est facultative : plat de la liste ou texte libre (reste, sandwich, resto…).'));
}

/* ---- feuille de choix d'un soir ---- */
function ouvrirSheet(i,serv){repJour=i;repServ=serv||'soir';repAlt=[];repVus=[];construireSheet();$('#d-plat').showModal();autres()}
const rpcChanger=()=>repServ==='midi'?'repas_changer_midi':'repas_changer';
async function autres(){
  const faire=()=>rpc('repas_alternatives',{p_debut:rep.debut,p_jour:repJour,p_n:6,p_exclure:repVus});
  try{
    let a=await faire();
    if(!a.length&&repVus.length){repVus=[];a=await faire()}
    repAlt=a;repVus=repVus.concat(a.map(x=>x.id));
  }catch(e){repAlt=[]}
  if(document.querySelector('#d-plat[open]'))majAlt();
}
function fermerSheet(){$('#d-plat').close()}
function construireSheet(){
  const j0=rep.jours[repJour],midi=repServ==='midi',S=$('#sheet');S.replaceChildren();
  const j=midi?(j0.midi||{}):j0;
  S.append(el('h2',null,j0.jour+(midi?' midi':' soir')));
  S.append(el('p','aide',j.plat?j.plat.nom:(j.libre||'Rien de prévu')));
  S.append(el('h3',null,'Autres idées'));
  S.append(Object.assign(el('div','alts'),{id:'alts'}));
  const rr=el('button','secondaire','↻ Autres idées');rr.onclick=()=>{$('#alts').replaceChildren(el('span','aide','…'));autres()};S.append(rr);
  const det=el('details');det.append(el('summary',null,'Toute la liste'));
  const q=el('input');q.type='search';q.placeholder='Chercher un plat';
  const L=el('div','alts');det.append(q,L);
  const dansSemaine=new Set(rep.jours.flatMap(x=>[x.plat&&x.plat.id,x.midi&&x.midi.plat&&x.midi.plat.id]));
  const rempl=()=>{L.replaceChildren();const t=q.value.trim().toLowerCase();
    for(const p of rep.catalogue){if(t&&!p.nom.toLowerCase().includes(t))continue;
      const b=el('button','alt',p.nom+(dansSemaine.has(p.id)?'  ✓ déjà cette semaine':''));b.onclick=()=>choisir(p.id);L.append(b)}};
  q.oninput=rempl;rempl();S.append(det);
  if(!midi){
    S.append(el('h3',null,'Intervertir avec'));
    const sw=el('div','alts');
    rep.jours.forEach((x,k)=>{if(k===repJour)return;
      const b=el('button','alt',x.jour.slice(0,3)+'. · '+(x.plat?x.plat.nom:(x.libre||'—')));
      b.onclick=async()=>{if(await agir('repas_echanger',{p_jour1:repJour,p_jour2:k}))fermerSheet()};sw.append(b)});
    S.append(sw);
  }
  S.append(el('h3',null,'Texte libre'));
  const l=el('div','libreligne');const li=el('input');li.placeholder=midi?'Reste, sandwich, resto…':'Resto, chez Kristel, invités…';li.maxLength=80;li.value=j.plat?'':(j.libre||'');
  const ecrire=async t=>{if(!t.trim())return;if(await agir(rpcChanger(),{p_jour:repJour,p_libre:t}))fermerSheet()};
  const ok=el('button','secondaire','OK');ok.onclick=()=>ecrire(li.value);
  l.append(li,ok);S.append(l);
  if(midi){const rap=el('div','alts rapide');for(const t of ['Restes','Sandwich','Resto','Dehors / pique-nique']){const b=el('button','alt',t);b.onclick=()=>ecrire(t);rap.append(b)}S.append(rap)}
  const v=el('button','secondaire',midi?'Vider ce midi':'Vider ce soir');v.onclick=async()=>{if(await agir(rpcChanger(),{p_jour:repJour}))fermerSheet()};
  const f=el('button','primaire','Fermer');f.onclick=fermerSheet;
  S.append(v,f);
  majAlt();
}
function majAlt(){
  const A=$('#alts');if(!A)return;A.replaceChildren();
  if(!repAlt.length){A.append(el('span','aide','Aucune autre idée disponible.'));return}
  for(const p of repAlt){const b=el('button','alt',p.nom);b.append(puceCat(p.categorie));if(p.recent){b.append(el('span','cat libre','déjà vu récemment'))}b.onclick=()=>choisir(p.id);A.append(b)}
}
async function choisir(id){if(await agir(rpcChanger(),{p_jour:repJour,p_plat:id}))fermerSheet()}

/* ---- courses ---- */
function fmtQ(q,u){
  q=Math.round(q*100)/100;
  if(u==='g'&&q>=1000)return String(q/1000).replace('.',',')+' kg';
  if(u==='ml'&&q>=1000)return String(q/1000).replace('.',',')+' L';
  if(u==='u')return String(q).replace('.',',');
  const pl=['boîte','tranche','sachet','botte','paquet','pot','morceau'].includes(u)&&q>1?'s':'';
  return String(q).replace('.',',')+' '+u+pl;
}
function listeCourses(){
  const m=new Map();
  for(const j of rep.jours)for(const p of [j.plat,j.midi&&j.midi.plat]){if(!p)continue;
    for(const [nom,q,u,r] of p.ingredients){
      const k=r+'|'+nom+'|'+u;const e=m.get(k)||{k,r,nom,u,q:0,plats:new Set()};
      e.q+=q;e.plats.add(p.nom);m.set(k,e)}}
  return [...m.values()];
}
const cleAchats=()=>'achats-'+rep.debut;
function achetes(){try{return new Set(JSON.parse(LS(cleAchats())||'[]'))}catch(e){return new Set()}}
function vueCourses(S){
  const L=listeCourses(),A=achetes();
  if(!L.length){S.append(el('div','vide','Aucun plat choisi : pas de courses.'));return}
  S.append(el('p','aide','Les courses comptent les plats du soir et ceux de la liste choisis le midi (quantités pour 4).'));
  const tete=el('div','ctete');tete.append(el('b',null,A.size>0?([...A].filter(k=>L.some(x=>x.k===k)).length+' / '+L.length+' achetés'):L.length+' articles'));
  const p=el('button','secondaire','Partager la liste');p.onclick=()=>partager(L);tete.append(p);S.append(tete);
  for(const r of RAYONS){
    const it=L.filter(x=>x.r===r).sort((a,b)=>a.nom.localeCompare(b.nom,'fr'));if(!it.length)continue;
    const c=el('div','carte');c.append(el('h3',null,r[0].toUpperCase()+r.slice(1)));
    for(const x of it){
      const b=el('button','case'+(A.has(x.k)?' fait':''));
      b.append(el('span','b',A.has(x.k)?'✓':''));
      const l=el('span','l',x.nom);const sub=el('small','csub',[...x.plats].join(', '));l.append(sub);b.append(l,el('b','qte',fmtQ(x.q,x.u)));
      b.onclick=()=>{const s=achetes();s.has(x.k)?s.delete(x.k):s.add(x.k);LS(cleAchats(),JSON.stringify([...s]));rendreRepas()};
      c.append(b)}
    S.append(c);
  }
  const rz=el('button','secondaire','Tout décocher');rz.onclick=()=>{LS(cleAchats(),'[]');rendreRepas()};S.append(rz);
}
function partager(L){
  let t='Courses – semaine du '+jc(rep.debut)+'\n';
  for(const r of RAYONS){const it=L.filter(x=>x.r===r).sort((a,b)=>a.nom.localeCompare(b.nom,'fr'));if(!it.length)continue;
    t+='\n'+r[0].toUpperCase()+r.slice(1)+'\n'+it.map(x=>'- '+x.nom+' : '+fmtQ(x.q,x.u)).join('\n')+'\n'}
  if(navigator.share){navigator.share({title:'Courses',text:t}).catch(()=>{})}
  else if(navigator.clipboard){navigator.clipboard.writeText(t).then(()=>toast('Liste copiée'),()=>toast('Copie impossible'))}
  else toast('Partage impossible sur ce navigateur');
}

/* ---- dimanche ---- */
function vueDimanche(S){
  const items=[];
  rep.jours.forEach((j,i)=>{if(i<2)return;
    if(j.plat&&j.plat.prepa)items.push([j,j.plat.prepa,j.plat.nom,''])
    if(j.midi&&j.midi.plat&&j.midi.plat.prepa)items.push([j,j.midi.plat.prepa,j.midi.plat.nom,' midi'])});
  const c=el('div','carte');c.append(el('h3',null,'À préparer dimanche'));
  if(!items.length)c.append(el('div','vide','Rien de spécial à préparer cette semaine.'));
  for(const [j,t,nom,serv] of items){
    const d=el('div','prep');d.append(el('b',null,t));d.append(el('small',null,'Pour '+j.jour.toLowerCase()+serv+' : '+nom));c.append(d)}
  S.append(c);
  const astuces=[];
  const avec=pref=>rep.jours.filter((j,i)=>i>=1&&j.plat&&j.plat.ingredients.some(x=>x[0].toLowerCase().startsWith(pref))).length;
  if(avec('riz')>=2)astuces.push('Riz au menu plusieurs soirs : cuisez-en une grande casserole (se garde 2 jours au frigo).');
  if(avec('salade')>=3)astuces.push('Plusieurs salades cette semaine : lavez-les et essorez-les d’un coup, elles se gardent dans un torchon au frigo.');
  if(avec('pommes de terre')>=3)astuces.push('Pommes de terre au menu plusieurs soirs : épluchez-les d’avance et gardez-les dans l’eau fraîche.');
  if(astuces.length){const a=el('div','carte');a.append(el('h3',null,'Astuces'));for(const t of astuces)a.append(el('div','prep',t));S.append(a)}
  const sa=rep.jours.filter((j,i)=>i<=1&&(j.plat||j.midi));
  if(sa.length){const d=el('div','carte');d.append(el('h3',null,'Ce week-end'));
    for(const j of sa){
      const mn=j.midi&&(j.midi.plat?j.midi.plat.nom:j.midi.libre);
      if(mn)d.append(el('div','prep',j.jour+' midi : '+mn));
      if(j.plat)d.append(el('div','prep',j.jour+' soir : '+j.plat.nom))}
    S.append(d)}
}
