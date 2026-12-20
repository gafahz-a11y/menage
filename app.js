'use strict';
const $=s=>document.querySelector(s);
const LS=(k,v)=>{try{if(v===undefined)return localStorage.getItem(k);v===null?localStorage.removeItem(k):localStorage.setItem(k,v)}catch(e){return null}};
const MOIS=['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'];
const FREQ={semaine:'chaque semaine',mois:'une fois ce mois-ci',semestre:'une fois ce semestre'};
let cfg=null,feuille=null,mois=null,semaine=1,groupe=LS('groupe')||'matrice',vue='liste',personne=LS('personne');

function toast(m){const t=$('#toast');t.textContent=m;t.classList.add('on');clearTimeout(toast.t);toast.t=setTimeout(()=>t.classList.remove('on'),2600)}
function el(tag,cls,txt){const e=document.createElement(tag);if(cls)e.className=cls;if(txt!=null)e.textContent=txt;return e}

/* ---- configuration (lien d'activation #cfg=base64url({u,k,j})) ---- */
function lireCfg(){
  const h=location.hash.match(/cfg=([\w-]+)/);
  if(h){try{const j=JSON.parse(decodeURIComponent(escape(atob(h[1].replace(/-/g,'+').replace(/_/g,'/')))));
      if(j.u&&j.k&&j.j){LS('cfg',JSON.stringify(j))}}catch(e){}
    history.replaceState(null,'',location.pathname+location.search)}
  try{const c=JSON.parse(LS('cfg')||'null');return c&&c.u&&c.k&&c.j?c:null}catch(e){return null}
}
function demanderCfg(){
  return new Promise(ok=>{
    const d=$('#d-config');d.showModal();
    $('#f-config').onsubmit=()=>{
      const u=$('#c-url').value.trim().replace(/\/+$/,''),k=$('#c-cle').value.trim(),j=$('#c-jeton').value.trim();
      LS('cfg',JSON.stringify({u,k,j}));ok({u,k,j})};
  });
}

/* ---- accès à la base ---- */
async function rpc(nom,args){
  const r=await fetch(cfg.u+'/rest/v1/rpc/'+nom,{method:'POST',headers:{'apikey':cfg.k,'Content-Type':'application/json'},body:JSON.stringify(Object.assign({p_jeton:cfg.j},args||{}))});
  if(!r.ok){let m='';try{m=(await r.json()).message||''}catch(e){}
    const e=new Error(m||('Erreur '+r.status));e.status=r.status;throw e}
  return r.json();
}
function etat(t,mauvais){const e=$('#etat');e.textContent=t;e.style.color=mauvais?'#ffd28a':''}

/* ---- données ---- */
const cle=(p,t,z)=>p+'|'+t+'|'+z;
function faits(){const m=new Map();for(const f of feuille.faits)m.set(cle(f.periode,f.tache,f.zone),f);return m}
function periodeDe(freq){
  if(freq==='semaine')return feuille.mois+'-S'+semaine;
  if(freq==='mois')return feuille.mois;
  return feuille.semestre;
}
function titreMois(m){const [a,n]=m.split('-');return MOIS[+n-1]+' '+a}
function decaler(m,d){let [a,n]=m.split('-').map(Number);n+=d;while(n>12){n-=12;a++}while(n<1){n+=12;a--}return a+'-'+String(n).padStart(2,'0')}
const nomPers=id=>(feuille.personnes.find(p=>p.id===id)||{nom:id}).nom;

async function charger(silencieux){
  try{
    feuille=await rpc('menage_feuille',mois?{p_mois:mois}:{});
    mois=feuille.mois;
    etat(silencieux?$('#etat').textContent:'À jour');
    if(!silencieux)etat('À jour');
    rendre();
    if(vue==='liste'&&feuille.semaine_courante&&!charger.sem){semaine=feuille.semaine_courante;charger.sem=1;rendre()}
  }catch(e){
    if(e.status===401||e.status===403||/acc[eè]s|jeton/i.test(e.message)){etat('Code refusé',true);ouvrirCfg()}
    else etat('Hors ligne – réessai…',true);
  }
}
async function ouvrirCfg(){LS('cfg',null);cfg=await demanderCfg();charger()}

/* ---- rendu ---- */
function rendre(){
  if(!feuille)return;
  $('#titre').textContent=titreMois(feuille.mois);
  $('#qui').textContent='👤 '+(personne?nomPers(personne):'Choisir…');
  $('#v-liste').hidden=vue!=='liste';$('#v-bilan').hidden=vue!=='bilan';$('#v-histo').hidden=vue!=='histo';
  document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('actif',b.dataset.vue===vue));
  if(vue==='liste')rendreListe();
}
function rendreSemaines(){
  const s=$('#semaines');s.replaceChildren();
  for(let i=1;i<=4;i++){const b=el('button',(i===semaine?'actif ':'')+(i===feuille.semaine_courante?'courante':''),'Sem. '+i);
    b.onclick=()=>{semaine=i;rendre()};s.append(b)}
  document.querySelectorAll('.regroupe button').forEach(b=>b.classList.toggle('actif',b.dataset.g===groupe));
}
function ligne(tache,zone,F){
  const p=periodeDe(tache.frequence),f=F.get(cle(p,tache.id,zone.id));
  const b=el('button','case'+(f?' fait':''));
  b.append(el('span','b',f?'✓':''));
  const l=el('span','l',groupe==='zone'?tache.libelle:zone.nom);
  if(tache.frequence!=='semaine')l.append(el('span','tag',tache.frequence==='mois'?'mois':'semestre'));
  b.append(l);
  if(f)b.append(el('span','par',nomPers(f.par)));
  b.onclick=()=>cocher(p,tache.id,zone.id,b);
  return b;
}
const COURT={'cuisine':'Cuisine','entree-couloir':'Entrée','salon':'Salon','toilettes-rdc':'WC RDC','escalier':'Escalier','couloir-etage':'Couloir étage','sdb-enfant':'SdB enfants','chambre-clement':'Ch. Clément','chambre-lea':'Ch. Léa','chambre-parents':'Ch. parents','sdb-parents':'SdB parents','combles':'Combles'};
function rendreMatrice(F,C){
  const T=feuille.taches,Z=feuille.zones;
  const w=el('div','matrice'),t=el('table'),hd=el('tr');
  hd.append(el('th','coin'));
  for(const z of Z){const th=el('th','zh');const s=el('span',null,COURT[z.id]||z.nom);th.title=z.nom;th.append(s);th.onclick=()=>toast(z.nom);hd.append(th)}
  t.append(hd);
  for(const ta of T){
    const tr=el('tr'),lab=el('th','tl');
    const zs=Z.filter(z=>ta.zones.includes(z.id));
    const fa=zs.filter(z=>F.has(cle(periodeDe(ta.frequence),ta.id,z.id))).length;
    const s=el('span',null,ta.libelle);lab.append(s);
    if(ta.frequence!=='semaine')lab.append(el('span','tag',ta.frequence==='mois'?'mois':'sem.'));
    lab.append(el('small',null,fa+'/'+zs.length));
    lab.onclick=()=>toast(ta.libelle);tr.append(lab);
    for(const z of Z){
      const td=el('td');
      if(ta.zones.includes(z.id)){
        const p=periodeDe(ta.frequence),f=F.get(cle(p,ta.id,z.id));
        const b=el('button','mc'+(f?' fait':''),f?(nomPers(f.par)[0]||'✓'):'');
        b.setAttribute('aria-label',ta.libelle+' – '+z.nom);
        b.onclick=()=>cocher(p,ta.id,z.id,b);td.append(b);
      }else td.append(el('span','na','·'));
      tr.append(td);
    }
    t.append(tr);
  }
  w.append(t);C.append(w);
}
function rendreListe(){
  rendreSemaines();
  const F=faits(),C=$('#contenu');C.replaceChildren();
  const T=feuille.taches,Z=feuille.zones;
  if(groupe==='matrice')rendreMatrice(F,C);
  else if(groupe==='zone'){
    for(const z of Z){
      const ts=T.filter(t=>t.zones.includes(z.id));if(!ts.length)continue;
      const fa=ts.filter(t=>F.has(cle(periodeDe(t.frequence),t.id,z.id))).length;
      const c=el('div','carte'),h=el('h3',null,z.nom);h.append(el('small',null,fa+'/'+ts.length));c.append(h);
      for(const t of ts)c.append(ligne(t,z,F));C.append(c);
    }
  }else{
    for(const t of T){
      const zs=Z.filter(z=>t.zones.includes(z.id));
      const fa=zs.filter(z=>F.has(cle(periodeDe(t.frequence),t.id,z.id))).length;
      const c=el('div','carte'),h=el('h3',null,t.libelle);h.append(el('small',null,fa+'/'+zs.length));c.append(h);
      for(const z of zs)c.append(ligne(t,z,F));C.append(c);
    }
  }
}
async function cocher(p,t,z,bouton){
  if(!personne){await choisirPersonne();if(!personne)return}
  const k=cle(p,t,z),i=feuille.faits.findIndex(f=>cle(f.periode,f.tache,f.zone)===k);
  const sauve=feuille.faits.slice();
  if(i>=0)feuille.faits.splice(i,1);else feuille.faits.push({periode:p,tache:t,zone:z,par:personne,le:new Date().toISOString()});
  rendreListe();
  try{await rpc('menage_cocher',{p_periode:p,p_tache:t,p_zone:z,p_personne:personne});etat('Enregistré ✓');majRappel();charger(true)}
  catch(e){feuille.faits=sauve;rendreListe();toast('Pas enregistré : '+e.message)}
}

/* ---- rappels (affichés dans l'appli) ---- */
async function majRappel(){
  const S=$('#rappel');
  try{
    const r=await rpc('menage_rappel');
    const bloc=[];
    const jours=r.jours_sans_case;
    if(jours===null||jours>=3)bloc.push(jours===null?'Aucune case cochée pour l’instant.':'Rien n’a été coché depuis '+jours+' jours.');
    const rest=r.hebdo.restantes;
    const dimanche=r.recap_du_dimanche;
    S.replaceChildren();
    const msgs=[];
    if(rest.length&&(dimanche||jours>=3||jours===null)){
      const n=rest.reduce((a,x)=>a+x.restant,0);
      msgs.push(['Il reste '+n+' case'+(n>1?'s':'')+' cette semaine'+(dimanche?' (récap du dimanche soir)':''),rest.slice(0,6).map(x=>x.libelle+' ('+x.restant+')')]);
    }
    if(bloc.length&&!msgs.length)msgs.push([bloc[0],[]]);
    else if(bloc.length)msgs[0][0]=bloc[0]+' '+msgs[0][0];
    if(!msgs.length){S.hidden=true;return}
    const d=el('div','rappel');d.append(el('b',null,'⏰ '+msgs[0][0]));
    if(msgs[0][1].length){const u=el('ul');msgs[0][1].forEach(x=>u.append(el('li',null,x)));d.append(u)}
    S.append(d);S.hidden=false;
  }catch(e){S.hidden=true}
}

/* ---- bilan & historique ---- */
function barre(f,a){const b=el('div','barre'),i=el('i');i.style.width=(a?Math.round(100*f/a):0)+'%';b.append(i);return b}
function ligneBilan(nom,f,a){const d=el('div','ligne-b');d.append(el('span',null,nom),el('b',null,f+'/'+a),barre(f,a));return d}
async function rendreBilan(){
  const S=$('#v-bilan');S.replaceChildren(el('div','vide','Chargement…'));
  try{
    const b=await rpc('menage_bilan',{p_mois:mois});S.replaceChildren();
    const c=el('div','carte');c.append(el('div','gros',(b.attendu?Math.round(100*b.fait/b.attendu):0)+' %'));
    c.append(ligneBilan('Cases du mois (hebdo + mensuel)',b.fait,b.attendu));
    c.append(ligneBilan('Semestre ('+b.semestre.periode+')',b.semestre.fait,b.semestre.attendu));S.append(c);
    const sect=(titre,l)=>{const d=el('div','carte');d.append(el('h3',null,titre));l.forEach(x=>d.append(x));S.append(d)};
    sect('Par personne',b.par_personne.map(p=>ligneBilan(p.nom,p.fait,b.fait||1)));
    sect('Par semaine',b.par_semaine.map(s=>ligneBilan('Semaine '+s.semaine,s.fait,s.attendu)));
    sect('Par pièce',b.par_zone.map(z=>ligneBilan(z.nom,z.fait,z.attendu)));
    sect('Par tâche',b.par_tache.map(t=>ligneBilan(t.libelle,t.fait,t.attendu)));
  }catch(e){S.replaceChildren(el('div','vide','Impossible de charger le bilan.'))}
}
async function rendreHisto(){
  const S=$('#v-histo');S.replaceChildren(el('div','vide','Chargement…'));
  try{
    const h=await rpc('menage_historique',{p_nb:12});S.replaceChildren();
    if(!h.length)S.append(el('div','vide','Aucun mois enregistré.'));
    for(const m of h){
      const c=el('div','carte'),hh=el('h3',null,titreMois(m.mois));hh.append(el('small',null,m.fait+'/'+m.attendu));c.append(hh);
      c.append(ligneBilan('Réalisé',m.fait,m.attendu));
      for(const p of m.par_personne)c.append(ligneBilan(p.nom,p.fait,m.fait||1));
      c.onclick=()=>{mois=m.mois;charger.sem=0;semaine=1;vue='liste';charger()};
      S.append(c);
    }
  }catch(e){S.replaceChildren(el('div','vide','Impossible de charger l’historique.'))}
}

/* ---- personne ---- */
function choisirPersonne(){
  return new Promise(ok=>{
    const d=$('#d-personne'),z=$('#choix-personne');z.replaceChildren();
    for(const p of feuille.personnes){const b=el('button','choix',p.nom);b.type='button';
      b.onclick=()=>{personne=p.id;LS('personne',p.id);d.close();rendre();ok(p.id)};z.append(b)}
    d.onclose=()=>ok(personne);d.showModal();
  });
}

/* ---- démarrage ---- */
document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>{vue=b.dataset.vue;rendre();if(vue==='bilan')rendreBilan();if(vue==='histo')rendreHisto()});
document.querySelectorAll('.regroupe button').forEach(b=>b.onclick=()=>{groupe=b.dataset.g;LS('groupe',groupe);rendre()});
$('#prec').onclick=()=>{mois=decaler(mois,-1);charger.sem=1;semaine=1;charger();if(vue==='bilan')rendreBilan()};
$('#suiv').onclick=()=>{mois=decaler(mois,1);charger.sem=1;semaine=1;charger();if(vue==='bilan')rendreBilan()};
$('#qui').onclick=choisirPersonne;
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&cfg){charger(true);majRappel()}});
setInterval(()=>{if(!document.hidden&&cfg&&vue==='liste')charger(true)},30000);
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
(async()=>{
  cfg=lireCfg()||await demanderCfg();
  await charger();
  if(feuille&&!personne)choisirPersonne();
  majRappel();
})();
