import {activation} from './activation.mjs'
import {admin} from './admin.mjs'
import {downloadEvent} from './calendrier.mjs'
import {home,method,enterprise,contactPage,programme,gallery,titles} from './vitrine.mjs'
import {trainerPage,setupTraining} from './formation.mjs'
import {MODULES,sessionPrice,eligible,today,visibleStage,upcoming,remaining,PRICES,addYears} from './model.mjs'
import {esc,dateFr,money,icon,share,toast,modal,closeModal} from './ui.mjs'
import {actor,state,run,choose,selected,refresh,reset,demo} from './db.mjs'
import {dashboard} from './dashboard.mjs'
import {annuaire} from './annuaire.mjs'
const $=s=>document.querySelector(s),root=$('#principal')
$('.skip').addEventListener('click',e=>{e.preventDefault();root.focus();root.scrollIntoView()})
const logo=`<a href="#/" class="brand" aria-label="Vital Protect · Accueil"><span><img src="images/logo.png" alt=""></span><b>VITAL<span>PROTECT</span></b></a>`
const nav=[['','Accueil'],['stages','Stages'],['methode','La méthode'],['devenir','Devenir formateur'],['reseau','Le réseau'],['entreprises','Entreprises'],['contact','Contact']]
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
 if(page==='stage')page='stages'
 if(page==='formateur')page='reseau'
 $('#site-header').innerHTML=`<div class="wrap bar">${logo}<nav id="links">${nav.map(([key,l])=>`<a href="#/${key}" ${key===page?'aria-current="page"':''}>${l}</a>`).join('')}</nav>
 <a class="account" href="#/espace">${icon('user')} <span>Mon espace</span></a><button type="button" class="menu" aria-label="Menu" aria-controls="links" aria-expanded="false">${icon('menu')}</button></div>`
 $('.menu').onclick=e=>{let u=$('#links').classList.toggle('open');e.currentTarget.setAttribute('aria-expanded',u);if(u&&e.detail===0)$('#links a').focus()}
 $('#links').onclick=()=>{$('#links').classList.remove('open');$('.menu').setAttribute('aria-expanded','false')}
 $('#site-footer').innerHTML=`<div class="wrap vp-footer"><div>${logo}<p>Stages de self-défense et formation de formateurs indépendants.</p></div>
 <div><strong>Participer</strong><a href="#/stages">Trouver un stage</a><a href="#/methode">La méthode</a><a href="#/entreprises">Entreprises</a></div>
 <div><strong>Le réseau</strong><a href="#/devenir">Devenir formateur</a><a href="#/reseau">Carte des formateurs</a><a href="#/contact">Contact</a></div>
 <div><strong>Accès</strong><a href="#/espace">Mon espace</a>${demo||actor.role==='admin'?'<a href="#/admin">Administration</a>':''}${!demo&&actor.role!=='guest'?'<button data-cmd="logout">Déconnexion</button>':''}</div></div>`
 $('#banner').hidden=false
 $('#banner').innerHTML=demo?`<div class="wrap demo"><span>Version de test <span>· Données fictives, enregistrées dans ce navigateur</span></span><button data-cmd="demo">Tester les rôles ${icon('down')}</button></div>`:
 `<div class="wrap demo pilot"><span>Version pilote <span>· Données partagées</span></span>${actor.role==='guest'?'<span>Aucun paiement en ligne</span>':'<button data-cmd="logout">Déconnexion</button>'}</div>`
}
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('#links.open')){$('.menu').click();$('.menu').focus()}})
document.addEventListener('click',e=>{if($('#links.open')&&!e.target.closest('#site-header'))$('.menu').click()})
const pageTitle=(label,title,descr='')=>`<div class="titleblock"><div class="eyebrow">${label}</div><h1>${title}</h1>${descr?`<p>${descr}</p>`:''}</div>`
function stageCard(s){
 const m=getMod(s.module),t=byId(s.trainerId),left=remaining(state,s),d=new Date(s.date+'T12:00Z')
 const month=d.toLocaleDateString('fr-FR',{month:'short',timeZone:'Europe/Paris'}).replace('.','')
 return `<a href="${goTo('stage',s.id)}" class="event"><div class="cover">${img(m.image)}<div class="date"><b>${d.getUTCDate()}</b>${month}</div>
 <span class="tag">${m.short}</span></div><div class="ev-copy"><div class="row location">${icon('mapPin')}${address(s)}</div>
 <h3>${titles[m.id]}</h3>
 <p>${esc(t.name)} · ${esc(s.time.replace(':',' h '))} · 3 h</p>
 <div class="ev-bottom"><strong>${s.price?money(s.price):'Gratuit'}</strong><span>${left?left+' place'+(left>1?'s':''):'Complet'}</span>${icon('arrow')}</div></div></a>`
}
const cards=items=>`<div class="events">${items.map(stageCard).join('')}</div>`
const noDates=(module='',filtered=false)=>`<div class="vp-town no-dates">
 <div class="vp-symbol">${icon('calendar')}</div>
 <div><h2>${filtered?'Aucune date pour cette recherche':'Aucune date publiée pour le moment'}</h2><p>Indiquez-nous votre ville et le module souhaité. Votre demande aidera le réseau à préparer les prochaines dates.</p></div>
 <button class="btn" data-cmd="local" data-id="${esc(module)}">Demander un stage ${icon('arrow')}</button>
 </div>`
const agendaLink=()=>{
 const link=history.state?.agenda
 return typeof link==='string'&&/^#\/stages(?:\/|$)/.test(link)?link.slice(2):'stages'
}
function agenda(route){
 const preset=getMod(route[1])?.id||''
 const query=new URLSearchParams(route[2]||'')
 const dates=upcomingStages()
 root.innerHTML=`<section class="wrap section vp-list">${pageTitle('Agenda national','Trouver un stage','Choisissez une date et réservez votre place. Vous réglez directement le formateur.')}
 <form id="filters" class="filters card"><label class="field">Ville, code postal ou formateur<input name="q" placeholder="Montélimar, 26…" type="search" maxlength="80"></label><label class="field">Module<select name="module"><option value="">Tous les modules</option>${MODULES.map(m=>`<option value="${m.id}" ${preset===m.id?'selected':''}>${m.short} · ${titles[m.id]}</option>`).join('')}</select></label>
 <label class="field">À partir du<input type="date" name="date" min="${today()}"></label><button type="button" class="btn secondary" id="clear">Effacer</button></form>
 <div class="searchresult"><b aria-live="polite" id="count"></b><label><input id="free" type="checkbox"> Places disponibles</label></div><div id="results"></div>
 <div class="vp-alternate"><a href="#/reseau">${icon('mapPin')} Trouver un formateur</a><button type="button" data-cmd="local">${icon('plus')} Proposer une ville</button></div></section>`
 const f=$('#filters')
 f.elements.q.value=(query.get('q')||'').slice(0,80)
 f.elements.date.value=query.get('date')||''
 $('#free').checked=query.has('libre')
 function filter(){
  const {q,module,date}=Object.fromEntries(new FormData(f)),z=normalize(q)
  const list=dates.filter(s=>(!z||normalize(s.city).includes(z)||s.zip.startsWith(z)||normalize(byId(s.trainerId).name).includes(z))&&(!module||s.module===module)&&(!date||s.date>=date)&&(!$('#free').checked||remaining(state,s)))
  const params=new URLSearchParams()
  if(q)params.set('q',q)
  if(date)params.set('date',date)
  if($('#free').checked)params.set('libre','1')
  const url='#/stages'+(module||params.size?'/'+(module||'tous'):'')+(params.size?'/'+encodeURIComponent(params.toString()):'')
  history.replaceState(null,'',url)
  $('#count').textContent=list.length+(list.length>1?' stages':' stage')
  $('#results').innerHTML=list.length?cards(list):noDates(module,dates.length>0)
 }
 f.onsubmit=e=>{e.preventDefault();filter()};f.oninput=filter;$('#free').onchange=filter;$('#clear').onclick=()=>{f.reset();f.elements.module.value='';$('#free').checked=false;filter()};filter()
 $('#results').onclick=e=>{
  const target=e.target.closest('a.event')
  if(!target||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||e.button!==0)return
  e.preventDefault();const agenda=location.hash
  history.pushState({agenda},'',target.hash);window.scrollTo(0,0);render()
 }
}
const contactLinks=t=>`<div class="row">${t.email?`<a class="btn secondary small" href="mailto:${esc(encodeURIComponent(t.email).replace('%40','@'))}">${icon('mail')} Écrire</a>`:''}${t.phone?`<a class="btn secondary small" href="tel:${esc(t.phone.replace(/[^\d+]/g,''))}">${icon('phone')} ${esc(t.phone)}</a>`:''}</div>`
const initials=t=>t.name.trim().split(/\s+/).slice(0,2).map(p=>p[0]).join('')
const portrait=t=>`<span class="portrait">${t.photo?`<img src="${esc(t.photo)}" alt="">`:esc(initials(t))}</span>`
const shareBtn=()=>`<button class="btn secondary small" data-cmd="share">${icon('share')} Partager</button>`
function profile(t){
 if(t?.onHold||!t?.visible||!MODULES.some(m=>eligible(t,m.id)))return missing()
 const s=upcomingStages().filter(s=>s.trainerId===t.id)
 return `<div class="wrap section"><div class="above">${btn('reseau','Tous les formateurs','text reverse','back')}${shareBtn()}</div><div class="card profile">${portrait(t)}<div><div class="eyebrow">Formateur du réseau · ${address(t)}</div><h1>${esc(t.name)}</h1><p>${esc(t.bio)}</p><div class="row">${MODULES.filter(m=>eligible(t,m.id)).map(m=>`<span class="chip">${icon('check')} ${m.short}</span>`).join('')}</div>${contactLinks(t)}</div></div>
 <h2 class="mid">Stages à venir</h2>${s.length?cards(s):'<p>Ce formateur n’a pas encore publié de prochaine date. Vous pouvez le contacter directement.</p>'}</div>`
}
function stage(s){
 if(!s||!visibleStage(state,s))return missing()
 const m=getMod(s.module),t=byId(s.trainerId),left=remaining(state,s),closed=s.status==='cancelled'?'Stage annulé':!upcoming(s)?'Inscriptions closes':!left?'Stage complet':''
 return `<div class="wrap section"><div class="above">${btn(esc(agendaLink()),'Retour à l’agenda','text reverse','back')}${shareBtn()}</div>
 <div class="detail"><article><div class="eyebrow">${m.short} · ${m.audience}</div><h1>${titles[m.id]}</h1>
 <p>${m.description}</p>${img(m.image,'Exercice en groupe','detail-image')}
 <h2>Les objectifs</h2><ul>${m.objectives.map(o=>`<li>${o}</li>`).join('')}</ul>${s.notes?`<h2>Informations pratiques</h2><p>${esc(s.notes)}</p>`:''}</article>
 <aside class="card booking"><div class="eyebrow">${address(s)}</div>
 <h2>${dateFr(s.date)}</h2><div class="row">${icon('clock')}${esc(s.time)} · 3 h</div><div class="row">${icon('mapPin')}${esc(s.address)}, ${esc(s.zip)} ${esc(s.city)}</div>
 <div class="ev-bottom"><strong>${s.price?money(s.price):'Gratuit'}</strong>${closed||left+' place'+(left>1?'s':'')+' disponible'+(left>1?'s':'')}</div>
 ${closed?'':`<button class="btn" data-cmd="reserve" data-id="${esc(s.id)}">Je m’inscris ${icon('arrow')}</button>`}
 <small>${s.price?'Règlement direct auprès de l’organisateur. ':''}Pour une modification ou une annulation, contactez-le directement.</small>
 <div class="orga">${portrait(t)}<div><small>Organisation</small>${t.visible?`<a href="${goTo('formateur',t.id)}">${esc(t.name)}</a>`:`<b>${esc(t.name)}</b>`}</div></div>${contactLinks(t)}</aside></div></div>`
}

function fields(message=true){return `<label class="field wide">Nom et prénom<input name="name" required minlength="2" maxlength="100" autocomplete="off"></label>
 <label class="field">E-mail<input type="email" name="email" required maxlength="180" autocomplete="off"></label>
 <label class="field">Téléphone (facultatif)<input type="tel" name="phone" maxlength="30" autocomplete="off"></label>
 ${message?`<label class="field wide">Ville<input name="city" maxlength="90" required></label><label class="field wide">Message<textarea name="message" rows="3" maxlength="1500"></textarea></label>`:''}`}
function demand(id){
 const form=$('#filters')
 const module=getMod(id)?.id||form?.elements.module.value||$('.vpdir-search select')?.value||''
 const place=form?.elements.q.value.trim()||$('.vpdir-query input')?.value.trim()||''
 const d=modal('Demander un stage',`<p>Faites connaître votre besoin à Vital Protect. Cette demande ne réserve aucune place.</p>
 <form class="form-grid">${fields(false)}
 <label class="field">Ville ou code postal<input name="city" value="${esc(place.slice(0,90))}" maxlength="90" required autocomplete="address-level2"></label>
 <label class="field">Module souhaité<select name="mod"><option value="">À définir ensemble</option>${MODULES.map(m=>`<option value="${m.id}" ${m.id===module?'selected':''}>${m.short} · ${titles[m.id]}</option>`).join('')}</select></label>
 <label class="field wide">Précisions (facultatif)<textarea name="message" rows="3" maxlength="1500" placeholder="Période souhaitée, nombre de participants…"></textarea></label>
 <p class="wide muted">${demo?'Test local uniquement. Utilisez des coordonnées fictives.':'Vos coordonnées permettent à l’équipe Vital Protect de vous recontacter au sujet de ce stage.'}</p>
 <p class="err wide" role="alert"></p><button class="btn wide">Envoyer ma demande</button></form>`)
 submit(d,async({mod,...info})=>{
  await run({type:'request',request:{type:'local',modules:mod?[mod]:[],...info}})
  modal('Demande enregistrée',`<p>${demo?'Cette simulation reste sur cet appareil.':`L’équipe Vital Protect a reçu votre demande pour ${esc(info.city)}. Aucune date n’est encore confirmée.`}</p><button class="btn" data-cmd="done">Terminer</button>`)
 })
}
function enquiry(type,mods=[],s){
 const preferred=type==='training'&&s
 const isReg=type==='register',organizer=isReg?byId(s.trainerId):null
 const info=type==='enterprise'?'Précisez le secteur d’activité, le nombre de participants et la période souhaitée dans votre message.':isReg?`${esc(s.city)} · ${dateFr(s.date)} · ${esc(s.time)}<br>${getMod(s.module).short} · ${s.price?money(s.price)+' à régler à '+esc(organizer.name):'Stage gratuit'}`:type==='training'?`${mods.map(id=>getMod(id).short).join(' · ')}<br>Formation initiale · ${money(preferred?sessionPrice(s,mods):PRICES.training[mods.length])}${preferred?`<br><b>${esc(s.city)} · ${dateFr(s.date)} à ${esc(s.time)}</b><br>Fin le ${dateFr(s.endDate)} à ${esc(s.endTime)}. La place reste à confirmer par Vital Protect.`:''}`:'Votre message sera disponible dans l’espace de l’équipe Vital Protect.'
 const d=modal(({training:'Ma candidature',contact:'Contacter Vital Protect',enterprise:'Un stage pour mon équipe',register:'Réserver une place'})[type],`<p>${info}</p>${demo?'<p class="notice">Test local uniquement. Utilisez des coordonnées fictives. Aucun e-mail ni paiement.</p>':''}<form class="form-grid" autocomplete="off">${fields(!isReg)}<p class="wide muted">${isReg?'Une place par personne. Vos coordonnées seront accessibles à l’organisateur et à Vital Protect pour le suivi du stage.':'Aucun paiement à cette étape. Vital Protect traitera votre demande.'}</p><p role="alert" class="err wide"></p><button class="btn wide">${isReg?'Confirmer mon inscription':'Envoyer ma demande'}</button></form>`)
 submit(d,async data=>{
  await run(isReg?{type:'register',stageId:s.id,...data}:{type:'request',request:{type,...data,modules:mods,...(preferred?{sessionId:s.id,expectedPrice:sessionPrice(s,mods)}:{})}})
  await render()
  const msg=isReg?`<p>Votre place est réservée. Conservez ces informations pour le jour du stage.</p>
   <div class="vp-receipt">
   <h3>${titles[s.module]}</h3>
   <p>${icon('calendar')}${dateFr(s.date)} à ${esc(s.time)} · 3 h</p>
   <p>${icon('mapPin')}${esc(s.address)}, ${esc(s.zip)} ${esc(s.city)}</p>
   <p>${icon('user')}${esc(organizer.name)} · ${s.price?money(s.price)+' à régler directement':'Gratuit'}</p></div>
   <p>Aucun e-mail automatique n’est envoyé. En cas de changement, contactez directement le formateur.</p>
   <div class="row vp-receipt-actions">${contactLinks(organizer)}<button type="button" class="btn small secondary" data-cmd="calendar" data-id="${esc(s.id)}">${icon('calendar')} Ajouter à mon agenda</button></div>`:
   preferred?`<p>Votre candidature pour la session à ${esc(s.city)} du ${dateFr(s.date)} a bien été reçue. L’équipe doit encore confirmer votre place.</p>`:
   '<p>Votre demande a bien été enregistrée. L’équipe Vital Protect pourra vous recontacter avec les coordonnées indiquées.</p>'
  modal(isReg?'Inscription enregistrée':'Demande enregistrée',`${msg}${demo?'<p class="notice">Simulation sur cet appareil. Aucune réservation réelle.</p>':''}<p class="err" role="alert"></p><button class="btn" data-cmd="done">Terminer</button>`)
 })
}
function submit(d,fn){
 const form=d.querySelector('form')
 form.onsubmit=async e=>{e.preventDefault();const button=form.querySelector('button');button.disabled=true
  try{await fn(Object.fromEntries(new FormData(form)))}catch(err){form.querySelector('.err').textContent=err.message;button.disabled=false}
 }
}
function demoDialog(){
 const d=modal('Tester le réseau',`<p>Les exemples et vos essais restent dans ce navigateur. Utilisez des données fictives. Aucun message ni paiement ne sera envoyé. Les nouvelles fiches de test restent locales.</p><div class="stack"><label class="field">Profil de démonstration<select>${state.trainers.filter(t=>!t.pendingActivation).map(t=>`<option value="${esc(t.id)}" ${t.id===selected?'selected':''}>${esc(t.name)} · ${esc(t.city)}</option>`).join('')}</select></label><button class="btn" id="switch">Ouvrir mon espace formateur</button>${btn('stages','Consulter le site public','secondary')}${btn('admin','Ouvrir l’administration','secondary')}<button class="btn text" data-cmd="reset">Réinitialiser mes essais</button></div>`)
 d.querySelector('#switch').onclick=()=>{choose(d.querySelector('select').value);closeModal();if(location.hash==='#/espace')render();else location.hash='/espace'}
 d.querySelectorAll('a').forEach(l=>l.onclick=closeModal)
}
function linkTrainer(){
 const d=modal(demo?'Ajouter un formateur':'Rattacher un formateur',`<p>${demo?'Créez un profil fictif pour essayer le parcours. Utilisez ensuite « Tester les rôles » pour ouvrir son espace.':'Vérifiez l’identité du formateur et l’adresse de son compte Vital Protect confirmé. Il pourra compléter sa fiche et préparer des stages. Vous validerez chaque module séparément.'}</p>
 <form class="stack"><label class="field">Nom et prénom<input name="name" required minlength="2" maxlength="100" autocomplete="off"></label>
 <label class="field">Adresse e-mail du compte<input name="email" type="email" required maxlength="180" autocomplete="off"></label>
 <p class="notice">La fiche sera masquée par défaut. Aucun e-mail ne sera envoyé.</p><p class="err" role="alert"></p><button class="btn">${demo?'Créer la fiche':'Confirmer le rattachement'}</button></form>`)
 submit(d,async data=>{await run({type:demo?'demoTrainer':'linkTrainer',...data});closeModal();await render();toast('Formateur rattaché. Vous pouvez gérer ses habilitations.')})
}
function renew(id){
 const q=state.requests.find(r=>r.id===id&&r.type==='renewal')
 if(!q)return
 const d=modal('Valider le recyclage',`<p>Confirmez que ${esc(q.name)} a suivi et validé le recyclage pour les modules suivants.</p><ul>${q.modules.map(m=>`<li>${esc(getMod(m).name)}</li>`).join('')}</ul><p class="notice">Nouvelle échéance commune le ${dateFr(addYears(today(),PRICES.years))}. La demande sera classée. Aucun paiement ne sera déclenché.</p><form class="stack"><p class="err" role="alert"></p><button class="btn">Confirmer pour deux ans</button></form>`)
 submit(d,async()=>{await run({type:'renew',id,expected:q.decision||q.status,expectedUpdatedAt:q.updatedAt||''});closeModal();await render();toast('Recyclage validé pour deux ans.')})
}
function qualify(id,initial){
 const t=byId(id)
 const d=modal('Habilitations · '+t.name,`<p>Validez chaque module évalué. L’habilitation doit couvrir la date du stage. Le retrait suspend la publication du module.</p><form class="stack"><label class="field">Module<select name="module">${MODULES.map(m=>`<option value="${m.id}">${m.short}</option>`).join('')}</select></label><p class="notice"></p><label class="field">Décision<select name="choice"><option value="yes">Valider pour deux ans à compter de ce jour</option><option value="no">Retirer l’habilitation</option></select></label><p class="err" role="alert"></p><button class="btn">Confirmer la décision</button></form>`)
 const sel=d.querySelector('select')
 if(getMod(initial))sel.value=initial
 const show=()=>{
  const expires=t.qualifications[sel.value],remove=d.querySelector('[name=choice]').value==='no'
  const impacted=state.stages.filter(s=>s.trainerId===id&&s.module===sel.value&&upcoming(s)&&['published','full'].includes(s.status))
  const count=state.registrations.filter(r=>r.status==='confirmed'&&impacted.some(s=>s.id===r.stageId)).length
  d.querySelector('.notice').textContent=(expires?'Échéance actuelle · '+dateFr(expires):'Module non habilité')+
   (remove?(expires?' · '+impacted.length+' stage(s) à venir et '+count+' inscription(s) à vérifier. Les inscrits seront conservés.':''):' · Nouvelle échéance le '+dateFr(addYears(today(),PRICES.years)))
  d.querySelector('form button').disabled=remove&&!expires
 }
 d.querySelector('[name=choice]').onchange=show
 sel.onchange=show;show()
 submit(d,async data=>{await run({type:'qualify',trainerId:id,module:data.module,expected:t.qualifications[data.module]||'',until:data.choice==='yes'?addYears(today(),PRICES.years):''});closeModal();await render();toast('Habilitation mise à jour.')})
}
function login(){
 root.innerHTML=`<div class="wrap section"><div class="card login"><h2>Accès au réseau</h2><p>Utilisez votre compte Vital Protect. Si vous avez reçu une invitation, ouvrez d’abord le lien et confirmez votre adresse si nécessaire.</p><form class="stack"><label class="field">Adresse e-mail<input name="email" type="email" required autocomplete="username"></label><label class="field">Mot de passe<input name="password" type="password" required autocomplete="current-password"></label><p role="alert" class="err"></p><button class="btn">Se connecter</button></form></div></div>`
 submit(root,async data=>{
  await run({type:'login',...data})
  if(actor.role==='admin'||!location.hash.startsWith('#/espace/retour/'))location.hash=actor.role==='admin'?'/admin':'/espace'
  await render()
 })
}
function missing(){return `<div class="wrap section">${pageTitle('Vital Protect','Fiche indisponible','Cette fiche est introuvable ou n’est plus ouverte au public.')}${btn('stages','Voir les stages')}</div>`}
document.addEventListener('click',async e=>{
 const el=e.target.closest('[data-cmd]');if(!el)return
 const {cmd,id}=el.dataset
 try{
  if(cmd==='demo'&&demo)demoDialog()
  if(cmd==='share')await share(location.hash,document.title)
  if(cmd==='programme')programme(id)
  if(cmd==='local')demand(id)
  if(cmd==='reserve')enquiry('register',[],state.stages.find(s=>s.id===id))
  if(cmd==='contact'||cmd==='enterprise')enquiry(cmd,cmd==='enterprise'?['pro']:[])
  if(cmd==='calendar'){
   try{downloadEvent(state.stages.find(s=>s.id===id))}
   catch(err){$('#pop .err').textContent=err.message}
  }
  if(cmd==='done')closeModal()
  if(cmd==='logout'){
   clearPrivateView()
   try{await run({type:'logout'});location.hash='/';await render()}
   catch(err){if(!err.sessionExpired){root.innerHTML='<div class="wrap section">Déconnexion non confirmée. <button class="btn" data-cmd="logout">Réessayer</button></div>'}}
  }
  if(cmd==='linkTrainer'&&!id&&actor.role==='admin')linkTrainer()
  if(cmd==='renew'&&actor.role==='admin')renew(id)
  if(cmd==='qualify'&&actor.role==='admin')qualify(id,el.dataset.module)
  if(cmd==='reset'&&demo)modal('Réinitialiser les essais ?',`<p>Les changements locaux seront remplacés par les exemples de départ.</p><button class="btn" data-cmd="reset-ok">Réinitialiser les essais</button>`)
  if(cmd==='reset-ok'&&demo){closeModal();reset();location.hash='/';await render()}
 }catch(err){toast(err.message)}
})
let seq=0
// Une confirmation Auth ne crée pas de session locale. Le pilote demande
// une connexion explicite, sans conserver de jeton dans le navigateur.
if(!demo&&new URLSearchParams(location.search).has('confirmation')){
 history.replaceState(null,'','/#/espace')
}
async function render(){
 const n=++seq, route=routes(), [page,id]=route
 if(page==='activation'&&id)history.replaceState(null,'','#/activation')
 try{
  await refresh(page);if(n!==seq)return
  header(page);root.replaceChildren();root.onclick=null
  document.title=(nav.find(x=>x[0]===page)?.[1]||headings[page]||'Réseau')+' · Vital Protect'
  if(!demo&&['admin','espace'].includes(page)&&actor.role==='guest')return login()
  if(!demo&&['admin','espace'].includes(page)&&((actor.role==='admin')!==(page==='admin'))){location.hash=actor.role==='admin'?'/admin':'/espace';return}
  if(!demo&&page==='espace'&&id==='retour'&&actor.role==='trainer'){
   const mine=state.sessions?.find(s=>s.id===route[2]&&s.myBooking?.id===route[3])?.myBooking
   if(mine&&state.paymentMode==='test'&&['open','processing'].includes(mine.payment?.status)){
    try{await run({type:'syncPayment',sessionId:route[2],bookingId:mine.id})}
    catch(err){if(n!==seq||err.sessionExpired)return;toast(err.message)}
    if(n!==seq)return
   }
   history.replaceState(null,'','#/espace/modules')
   route.splice(1,route.length-1,'modules')
  }
  if(page==='activation'){
   document.title='Activer mon espace · Vital Protect'
   if(demo||actor.role!=='guest'){
    root.innerHTML='<div class="wrap section"><div class="card login"><h2>Activation d’un compte</h2><p>'+ (demo?'Utilisez le bouton de simulation sur la fiche du candidat.':'Une session est ouverte. Déconnectez-vous puis rouvrez le lien reçu.')+'</p></div></div>'
    return
   }
   return activation(root,{run,token:id})
  }
  switch(page){
   case '':{const dates=upcomingStages().slice(0,3);root.innerHTML=home(dates.length?cards(dates):'');gallery(root);break}
   case 'stages':agenda(route);break
   case 'stage':root.innerHTML=stage(state.stages.find(s=>s.id===id));break
   case 'reseau':annuaire(root,{state,route,render});break
   case 'formateur':root.innerHTML=profile(byId(id));break
   case 'methode':root.innerHTML=method();break
   case 'entreprises':root.innerHTML=enterprise();break
   case 'contact':root.innerHTML=contactPage();break
   case 'devenir':{
    root.innerHTML=trainerPage()
    setupTraining($('#training'),state.sessions,(mods,session)=>enquiry('training',mods,session))
    if(id==='formules')$('#formules').scrollIntoView()
    break
   }
   case 'espace':dashboard(root,{state,trainer:byId(actor.trainerId),route,render,run});break
   case 'admin':{
    $('#site-header').innerHTML=`<div class="ad-bar"><div>${logo}<a class="ad-brand" href="#/admin">Administration</a></div>
    <a class="ad-back" href="#/">${icon('back')} Voir le site</a></div>`
    admin(root,{state,route,render,run,demo});break
   }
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
