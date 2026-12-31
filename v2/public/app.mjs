import {MODULES,eligible,today,visibleStage,upcoming,remaining,PRICES,addYears} from './model.mjs'
import {esc,dateFr,money,icon,share,toast,modal,closeModal} from './ui.mjs'
import {actor,state,run,choose,selected,refresh,reset,demo} from './db.mjs'
import {dashboard} from './dashboard.mjs'
import {annuaire} from './annuaire.mjs'
const $=s=>document.querySelector(s),root=$('#principal')
const logo=`<a href="#/" class="brand" aria-label="Vital Protect · Accueil"><span><img src="images/logo.png" alt=""></span><b>VITAL<span>PROTECT</span></b></a>`
const nav=[['','Accueil'],['methode','La méthode'],['stages','Stages'],['reseau','Formateurs'],['entreprises','Entreprises'],['devenir','Devenir formateur']]
const headings={stage:'Stage',formateur:'Profil formateur',admin:'Administration',espace:'Espace formateur',contact:'Contact'}
const btn=(href,label,style='',i='arrow')=>`<a href="#/${href}" class="btn ${style}">${label} ${icon(i)}</a>`
const getMod=id=>MODULES.find(m=>m.id===id)
const byId=id=>state.trainers.find(t=>t.id===id)
const address=t=>`${esc(t.city)} (${esc(t.zip.slice(0,2))})`
const goTo=(name,id)=>`#/${name}/${encodeURIComponent(id)}`
const routes=()=>location.hash.replace(/^#\/?/,'').split('/').map(x=>{try{return decodeURIComponent(x)}catch{return ''}})
const normalize=v=>String(v||'').trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
const upcomingStages=()=>state.stages.filter(s=>['published','full'].includes(s.status)&&visibleStage(state,s)&&upcoming(s)).sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time))
const img=(file,alt='',cls='')=>`<img src="images/${file}" alt="${esc(alt)}" class="${cls}">`
function header(page){
 $('#site-header').innerHTML=`<div class="wrap bar">${logo}<nav id="links">${nav.map(([key,l])=>`<a href="#/${key}" ${key===page?'aria-current="page"':''}>${l}</a>`).join('')}</nav>
 <a class="account" href="#/espace">${icon('user')} <span>Mon espace</span></a><button type="button" class="menu" aria-label="Menu" aria-expanded="false">${icon('menu')}</button></div>`
 $('.menu').onclick=e=>{let u=$('#links').classList.toggle('open');e.currentTarget.setAttribute('aria-expanded',u)}
 $('#links').onclick=()=>{$('#links').classList.remove('open');$('.menu').setAttribute('aria-expanded','false')}
 $('#site-footer').innerHTML=`<div class="wrap foot">${logo}<div class="row"><a href="#/stages">Stages</a><a href="#/devenir">Devenir formateur</a><a href="#/contact">Contact</a>${demo||actor.role==='admin'?'<a href="#/admin">Administration</a>':''}${!demo&&actor.role!=='guest'?'<button data-cmd="logout">Déconnexion</button>':''}</div></div>`
 if(demo){
  $('#banner').hidden=false
  $('#banner').innerHTML=`<div class="wrap demo"><span>Version de test <span>· Données fictives, enregistrées dans ce navigateur</span></span><button data-cmd="demo">Tester les rôles ${icon('down')}</button></div>`
 }else{
  $('#banner').hidden=false
  $('#banner').innerHTML=`<div class="wrap demo pilot"><span>Version pilote <span>· Données partagées · Aucun paiement en ligne</span></span>${actor.role==='guest'?'<a href="#/espace">Connexion</a>':'<button data-cmd="logout">Déconnexion</button>'}</div>`
 }
}
function hero(){
 return `<section class="hero"><picture><source media="(max-width:620px)" srcset="images/vital-protect-slide-2.webp">${img('visuel-mise-distance.webp','Exercice de mise à distance lors d’un stage de self-défense')}</picture><div class="wrap"><div class="hero-copy"><div class="eyebrow">Sécurité personnelle</div>
 <h1>Prévenir, éviter,<br><em>réagir.</em></h1>
 <p>Des stages de self-défense accessibles à tous, animés partout en France par les formateurs du réseau Vital Protect.</p>
 <div class="row">${btn('stages','Trouver un stage')}${btn('devenir','Devenir formateur','glass','chevron')}</div></div></div></section>`
}
const heading=(label,title,descr='',more='')=>`<div class="heading"><div><div class="eyebrow">${label}</div><h2>${title}</h2>${descr?`<p>${descr}</p>`:''}</div>${more}</div>`
const pageTitle=(label,title,descr='')=>`<div class="titleblock"><div class="eyebrow">${label}</div><h1>${title}</h1>${descr?`<p>${descr}</p>`:''}</div>`
function stageCard(s){
 const m=getMod(s.module),t=byId(s.trainerId),left=remaining(state,s),d=new Date(s.date+'T12:00Z')
 const month=d.toLocaleDateString('fr-FR',{month:'short',timeZone:'Europe/Paris'}).replace('.','')
 return `<a href="${goTo('stage',s.id)}" class="event"><div class="cover">${img(m.image)}<div class="date"><b>${d.getUTCDate()}</b>${month}</div>
 <span class="tag">${m.short}</span></div><div class="ev-copy"><div class="row location">${icon('mapPin')}${address(s)}</div>
 <h3>${m.id==='pro'?'Situations tendues en milieu professionnel':'Prévenir, éviter, réagir'}</h3>
 <p>${esc(t.name)} · ${esc(s.time.replace(':',' h '))} · 3 h</p>
 <div class="ev-bottom"><strong>${s.price?money(s.price):'Gratuit'}</strong><span>${left?left+' place'+(left>1?'s':''):'Complet'}</span>${icon('arrow')}</div></div></a>`
}
const cards=items=>items.length?`<div class="events">${items.map(stageCard).join('')}</div>`:`<div class="card empty">Aucun stage à venir pour cette sélection. <a href="#/reseau">Trouver un formateur</a></div>`
const home=()=>`${hero()}<section class="wrap section">${heading('Agenda du réseau','Prochains stages','',btn('stages','Voir tout l’agenda','text'))}${cards(upcomingStages().slice(0,3))}</section>
 <div class="wrap feature">${img('photo-test-reseau-formateur.jpg','Le réseau Vital Protect')}<div><div class="eyebrow">Le réseau</div><h2>Un formateur près de chez vous</h2><p>Consultez la carte, découvrez les spécialités de chaque intervenant et contactez-le pour organiser un stage.</p>${btn('reseau','Explorer la carte','glass','mapPin')}</div></div>
 <section class="wrap section">${heading('La méthode','Trois formats de stage','Chaque module dure trois heures. Le formateur adapte les exercices au groupe dans le cadre du programme commun.')}${programmes()}</section>`
function programmes(){return `<div class="programmes">${MODULES.map(m=>`<article class="card"><span class="eyebrow">${m.short} · 3 h</span><h3>${m.audience}</h3><p>${m.description}</p><details><summary>Objectifs du stage</summary><ul>${m.objectives.map(o=>`<li>${o}</li>`).join('')}</ul></details>${btn('stages/'+m.id,'Voir les dates','text')}</article>`).join('')}</div>`}
function agenda(route){
 root.innerHTML=`<div class="wrap section">${pageTitle('Agenda national','Trouver un stage','Choisissez votre date et inscrivez-vous ici. Le règlement se fait directement auprès de l’organisateur.')}
 <form id="filters" class="filters card"><label class="field">Ville ou code postal<input name="q" placeholder="Montélimar, 26…" type="search" maxlength="80"></label><label class="field">Module<select name="module"><option value="">Tous les modules</option>${MODULES.map(m=>`<option value="${m.id}" ${route[1]===m.id?'selected':''}>${m.short} · ${m.id==='pro'?'Entreprise':'Grand public'}</option>`).join('')}</select></label>
 <label class="field">À partir du<input type="date" name="date" min="${today()}"></label><button type="button" class="btn secondary" id="clear">Effacer</button></form>
 <div class="searchresult"><b aria-live="polite" id="count"></b><label><input id="free" type="checkbox"> Places disponibles</label></div><div id="results"></div></div>`
 const f=$('#filters')
 function filter(){
  const {q,module,date}=Object.fromEntries(new FormData(f)),z=normalize(q)
  const list=upcomingStages().filter(s=>(!z||normalize(s.city).includes(z)||s.zip.startsWith(z)||normalize(byId(s.trainerId).name).includes(z))&&(!module||s.module===module)&&(!date||s.date>=date)&&(!$('#free').checked||remaining(state,s)))
  $('#count').textContent=list.length+(list.length>1?' stages':' stage')
  $('#results').innerHTML=cards(list)
 }
 f.onsubmit=e=>{e.preventDefault();filter()};f.oninput=filter;$('#free').onchange=filter;$('#clear').onclick=()=>{f.reset();f.elements.module.value='';$('#free').checked=false;filter()};filter()
}
const contactLinks=t=>`<div class="row">${t.email?`<a class="btn secondary small" href="mailto:${esc(encodeURIComponent(t.email).replace('%40','@'))}">${icon('mail')} Écrire</a>`:''}${t.phone?`<a class="btn secondary small" href="tel:${esc(t.phone.replace(/[^\d+]/g,''))}">${icon('phone')} ${esc(t.phone)}</a>`:''}</div>`
const initials=t=>t.name.trim().split(/\s+/).slice(0,2).map(p=>p[0]).join('')
const portrait=t=>`<span class="portrait">${t.photo?`<img src="${esc(t.photo)}" alt="">`:esc(initials(t))}</span>`
const shareBtn=()=>`<button class="btn secondary small" data-cmd="share">${icon('share')} Partager</button>`
function profile(t){
 if(!t?.visible||!MODULES.some(m=>eligible(t,m.id)))return missing()
 const s=upcomingStages().filter(s=>s.trainerId===t.id)
 return `<div class="wrap section"><div class="above">${btn('reseau','Tous les formateurs','text reverse','back')}${shareBtn()}</div><div class="card profile">${portrait(t)}<div><div class="eyebrow">Formateur du réseau · ${address(t)}</div><h1>${esc(t.name)}</h1><p>${esc(t.bio)}</p><div class="row">${MODULES.filter(m=>eligible(t,m.id)).map(m=>`<span class="chip">${icon('check')} ${m.short}</span>`).join('')}</div>${contactLinks(t)}</div></div>
 <h2 class="mid">Stages à venir</h2>${cards(s)}</div>`
}
function stage(s){
 if(!s||!visibleStage(state,s))return missing()
 const m=getMod(s.module),t=byId(s.trainerId),left=remaining(state,s),closed=s.status==='cancelled'?'Stage annulé':!upcoming(s)?'Inscriptions closes':!left?'Stage complet':''
 return `<div class="wrap section"><div class="above">${btn('stages','Retour à l’agenda','text reverse','back')}${shareBtn()}</div>
 <div class="detail"><article><div class="eyebrow">${m.short} · ${m.audience}</div><h1>${m.name.split(' · ')[0]}</h1>
 <p>${m.description}</p>${img(m.image,'Exercice en groupe','detail-image')}
 <h2>Les objectifs</h2><ul>${m.objectives.map(o=>`<li>${o}</li>`).join('')}</ul>${s.notes?`<h2>Informations pratiques</h2><p>${esc(s.notes)}</p>`:''}</article>
 <aside class="card booking"><div class="eyebrow">${address(s)}</div>
 <h2>${dateFr(s.date)}</h2><div class="row">${icon('clock')}${esc(s.time)} · 3 h</div><div class="row">${icon('mapPin')}${esc(s.address)}, ${esc(s.zip)} ${esc(s.city)}</div>
 <div class="ev-bottom"><strong>${s.price?money(s.price):'Gratuit'}</strong>${closed||left+' place'+(left>1?'s':'')+' disponible'+(left>1?'s':'')}</div>
 ${closed?'':`<button class="btn" data-cmd="reserve" data-id="${esc(s.id)}">Je m’inscris ${icon('arrow')}</button>`}
 <small>${s.price?'Règlement direct auprès de l’organisateur. ':''}Pour une modification ou une annulation, contactez-le directement.</small>
 <div class="orga">${portrait(t)}<div><small>Organisation</small>${t.visible?`<a href="${goTo('formateur',t.id)}">${esc(t.name)}</a>`:`<b>${esc(t.name)}</b>`}</div></div>${contactLinks(t)}</aside></div></div>`
}

function editorial(file,tag,title,copy,actions){
 return `<section class="editorial"><div class="wrap"><div><div class="eyebrow">${tag}</div><h1>${title}</h1><p>${copy}</p><div class="row">${actions}</div></div>${img(file)}</div></section>`
}
const method=()=>editorial('vital-protect-slide-5.webp','Le standard Vital Protect','Une méthode commune','De la première consigne au débriefing, chaque intervenant suit le même déroulé. Vous avancez à votre rythme dans des situations inspirées du quotidien.',btn('stages','Trouver un stage'))+`<div class="wrap section">${heading('Les cinq piliers','Des repères pour agir')}
 <ol class="pillars">${[['Anticipation','Identifier les situations à risque.'],['Observation','Lire les postures et repérer les issues.'],['Évitement','Préserver sa distance et sa liberté de mouvement.'],['Réaction','Choisir une réponse simple et proportionnée.'],['Après-situation','Se mettre à l’abri, alerter et récupérer.']].map(([a,b],i)=>`<li><b>0${i+1}</b><h3>${a}</h3><p>${b}</p></li>`).join('')}</ol>
 ${heading('Le déroulé','Comprendre, voir, pratiquer, débriefer','Le formateur explique l’objectif et montre l’exercice. Vous le pratiquez progressivement avec ses corrections, puis le groupe échange sur ce qui a fonctionné et sur les limites rencontrées.')}${programmes()}</div>`
const trainerPage=()=>editorial('photo-test-reseau-formateur.jpg','Formation de formateurs','Transmettez la méthode Vital Protect','Choisissez vos modules, formez-vous et faites valider vos compétences pédagogiques. Vous fixez vos tarifs, publiez vos dates et encaissez directement vos stages.',`<a href="#/devenir/formules" class="btn">Choisir mes modules ${icon('down')}</a>`)+`<div class="wrap section">
 ${heading('Le réseau','Une habilitation par module','Après validation, votre espace vous permet de publier votre profil, de gérer vos stages et vos inscriptions et de retrouver vos supports.')}
 <div class="benefits"><div><strong>0 %</strong><h3>de commission</h3><p>Vous percevez directement le règlement de vos participants.</p></div><div><strong>0 €</strong><h3>de cotisation annuelle</h3><p>L’affiliation et la publication de vos stages sont incluses.</p></div><div><strong>249 €</strong><h3>de recyclage tous les deux ans</h3><p>Une journée obligatoire pour renouveler vos habilitations, tous modules confondus.</p></div></div>
 <div id="formules">${heading('Formation initiale','Quels modules voulez-vous transmettre ?','Choisissez un module pour 490 €, deux pour 590 € ou les trois pour 690 €. Chaque programme de stage dure trois heures. Le calendrier de formation des intervenants est distinct.')}
 <form id="training"><div class="programmes">${MODULES.map(m=>`<label class="card selectmod"><input type="checkbox" name="mod" value="${m.id}"><span class="eyebrow">${m.short}</span><b>${m.name}</b><span>${m.description}</span></label>`).join('')}</div>
 <div class="sum card"><strong id="fee" aria-live="polite">Choisissez au moins un module</strong><button class="btn" disabled>Déposer ma candidature ${icon('arrow')}</button></div></form></div>
 <details class="faq"><summary>Comment se déroule la validation ?</summary><p>Vital Protect examine votre demande et vous propose des dates de formation. L’évaluation porte sur votre compréhension du programme, vos démonstrations, les consignes et les corrections. Une habilitation interne est accordée pour chaque module validé.</p></details>
 <details class="faq"><summary>Que se passe-t-il si une habilitation arrive à échéance ?</summary><p>Vous pouvez conserver vos brouillons. Pour publier une nouvelle date, vous devez avoir une habilitation valide le jour du stage. Demandez votre recyclage depuis votre espace pour renouveler les modules concernés.</p></details></div>`
const enterprise=()=>editorial('vital-protect-slide-3.webp','Entreprises · Module professionnel','Accompagner vos équipes face aux tensions','Une intervention de trois heures pour les professionnels en contact avec le public. Le formateur part des situations rencontrées dans votre métier.',`<button class="btn" data-cmd="enterprise">Organiser une session ${icon('arrow')}</button>`)+`<div class="wrap section">${heading('Le programme',getMod('pro').name,getMod('pro').description)}<div class="programmes">${getMod('pro').objectives.map((o,i)=>`<article class="card"><h3>0${i+1}</h3><p>${o}</p></article>`).join('')}</div><div class="row mid">${btn('stages/pro','Voir les stages ouverts')}${btn('reseau','Voir le réseau','secondary')}</div></div>`
function fields(message=true){return `<label class="field wide">Nom et prénom<input name="name" required minlength="2" maxlength="100" autocomplete="off"></label>
 <label class="field">E-mail<input type="email" name="email" required maxlength="180" autocomplete="off"></label>
 <label class="field">Téléphone (facultatif)<input type="tel" name="phone" maxlength="30" autocomplete="off"></label>
 ${message?`<label class="field wide">Ville<input name="city" maxlength="90" required></label><label class="field wide">Message<textarea name="message" rows="3" maxlength="1500"></textarea></label>`:''}`}
function enquiry(type,mods=[],s){
 const isReg=type==='register', info=isReg?`${esc(s.city)} · ${dateFr(s.date)} · ${esc(s.time)}<br>${getMod(s.module).short} · ${money(s.price)} à régler à ${esc(byId(s.trainerId).name)}`:type==='training'?`${mods.map(id=>getMod(id).short).join(' · ')}<br>Formation initiale · ${money(PRICES.training[mods.length])}`:'Votre message sera disponible dans l’espace de l’équipe Vital Protect.'
 const d=modal(({training:'Ma candidature',contact:'Contacter Vital Protect',enterprise:'Un stage pour mon équipe',register:'Réserver une place'})[type],`<p>${info}</p>${demo?'<p class="notice">Test local uniquement. Utilisez des coordonnées fictives. Aucun e-mail ni paiement.</p>':''}<form class="form-grid" autocomplete="off">${fields(!isReg)}<p class="wide muted">${isReg?'Une place par personne. Vos coordonnées seront accessibles à l’organisateur et à Vital Protect pour le suivi du stage.':'Aucun paiement à cette étape. Vital Protect traitera votre demande.'}</p><p role="alert" class="err wide"></p><button class="btn wide">${isReg?'Confirmer mon inscription':'Envoyer ma demande'}</button></form>`)
 submit(d,async data=>{
  await run(isReg?{type:'register',stageId:s.id,...data}:{type:'request',request:{type,...data,modules:mods}})
  await render()
  const msg=isReg?`Votre place est réservée à ${esc(s.city)} le ${dateFr(s.date)}. Le règlement se fait directement auprès de ${esc(byId(s.trainerId).name)}.`:'Votre demande est enregistrée. Elle est accessible dans l’espace d’administration.'
  modal(isReg?'Inscription enregistrée':'Demande enregistrée',`<p>${msg}</p>${demo?'<p class="notice">Simulation sur cet appareil. Aucune réservation réelle.</p>':''}<button class="btn" data-cmd="done">Terminer</button>`)
 })
}
function submit(d,fn){
 const form=d.querySelector('form')
 form.onsubmit=async e=>{e.preventDefault();const button=form.querySelector('button');button.disabled=true
  try{await fn(Object.fromEntries(new FormData(form)))}catch(err){form.querySelector('.err').textContent=err.message;button.disabled=false}
 }
}
function demoDialog(){
 const d=modal('Tester le réseau',`<p>Les exemples et vos essais restent dans ce navigateur. Utilisez des données fictives. Aucun message ni paiement ne sera envoyé. Les nouvelles fiches de test restent locales.</p><div class="stack"><label class="field">Profil de démonstration<select>${state.trainers.map(t=>`<option value="${esc(t.id)}" ${t.id===selected?'selected':''}>${esc(t.name)} · ${esc(t.city)}</option>`).join('')}</select></label><button class="btn" id="switch">Ouvrir mon espace formateur</button>${btn('stages','Consulter le site public','secondary')}${btn('admin','Ouvrir l’administration','secondary')}<button class="btn text" data-cmd="reset">Réinitialiser mes essais</button></div>`)
 d.querySelector('#switch').onclick=()=>{choose(d.querySelector('select').value);closeModal();if(location.hash==='#/espace')render();else location.hash='/espace'}
 d.querySelectorAll('a').forEach(l=>l.onclick=closeModal)
}
function admin(){
 const types={training:'Formation initiale',renewal:'Recyclage',enterprise:'Entreprise',contact:'Message'}
 const open=state.requests.filter(q=>q.status==='pending').reverse()
 const closed=state.requests.filter(q=>q.status==='processed').reverse()
 const stages=upcomingStages()
 const total=state.registrations.filter(r=>r.status==='confirmed'&&stages.some(s=>s.id===r.stageId)).length
 const stats=[[state.trainers.length,'Formateurs rattachés','members'],[stages.length,'Stages à venir','events'],[total,'Inscrits à venir','events']]
 function item(q){
  const fee=q.type==='training'?PRICES.training[q.modules.length]:q.type==='renewal'?PRICES.renewal:0
  return `<article class="card admin-card">
   <div class="eyebrow">${types[q.type]}${fee?' · '+money(fee):''}</div>
   <h3>${esc(q.name)}${q.city?' · '+esc(q.city):''}</h3>
   <p>${esc(q.email)} ${esc(q.phone)}</p>
   ${q.modules.length?`<p>${q.modules.map(x=>getMod(x)?.short).join(' · ')}</p>`:''}
   ${q.message?`<p>${esc(q.message)}</p>`:''}
   ${q.until?`<p>Recyclage validé jusqu’au ${dateFr(q.until)}.</p>`:''}
   ${q.status==='pending'?`<div class="row">
    ${q.type==='renewal'?`<button class="btn small" data-cmd="renew" data-id="${esc(q.id)}">Valider le recyclage</button>`:''}
    ${!demo&&q.type==='training'?`<button class="btn small" data-cmd="linkTrainer" data-id="${esc(q.id)}">Rattacher ce candidat</button>`:''}
    ${q.trainerId?`<button class="btn small" data-cmd="qualify" data-id="${esc(q.trainerId)}">Habilitations</button>`:''}
    <button class="btn secondary small" data-cmd="process" data-id="${esc(q.id)}">Marquer comme traitée</button></div>`:''}
   </article>`
 }
 function member(t){
  const dates=MODULES.filter(m=>t.qualifications[m.id]).map(m=>m.short+(eligible(t,m.id)?' jusqu’au ':' expiré le ')+esc(t.qualifications[m.id].split('-').reverse().join('/')))
  return `<div class="adminrow"><div><h3>${esc(t.name)}${t.city?' · '+esc(t.city):''}</h3><small>${dates.join(' • ')||'Aucune habilitation active'}</small></div>
   <button class="btn small secondary" data-cmd="qualify" data-id="${esc(t.id)}">Gérer</button></div>`
 }
 root.innerHTML=`<div class="wrap section">
 ${pageTitle('Administration','Suivi du réseau','Examinez les demandes et mettez à jour les habilitations après validation pédagogique.')}
 <div class="d-stats">${stats.map(([value,label,anchor])=>`<a href="#/admin/${anchor}"><strong>${value}</strong>${icon('down')}<span>${label}</span></a>`).join('')}</div>
 ${demo?'':'<div class="row"><button class="btn" data-cmd="linkTrainer">Rattacher un formateur</button><small>Compte Vital Protect confirmé requis.</small></div>'}
 <h2 class="mid">Demandes en attente (${open.length})</h2>
 <div class="stack">${open.length?open.map(item).join(''):'<p class="muted">Aucune demande en attente.</p>'}</div>
 ${closed.length?`<details class="mid"><summary>Demandes traitées (${closed.length})</summary><div class="stack mid">${closed.map(item).join('')}</div></details>`:''}
 <h2 class="mid" id="members">Habilitations des formateurs</h2>
 ${state.trainers.length?state.trainers.map(member).join(''):'<p class="notice">Rattachez un premier formateur avec l’adresse de son compte. Vous pourrez ensuite valider les modules qu’il est autorisé à enseigner.</p>'}
 <h2 class="mid" id="events">Stages du réseau</h2>
 ${stages.length?stages.map(s=>`<div class="adminrow"><div><h3>${esc(s.city)} · ${getMod(s.module).short}</h3>
 <small>${dateFr(s.date)} · ${esc(byId(s.trainerId).name)} · ${state.registrations.filter(r=>r.status==='confirmed'&&r.stageId===s.id).length} / ${s.capacity} inscrits</small></div>${btn('stage/'+s.id,'Voir le stage','small secondary')}</div>`).join(''):'<p class="muted">Les prochains stages apparaîtront ici dès leur publication.</p>'}</div>`
 const anchor=routes()[1]
 if(['members','events'].includes(anchor))$('#'+anchor).scrollIntoView()
}
function linkTrainer(id){
 const q=state.requests.find(r=>r.id===id&&r.type==='training')
 const d=modal('Rattacher un formateur',`<p>Vérifiez l’identité du formateur et l’adresse de son compte Vital Protect confirmé. Il pourra compléter sa fiche et préparer des stages. Vous validerez chaque module séparément.</p>
 <form class="stack"><label class="field">Nom et prénom<input name="name" required minlength="2" maxlength="100" value="${esc(q?.name)}" autocomplete="off"></label>
 <label class="field">Adresse e-mail du compte<input name="email" type="email" required maxlength="180" value="${esc(q?.email)}" autocomplete="off"></label>
 <p class="notice">La fiche sera masquée par défaut. Aucun e-mail ne sera envoyé.</p><p class="err" role="alert"></p><button class="btn">Confirmer le rattachement</button></form>`)
 submit(d,async data=>{await run({type:'linkTrainer',...data});closeModal();await render();toast('Formateur rattaché. Vous pouvez gérer ses habilitations.')})
}
function renew(id){
 const q=state.requests.find(r=>r.id===id&&r.type==='renewal')
 if(!q)return
 const d=modal('Valider le recyclage',`<p>Confirmez que ${esc(q.name)} a suivi et validé le recyclage pour les modules suivants.</p><ul>${q.modules.map(m=>`<li>${esc(getMod(m).name)}</li>`).join('')}</ul><p class="notice">Nouvelle échéance commune le ${dateFr(addYears(today(),PRICES.years))}. La demande sera classée. Aucun paiement ne sera déclenché.</p><form class="stack"><p class="err" role="alert"></p><button class="btn">Confirmer pour deux ans</button></form>`)
 submit(d,async()=>{await run({type:'renew',id});closeModal();await render();toast('Recyclage validé pour deux ans.')})
}
function qualify(id){
 const t=byId(id)
 const d=modal('Habilitations · '+t.name,`<p>Validez chaque module évalué. L’habilitation doit couvrir la date du stage. Le retrait suspend la publication du module.</p><form class="stack"><label class="field">Module<select name="module">${MODULES.map(m=>`<option value="${m.id}">${m.short}</option>`).join('')}</select></label><p class="notice"></p><label class="field">Décision<select name="choice"><option value="yes">Valider pour deux ans à compter de ce jour</option><option value="no">Retirer l’habilitation</option></select></label><p class="err" role="alert"></p><button class="btn">Confirmer la décision</button></form>`)
 const sel=d.querySelector('select')
 const show=()=>d.querySelector('.notice').textContent=t.qualifications[sel.value]?'Échéance actuelle · '+dateFr(t.qualifications[sel.value]):'Module non habilité'
 sel.onchange=show;show()
 submit(d,async data=>{await run({type:'qualify',trainerId:id,module:data.module,until:data.choice==='yes'?addYears(today(),PRICES.years):''});closeModal();await render();toast('Habilitation mise à jour.')})
}
function login(){
 root.innerHTML=`<div class="wrap section"><div class="card login"><h2>Accès au réseau</h2><p>Utilisez les identifiants de votre compte Vital Protect rattaché au réseau.</p><form class="stack"><label class="field">Adresse e-mail<input name="email" type="email" required autocomplete="username"></label><label class="field">Mot de passe<input name="password" type="password" required autocomplete="current-password"></label><p role="alert" class="err"></p><button class="btn">Se connecter</button></form></div></div>`
 submit(root,async data=>{await run({type:'login',...data});location.hash=actor.role==='admin'?'/admin':'/espace';await render()})
}
function missing(){return `<div class="wrap section">${pageTitle('Vital Protect','Fiche indisponible','Cette fiche est introuvable ou n’est plus ouverte au public.')}${btn('stages','Voir les stages')}</div>`}
document.addEventListener('click',async e=>{
 const el=e.target.closest('[data-cmd]');if(!el)return
 const {cmd,id}=el.dataset
 try{
  if(cmd==='demo'&&demo)demoDialog()
  if(cmd==='share')await share(location.hash,document.title)
  if(cmd==='reserve')enquiry('register',[],state.stages.find(s=>s.id===id))
  if(cmd==='contact'||cmd==='enterprise')enquiry(cmd,cmd==='enterprise'?['pro']:[])
  if(cmd==='done')closeModal()
  if(cmd==='logout'){
   clearPrivateView()
   try{await run({type:'logout'});location.hash='/';await render()}
   catch(err){if(!err.sessionExpired){root.innerHTML='<div class="wrap section">Déconnexion non confirmée. <button class="btn" data-cmd="logout">Réessayer</button></div>'}}
  }
  if(cmd==='process'){await run({type:'process',id});await render();toast('Demande traitée.')}
  if(cmd==='linkTrainer'&&!demo&&actor.role==='admin')linkTrainer(id)
  if(cmd==='renew'&&actor.role==='admin')renew(id)
  if(cmd==='qualify'&&actor.role==='admin')qualify(id)
  if(cmd==='reset'&&demo)modal('Réinitialiser les essais ?',`<p>Les changements locaux seront remplacés par les exemples de départ.</p><button class="btn" data-cmd="reset-ok">Réinitialiser les essais</button>`)
  if(cmd==='reset-ok'&&demo){closeModal();reset();location.hash='/';await render()}
 }catch(err){toast(err.message)}
})
let seq=0
async function render(){
 const n=++seq, route=routes(), [page,id]=route
 try{
  await refresh(page);if(n!==seq)return
  header(page);root.replaceChildren();root.onclick=null
  document.title=(nav.find(x=>x[0]===page)?.[1]||headings[page]||'Réseau')+' · Vital Protect'
  if(!demo&&['admin','espace'].includes(page)&&actor.role==='guest')return login()
  if(!demo&&['admin','espace'].includes(page)&&((actor.role==='admin')!==(page==='admin'))){location.hash=actor.role==='admin'?'/admin':'/espace';return}
  switch(page){
   case '':root.innerHTML=home();break
   case 'stages':agenda(route);break
   case 'stage':root.innerHTML=stage(state.stages.find(s=>s.id===id));break
   case 'reseau':annuaire(root,{state,route,render});break
   case 'formateur':root.innerHTML=profile(byId(id));break
   case 'methode':root.innerHTML=method();break
   case 'entreprises':root.innerHTML=enterprise();break
   case 'contact':root.innerHTML=`<div class="wrap section">${pageTitle('Contact','Comment pouvons-nous vous aider ?','Pour une inscription existante, contactez l’organisateur depuis la fiche du stage. Pour les formations ou le réseau, écrivez à Vital Protect.')}<div class="row"><button class="btn" data-cmd="contact">Envoyer un message</button>${btn('stages','Retrouver un stage','secondary')}</div></div>`;break
   case 'devenir':{
    root.innerHTML=trainerPage()
    const f=$('#training'),sel=()=>new FormData(f).getAll('mod')
    f.onchange=()=>{const count=sel().length;f.querySelector('button').disabled=!count;$('#fee').textContent=count?count+' module'+(count>1?'s':'')+' · '+money(PRICES.training[count]):'Choisissez au moins un module'}
    f.onsubmit=e=>{e.preventDefault();if(sel().length)enquiry('training',sel())}
    if(id==='formules')$('#formules').scrollIntoView()
    break
   }
   case 'espace':dashboard(root,{state,trainer:byId(actor.trainerId),route,render,run});break
   case 'admin':admin();break
   default:root.innerHTML=missing()
  }
 }catch(err){if(n!==seq||err.sessionExpired)return;root.innerHTML=`<section class="wrap section"><h2>Ouverture impossible</h2><p>${esc(err.message)}</p><button class="btn mid" type="button" id="retry">Réessayer</button></section>`;$('#retry').onclick=()=>render()}
}
const oldRoutes={'stage':'stages','methode':'methode','devenir-formateur':'devenir','entreprises':'entreprises','contact':'contact','formateur-login':'espace','formateur-stages':'espace/stages','admin':'admin'}
const oldPath=location.pathname.split('/').pop().replace(/\.html$/,'')
if(Object.hasOwn(oldRoutes,oldPath)&&!location.hash.startsWith('#/'))history.replaceState(null,'','/#/'+oldRoutes[oldPath])
function clearPrivateView(){
 ++seq;closeModal();$('#pop').replaceChildren();$('#toast').hidden=true;$('#toast').textContent=''
 root.replaceChildren();root.onclick=null
}
window.addEventListener('vp-session-expired',()=>{
 clearPrivateView();header('espace')
 if(location.hash!=='#/espace')history.replaceState(null,'','#/espace')
 login();root.querySelector('.err').textContent='Session terminée. Reconnectez-vous pour continuer.'
})
window.addEventListener('hashchange',()=>{closeModal();window.scrollTo(0,0);render()})
window.addEventListener('storage',()=>{if(demo&&!$('#pop').open)render()})
render()
