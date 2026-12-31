import {MODULES,PRICES,today,visibleStage} from './model.mjs'
import {esc as h,icon,money,modal,closeModal,toast,dateFr} from './ui.mjs'
import {registry,types,decisions,decision,coverage,publication,profileState,short,shortDay,localTime,matches,norm,exportList} from './admin-data.mjs'

const pages={'':['Vue d’ensemble','grid'],demandes:['Demandes','mail'],formateurs:['Formateurs','users'],habilitations:['Habilitations','shield'],stages:['Stages','calendar']}
const path=key=>'#/admin'+(key?'/'+key:'')
const attr=id=>h(id??'')
const svg=n=>n==='grid'?'<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z"/></svg>':icon(n)
const badge=(label,color='')=>`<span class="ad-badge ${color}">${h(label)}</span>`
const initials=t=>t.name.trim().split(/\s+/).slice(0,2).map(p=>p[0]).join('')
const avatar=t=>`<span class="ad-avatar" aria-hidden="true">${t.photo?`<img alt="" src="${h(t.photo)}">`:h(initials(t))}</span>`
const who=(t,subtitle)=>`<span class="ad-person">${avatar(t)}<span><b>${h(t.name)}</b><small>${h(subtitle||t.city||'Ville à compléter')}</small></span></span>`
const go=(page,label='Tout voir')=>`<a class="ad-link" href="${path(page)}">${label} ${icon('arrow')}</a>`
const action=(cmd,id,label,style='secondary')=>`<button type="button" class="btn small ${style}" data-ad="${cmd}" data-id="${attr(id)}">${label}</button>`
const cmd=(type,id,label,style='secondary',mod='')=>`<button type="button" class="btn small ${style}" data-cmd="${type}" data-id="${attr(id)}" data-module="${attr(mod)}">${label}</button>`
const empty=(title,text,ic='check')=>`<div class="ad-empty">${icon(ic)}<div><strong>${title}</strong>${text?`<p>${text}</p>`:''}</div></div>`
const data=(what,id)=>`type="button" data-ad="${what}" data-id="${attr(id)}" aria-haspopup="dialog"`
const dayText=d=>d?shortDay(new Date(d).toLocaleDateString('sv-SE',{timeZone:'Europe/Paris'})):''
const stateColor=key=>['expired','held','invalid','declined','cancelled'].includes(key)?'red':
 ['valid','published','accepted','active','renewed'].includes(key)?'green':
 ['urgent','soon','unqualified','incomplete','reviewing','waiting'].includes(key)?'amber':key==='pending'?'blue':''
const stateTag=(name,key)=>badge(name,stateColor(key))
const panel=(title,body,more='')=>`<section class="ad-panel"><div class="ad-panelhead"><h2>${title}</h2>${more}</div>${body}</section>`
const linkButton=demo=>cmd('linkTrainer','',icon('plus')+(demo?'Ajouter un formateur':'Rattacher un formateur'),'')
const pct=event=>Math.min(100,Math.round(event.confirmed.length/event.s.capacity*100))
const lines={
 request:q=>`<button class="ad-line ad-request-line" ${data('request',q.id)}>
  ${who(q,types[q.type]+(q.city?' · '+q.city:''))}
  <span class="ad-col">${h(q.modules.map(short).join(' · ')||'—')}</span>
  <span class="ad-col">${dayText(q.createdAt)}</span>
  ${q.accountStatus==='waiting'?stateTag('À activer','waiting'):stateTag(decisions[decision(q)],decision(q))}${icon('chevron')}</button>`,
 member:({t,status,active,stages})=>`<button class="ad-line ad-member-line" ${data('member',t.id)}>
  ${who(t)}<span class="ad-col">${active.length?active.map(m=>m.short).join(' · '):'Aucun module actif'}</span>
  <span class="ad-col">${stages} à venir</span>${stateTag(profileState[status],status)}${icon('chevron')}</button>`,
 credential:q=>`<button class="ad-line ad-qual-line" ${data('member',q.t.id)} data-module="${q.m.id}">
  ${who(q.t,q.m.short+' · '+shortDay(q.until))}
  <span class="ad-col">${q.request?'Recyclage demandé':q.t.onHold?'Publications suspendues':'Habilitation individuelle'}</span>
  ${stateTag(q.label,q.key)}${icon('chevron')}</button>`,
 event:e=>`<button class="ad-line ad-stage-line" ${data('stage',e.s.id)}>
  <span class="ad-person"><span class="ad-date"><b>${e.s.date.slice(-2)}</b>${new Date(e.s.date+'T12:00Z').toLocaleString('fr-FR',{month:'short',timeZone:'Europe/Paris'}).replace('.','')}</span>
  <span><b>${h(e.s.city)} · ${short(e.s.module)}</b><small>${h(e.s.time)} · ${h(e.t?.name)}</small></span></span>
  <span class="ad-col ad-cap">${e.confirmed.length} / ${e.s.capacity} inscrits<progress value="${pct(e)}" max="100" aria-label="Remplissage"></progress></span>
  ${stateTag(publication[e.status],e.status)}${icon('chevron')}</button>`
}

function overview(reg,demo){
 const {members,agenda,pending,registrations,blocked,due,expired}=reg
 const stats=[
 ['demandes','Demandes à traiter',pending.length,'mail',pending.filter(q=>q.type==='training').length+' candidature(s)'],
 ['formateurs','Formateurs',members.length,'users',members.filter(x=>x.status==='active').length+' dans l’annuaire'],
 ['habilitations/echeances','Échéances à 60 jours',due.length,'shield',expired.length+' déjà expirée(s)'],
 ['stages/actifs','Stages à venir',agenda.length,'calendar',registrations+' inscrit(s)']]
 const kpis=stats.map(([page,label,value,i,caption])=>`<a href="${path(page)}"><span>${icon(i)}${label}</span><strong>${value}</strong><small>${caption.replace('(s)',caption.startsWith('1 ')?'':'s')}</small></a>`).join('')
 const latest=pending.slice(0,5).map(q=>`<button class="ad-preview" ${data('request',q.id)}>
  ${who(q,types[q.type]+(q.city?' · '+q.city:''))}<small>${dayText(q.createdAt)}</small>${icon('chevron')}</button>`).join('')
 const dates=[...due,...expired.slice().reverse()].slice(0,5).map(q=>`<button class="ad-preview" ${data('member',q.t.id)} data-module="${q.m.id}">
  <span><b>${h(q.t.name)}</b><small>${q.m.short} · ${shortDay(q.until)}</small></span>${stateTag(q.label,q.key)}${icon('chevron')}</button>`).join('')
 const waiting=members.filter(m=>m.status==='waiting').length
 const onboarding=!members.length?`<section class="ad-guide"><div>${icon('users')}</div><div><h2>Accueillir votre premier formateur</h2><p>Retenez sa candidature dans les demandes. Sa fiche sera créée automatiquement. Après activation, validez les modules qu’il pourra enseigner.</p></div></section>`:
  waiting?`<a class="ad-warning" href="${path('formateurs/activation')}">${icon('mail')}<span>${waiting} ${waiting===1?'compte en attente':'comptes en attente'} d’activation</span>${icon('arrow')}</a>`:''
 const warning=blocked.length?`<a class="ad-warning" href="${path('stages/bloques')}">${icon('shield')}<span>${blocked.length} stage${blocked.length>1?'s':''} hors ligne · ${blocked.reduce((total,row)=>total+row.confirmed.length,0)} inscription(s) à vérifier</span>${icon('arrow')}</a>`:''
 return `<div class="ad-kpis">${kpis}</div>${onboarding}${warning}
 <div class="ad-panels">${panel('Dernières demandes',latest||empty('Aucune demande en attente','Les candidatures et les messages apparaîtront ici.','mail'),go('demandes'))}
 ${panel('Habilitations à suivre',dates||empty('Aucune échéance proche','Les modules arrivant à terme sous 60 jours apparaîtront ici.'),go('habilitations'))}</div>
 ${panel('Prochains stages',agenda.slice(0,4).map(lines.event).join('')||empty('Aucun stage publié à venir','Les dates publiées par les formateurs seront visibles ici.','calendar'),go('stages','Agenda'))}`
}
const columns={
 demandes:['Nom','Type','Ville','E-mail','Téléphone','Modules','État','Réception'],
 formateurs:['Nom','Ville','Code postal','E-mail professionnel','Téléphone','Modules actifs','Statut','Stages à venir'],
 habilitations:['Nom','Ville','Module','Fin de validité','Échéance','Demande de recyclage'],
 stages:['Date','Heure','Ville','Module','Formateur','Places','Inscriptions','Statut']
}
const extracts={
 demandes:q=>[q.name,types[q.type],q.city,q.email,q.phone,q.modules.map(short).join(', '),decisions[decision(q)],localTime(q.createdAt)],
 formateurs:({t,active,status,stages})=>[t.name,t.city,t.zip,t.email,t.phone,active.map(m=>m.short).join(', '),profileState[status],stages],
 habilitations:q=>[q.t.name,q.t.city,q.m.short,q.until,q.label,q.request?'Oui':'Non'],
 stages:({s,t,confirmed,status})=>[s.date,s.time,s.city,short(s.module),t?.name,s.capacity,confirmed.length,publication[status]]
}
const selector=(key,title,options,initial='')=>`<label class="field">${title}<select name="${key}" ${key==='area'?'id="area-select"':''}>${Object.entries(options).map(([v,label])=>`<option value="${h(v)}" ${v===initial?'selected':''}>${h(label)}</option>`).join('')}</select></label>`
function list(root,page,sub,reg){
 const moduleOptions={'':'Tous les modules',...Object.fromEntries(MODULES.map(m=>[m.id,m.short]))}
 const mod=selector('mod','Module',moduleOptions)
 const places=new Map()
 for(const q of reg.requests.filter(q=>q.type==='local')){
  const id=norm(q.city),area=places.get(id)||{name:q.city,count:0};area.count++;places.set(id,area)
 }
 const areas=[...places.entries()].sort((a,b)=>b[1].count-a[1].count)
 const city=areas.length?selector('area','Stages par ville',{'':'Toutes les villes',...Object.fromEntries(areas.map(([k,a])=>['v'+k,a.name+' ('+a.count+')']))}):''
 const views={
  demandes:{source:reg.requests,render:lines.request,
   filters:selector('status','Suivi',{open:'À traiter et en cours',all:'Toutes les demandes',archived:'Classées',processed:'Traitées',pending:'À traiter',reviewing:'En cours',accepted:'Retenues',declined:'Refusées'},sub==='archives'?'archived':'open')+
     selector('kind','Type',{'':'Tous les types',...types},sub==='recyclages'?'renewal':'')+city,
   include:(q,f)=>matches(f.q,q.name,q.city,q.email,q.phone,q.message,...q.modules.map(short))&&(!f.kind||q.type===f.kind)&&
    (!f.area||q.type==='local'&&'v'+norm(q.city)===f.area)&&(f.status==='open'?q.status==='pending':f.status==='archived'?q.status==='processed':f.status==='all'||decision(q)===f.status)},
  formateurs:{source:reg.members,render:lines.member,filters:selector('status','Profil',{'':'Tous les profils',...profileState},sub==='activation'?'waiting':'')+mod,
   include:({t,status,active},f)=>matches(f.q,t.name,t.email,t.phone,t.city,t.zip)&&(!f.status||status===f.status)&&(!f.mod||active.some(m=>m.id===f.mod))},
  habilitations:{source:reg.qualifications,render:lines.credential,
   filters:selector('status','Échéance',{'':'Toutes les échéances',due:'Sous 60 jours',urgent:'Sous 30 jours',soon:'31 à 60 jours',expired:'Expirées',current:'En cours de validité',requested:'Recyclage demandé'},sub==='echeances'?'due':'')+mod,
   include:({t,key,days,m,request},f)=>matches(f.q,t.name,t.city,t.email,t.zip)&&(!f.mod||m.id===f.mod)&&
     (!f.status||key===f.status||f.status==='current'&&days>=0||f.status==='due'&&days>=0&&days<=60||f.status==='requested'&&request)},
  stages:{source:reg.events,render:lines.event,filters:selector('status','Publication',{'':'Tous les stages',active:'Publiés à venir',blocked:'Suspendus ou non couverts',...publication},sub==='actifs'?'active':sub==='bloques'?'blocked':'')+mod,
   include:({s,t,status},f)=>matches(f.q,s.city,s.address,s.zip,t?.name,s.date,short(s.module))&&(!f.mod||s.module===f.mod)&&
    (!f.status||f.status===status||f.status==='active'&&['published','full'].includes(status)||f.status==='blocked'&&['held','invalid'].includes(status))}
 }
 const v=views[page],id=page==='demandes'?'waiting':page
 const hints={demandes:'Nom, ville, message…',formateurs:'Nom, ville, e-mail…',habilitations:'Formateur, ville…',stages:'Ville, formateur, date…'}
 const intro=page==='habilitations'?`<div class="ad-reminder">${icon('clock')}<span><strong>${reg.expired.length} expirée${reg.expired.length===1?'':'s'} · ${reg.due.length} sous 60 jours</strong> · Chaque habilitation est valable deux ans après validation.</span>${go('demandes/recyclages','Recyclages')}</div>`:''
 root.innerHTML=`${intro}<section class="ad-panel"><form class="ad-filters">
 <label class="field">Rechercher<span>${icon('search')}<input type="search" name="q" maxlength="120" placeholder="${hints[page]}" autocomplete="off"></span></label>
 ${v.filters}</form>
 <div class="ad-toolbar"><strong aria-live="polite"></strong><button class="ad-clear" type="button">Réinitialiser</button>
 <button class="btn secondary small" type="button" data-export>${icon('download')} Exporter en CSV</button></div><div id="${id}"></div></section>`
 const form=root.querySelector('form'),count=root.querySelector('.ad-toolbar strong'),out=root.querySelector('#'+id),save=root.querySelector('[data-export]')
 let filtered=[]
 function update(){
  const data=Object.fromEntries(new FormData(form))
  filtered=v.source.filter(row=>v.include(row,data))
  count.textContent=filtered.length+' résultat'+(filtered.length>1?'s':'')
  save.disabled=!filtered.length
  out.innerHTML=filtered.length?filtered.map(v.render).join(''):empty(v.source.length?'Aucun résultat':'Aucune donnée pour le moment',v.source.length?'Essayez une autre recherche ou réinitialisez les filtres.':page==='habilitations'?'Ouvrez une fiche dans Formateurs pour y valider un module.':'','search')
 }
 form.onsubmit=e=>{e.preventDefault();update()};form.oninput=update;form.onchange=update
 root.querySelector('.ad-clear').onclick=()=>{form.reset();for(const control of form.querySelectorAll('select'))control.value=control.name==='status'&&page==='demandes'?'all':'';update()}
 save.onclick=()=>exportList(page,[columns[page],...filtered.map(extracts[page])])
 update()
}

function historyView(item){
 return item.history?.length?`<details class="ad-log"><summary>Historique (${item.history.length})</summary>${item.history.slice().reverse().map(x=>`<div><small>${localTime(x.at)}</small><p>${h(x.label)}</p></div>`).join('')}</details>`:''
}
const contact=t=>`<div class="ad-contact">${t.email?`<a href="mailto:${h(encodeURIComponent(t.email).replace('%40','@'))}">${icon('mail')}${h(t.email)}</a>`:''}
 ${t.phone?`<a href="tel:${h(t.phone.replace(/[^+0-9]/g,''))}">${icon('phone')}${h(t.phone)}</a>`:''}</div>`
const errorBox='<p class="err" role="alert"></p>'
const note=txt=>`<p class="ad-info">${txt}</p>`
function applicationInfo(q,demo){
 if(q.accountStatus==='linked')return note('Compte rattaché. Les habilitations se gèrent séparément depuis la fiche du formateur.')
 if(q.accountStatus==='waiting'){
  const expires=q.inviteExpiresAt&&localTime(q.inviteExpiresAt)
  const detail=demo?'Simulez la première connexion sans saisir de mot de passe.':
    (expires?(Date.parse(q.inviteExpiresAt)>Date.now()?'Lien valable jusqu’au ':'Lien expiré le ')+expires+'. ':'')+
     'Un nouveau lien remplace le précédent. Rouvrir ou refuser la candidature annule l’invitation.'
  return '<div class="ad-invitation"><b>En attente d’activation</b><p>'+detail+'</p>'+
   action(demo?'demoActivate':'invite',q.id,demo?'Simuler la première connexion':'Renouveler le lien','')+'</div>'
 }
 return note('En retenant cette candidature, vous ouvrez un accès privé sans habilitation. Si le compte existe déjà et que son adresse est confirmée, le rattachement est automatique.')
}

function welcome(invitation,id,demo,run){
 if(!invitation){
  modal('Compte rattaché',`<div class="ad-sheet"><p>Le formateur peut se connecter avec son mot de passe habituel. Ses habilitations restent inchangées.</p>
   <div class="row"><a class="btn" href="#/admin/formateurs" data-cmd="done">Voir les formateurs</a></div></div>`)
  return
 }
 const address=h(invitation.email)
 if(demo){
  const dlg=modal('Fiche privée créée',`<div class="ad-sheet"><p>Le dossier de <b>${address}</b> est prêt. Sur le site, vous pourrez transmettre un lien d’activation personnel.</p>
   ${note('Démonstration locale. Aucun envoi, aucun mot de passe et aucune habilitation automatique.')}
   <button id="ad-try" class="btn">Simuler la première connexion</button>${errorBox}</div>`)
  dlg.querySelector('#ad-try').onclick=async e=>{
   e.target.disabled=true
   try{await run({type:'demoActivate',id});closeModal();location.hash='/espace'}
   catch(error){dlg.querySelector('.err').textContent=error.message;e.target.disabled=false}
  }
  return
 }
 const href=new URL('/#/activation/'+invitation.token,invitation.origin||location.origin).href
 const dlg=modal('Invitation prête',`<div class="ad-sheet">
  <p>Transmettez ce lien uniquement à <b>${address}</b>. Aucun message n’a été envoyé.</p>
  <div class="ad-invitation">
   <label class="field">Lien d’activation<input id="invite-link" type="text" autocomplete="off" readonly value="${h(href)}"></label>
   <small>Valable jusqu’au ${localTime(invitation.expiresAt)} · heure de Paris</small>
   <button type="button" class="btn" id="invite-copy">${icon('link')} Copier le lien</button>
   <small id="invite-status" role="status"></small>
  </div>
  ${note('Cette version privée nécessite aussi un accès Vercel. Après fermeture, vous pourrez générer un nouveau lien depuis la fiche du formateur.')}
  <div class="row">${cmd('done','','Fermer')}</div></div>`)
 const input=dlg.querySelector('#invite-link'),status=dlg.querySelector('#invite-status')
 dlg.querySelector('#invite-copy').onclick=async()=>{
  try{await navigator.clipboard.writeText(input.value);status.textContent='Lien copié.'}
  catch{input.focus();input.select();status.textContent='Lien sélectionné. Copiez-le avec votre navigateur.'}
 }
 input.onfocus=()=>input.select()
 // Le même dialog sert à la confirmation et au lien. L'événement de
 // fermeture précédent peut arriver alors que le nouveau lien est affiché.
 function clearInvite(){
  if(dlg.open&&input.isConnected)return
  input.value=''
  input.removeAttribute('value')
  dlg.removeEventListener('close',clearInvite)
 }
 dlg.addEventListener('close',clearInvite)
}

function requestSheet(q,demo){
 const fee=q.type==='training'?PRICES.training[q.modules.length]:q.type==='renewal'?PRICES.renewal:0
 const open=q.status==='pending',current=q.decision||q.status
 const options=q.accountStatus==='linked'?{accepted:'Candidature retenue'}:q.renewedAt?{processed:'Recyclage validé'}:{pending:'À traiter',reviewing:'En cours',...(q.type==='training'?{accepted:'Candidature retenue'}:{}),declined:'Refusée',processed:'Traitée'}
 return `<div class="ad-sheethead">${who(q,q.city||'Ville non renseignée')}${stateTag(decisions[decision(q)],decision(q))}</div>
 ${contact(q)}<small>Reçue le ${localTime(q.createdAt)}</small>
 ${q.modules.length?`<p><b>${q.modules.map(short).join(' · ')}</b>${fee?' · '+money(fee):''}</p>`:''}
 ${q.message?`<p class="ad-msg">${h(q.message)}</p>`:''}
 ${q.until?note('Recyclage validé jusqu’au '+dateFr(q.until)+'.'):''}
 ${q.type==='training'?applicationInfo(q,demo):''}
 ${q.type==='renewal'&&open?note('Seule la validation du recyclage renouvelle les modules. Classer le dossier conserve les échéances actuelles.'):''}
 <div class="row">
 ${q.type==='training'&&!q.accountStatus&&current!=='declined'?cmd('linkTrainer',q.id,demo?'Retenir la candidature · démonstration':'Retenir la candidature',''):''}
 ${q.trainerId&&q.accountStatus!=='waiting'?cmd('qualify',q.trainerId,'Habilitations'):''}
 ${q.type==='renewal'&&open?cmd('renew',q.id,'Valider le recyclage',''):''}</div>
 <form class="ad-form" id="ad-review">
 ${selector('decision','Suivi du dossier',options,current)}
 <label class="field">Note interne<textarea rows="3" name="note" maxlength="1500" placeholder="Prochaine étape, date de rappel…">${h(q.adminNote)}</textarea></label>
 <small>Réservé à l’administration. Aucun message automatique.</small>
 ${errorBox}<div class="row"><button class="btn small" type="submit">Enregistrer le suivi</button>
 ${open?cmd('process',q.id,q.type==='training'?'Classer sans retenir':'Marquer comme traitée'):''}</div></form>${historyView(q)}`
}
function memberSheet(t,reg,mod,demo){
 if(t.pendingActivation){
  const q=reg.requests.find(r=>r.trainerId===t.id&&r.accountStatus==='waiting')
  if(!q)return note('Actualisez la liste des formateurs.')
  return contact(q)+applicationInfo(q,demo)+action('request',q.id,'Voir la candidature')
 }
 const status=reg.members.find(x=>x.t===t).status
 const stages=reg.events.filter(x=>x.t===t&&x.future&&x.s.status!=='cancelled')
 const r=reg.renewals.get(t.id)
 const picked=MODULES.find(m=>m.id===mod)?.id
 return `<div class="ad-sheethead">${who(t,[t.zip,t.city].filter(Boolean).join(' '))}${stateTag(profileState[status],status)}</div>
 ${contact(t)}${t.onHold?note('Suspension en cours · '+h(t.holdReason)):''}
 <div class="row">${action('edit',t.id,'Modifier les coordonnées')}${status==='active'?`<a class="btn small secondary" href="#/formateur/${attr(t.id)}">Voir le profil ${icon('arrow')}</a>`:''}</div>
 <h3>Habilitations</h3>
 <div class="ad-records">${MODULES.map(m=>{
  const q=reg.qualifications.find(x=>x.t===t&&x.m.id===m.id)
  return `<div class="${picked===m.id?'is-picked':''}"><span><b>${m.short}</b><small>${q?shortDay(q.until):'Non habilité'}</small></span>${q?stateTag(q.label,q.key):''}</div>`
 }).join('')}</div>
 <div class="row">${cmd('qualify',t.id,'Gérer les habilitations','',picked)}
 ${r?action('request',r.id,'Demande de recyclage'):''}</div>
 ${stages.length?`<h3>Stages à venir (${stages.length})</h3>${stages.map(row=>`<button class="ad-rowlink" ${data('stage',row.s.id)}>${h(row.s.city)} · ${shortDay(row.s.date)} ${icon('chevron')}</button>`).join('')}`:''}
 ${historyView(t)}<div class="row ad-moderate">${action('holdTrainer',t.id,t.onHold?'Lever la suspension':'Suspendre les publications',t.onHold?'secondary':'secondary ad-danger')}</div>`
}
function stageSheet(row){
 const {s,t,participants,confirmed,status,live}=row
 return `<div class="ad-sheethead"><b>${short(s.module)} · ${h(s.city)}</b>${stateTag(publication[status],status)}</div>
 <p>${dateFr(s.date)} à ${h(s.time)} · ${s.price?money(s.price):'Gratuit'}<br>${h(s.address)}, ${h(s.zip)} ${h(s.city)}</p>
 <div class="row">${action('member',s.trainerId,h(t?.name))}${live?`<a class="btn small secondary" href="#/stage/${attr(s.id)}">Voir la fiche ${icon('arrow')}</a>`:''}</div>
 ${s.onHold?note('Publication suspendue · '+h(s.holdReason)):''}
 ${t?.onHold?note('Les publications du formateur sont suspendues.'):''}
 ${status==='invalid'?note('L’habilitation du formateur ne couvre pas cette date.'):''}
 <div class="ad-sheethead"><h3>Inscrits (${confirmed.length} / ${s.capacity})</h3>${confirmed.length?action('attendees',s.id,icon('download')+' Liste CSV'):''}</div>
 ${participants.length?`<div class="ad-records">${participants.slice().sort((a,b)=>b.status.localeCompare(a.status)).map(r=>`<div><span><b>${h(r.name)}</b>${contact(r)}${r.history?.length?historyView(r):''}</span>
 ${r.status==='cancelled'?badge('Désistement'):s.status==='cancelled'?badge('Stage annulé'):row.future?action('cancelRegistration',r.id,'Désistement'):badge('Inscrit','green')}</div>`).join('')}</div>`:note('Aucune inscription à cette date.')}
 ${historyView(s)}
 ${s.onHold||row.future&&['published','full'].includes(s.status)?`<div class="row ad-moderate">${action('holdStage',s.id,s.onHold?'Lever la suspension du stage':'Suspendre ce stage',s.onHold?'secondary':'secondary ad-danger')}</div>`:''}`
}
function correction(t){
 const controls=[['name','Nom public','text',100],['email','E-mail professionnel','email',180],['phone','Téléphone (facultatif)','tel',30],['city','Ville','text',90],['zip','Code postal','text',5]]
 return `<p>Coordonnées professionnelles de ${h(t.name)}. L’adresse de connexion du compte reste inchangée.</p><form class="ad-form">
 ${controls.map(([name,label,type,max])=>`<label class="field">${label}<input type="${type}" name="${name}" value="${h(t[name])}" maxlength="${max}" ${name==='zip'?'inputmode="numeric" pattern="[0-9]{5}"':''} ${name==='phone'?'':'required'}></label>`).join('')}
 <small>Un changement de ville ou de code postal réinitialise la position manuelle sur la carte.</small>${errorBox}
 <button class="btn">Enregistrer les coordonnées</button></form>`
}
function holdForm(item,trainer,affected){
 const lift=item.onHold
 const count=affected.reduce((n,x)=>n+x.confirmed.length,0)
 const subject=trainer?item.name:item.city+' · '+shortDay(item.date)
 return `<b>${h(subject)}</b><p>${lift?'Les publications qui remplissent les conditions de visibilité et d’habilitation pourront à nouveau apparaître. Les autres suspensions restent en vigueur.':
 (trainer?'Le profil et ses stages seront masqués. Le formateur conservera son compte et ses brouillons.':'Le stage sera masqué et les inscriptions fermées.')}</p>
 ${note('Les inscriptions restent enregistrées. '+(count?count+' participant'+(count===1?' est concerné':'s sont concernés')+'. ':'')+'Aucun e-mail automatique ne sera envoyé.')}
 <form class="ad-form">${lift?'':`<label class="field">Motif interne<textarea name="reason" maxlength="500" required rows="3"></textarea></label>`}${errorBox}
 <button class="btn ${lift?'':'ad-red'}">${lift?'Confirmer la réactivation':'Confirmer la suspension'}</button></form>`
}

export function admin(root,{state,route,render,run,demo}){
 const reg=registry(state)
 const rawPage=route[1]==='members'?'formateurs':route[1]==='events'?'stages':route[1]
 const page=Object.hasOwn(pages,rawPage)?rawPage:''
 const nav=Object.entries(pages).map(([key,[label,ic]])=>`<a href="${path(key)}" ${page===key?'aria-current="page"':''}>${svg(ic)}<span>${label}</span>${key==='demandes'&&reg.pending.length?`<b>${reg.pending.length}</b>`:''}</a>`).join('')
 const descriptions={demandes:'Candidatures, recyclages, stages et messages reçus.',formateurs:'Profils, coordonnées et droits de publication du réseau.',habilitations:'Suivez la validité de chaque module et les demandes de recyclage.',stages:'Publications, capacités et listes des participants.','':dateFr(today())}
 root.innerHTML=`<div class="ad-shell"><aside class="ad-side"><div class="ad-side-label">Pilotage du réseau</div>
 <nav aria-label="Administration Vital Protect">${nav}</nav><div class="ad-support">${icon('shield')}<div><strong>Accès administrateur</strong><small>Vital Protect</small></div></div></aside>
 <div class="ad-contents"><div class="ad-title"><div><h1>${pages[page][0]}</h1><p>${descriptions[page]}</p></div>
 <div class="row"><button type="button" class="btn small secondary" data-ad="refresh">Actualiser</button>
 ${['','formateurs'].includes(page)?linkButton(demo):''}</div></div>
 <div id="ad-body"></div></div></div>`
 const body=root.querySelector('#ad-body')
 if(!page)body.innerHTML=overview(reg,demo)
 else list(body,page,route[2],reg)
 function dialog(title,html,save){
  const d=modal(title,'<div class="ad-sheet">'+html+'</div>')
  const box=d.querySelector('.ad-sheet')
  box.onclick=event=>{
   const approve=event.target.closest('[data-cmd=linkTrainer]')
   if(!approve)return dispatch(event)
   const q=reg.requests.find(r=>r.id===approve.dataset.id&&r.type==='training')
   if(!q)return
   const comment=box.querySelector('[name=note]').value
   dialog('Retenir la candidature',`<form class="ad-form">
    <label class="field">Candidat<input name="name" readonly value="${h(q.name)}"></label>
    <label class="field">Adresse du compte<input name="email" readonly value="${h(q.email)}"></label>
    <p>Un compte confirmé sera rattaché immédiatement. Sinon, vous recevrez un lien à transmettre au candidat.</p>
    ${note('La nouvelle fiche reste privée. Aucun module ne sera validé et aucune invitation ne sera envoyée automatiquement.')}
    ${errorBox}<button class="btn">Confirmer la candidature</button></form>`,()=>[
     {type:'review',id:q.id,decision:'accepted',note:comment,expected:q.decision||q.status,expectedUpdatedAt:q.updatedAt||''},'Candidature retenue.'])
  }
  const form=box.querySelector('form')
  if(form&&save){
   if(form.id==='ad-review'){
    const values=()=>new URLSearchParams(new FormData(form)).toString()
    const initial=values()
    box.addEventListener('click',event=>{
     const action=event.target.closest('[data-cmd],[data-ad]')
     if(!action||['linkTrainer','process'].includes(action.dataset.cmd)||values()===initial)return
     if(!window.confirm('Le suivi du dossier a été modifié. Continuer sans enregistrer ces changements ?')){
      event.preventDefault()
      event.stopImmediatePropagation()
     }
    },true)
   }
   let busy=false
   const post=async event=>{
    event.preventDefault()
    if(busy||!form.reportValidity())return
    const values=Object.fromEntries(new FormData(form))
    const finished=event.target.dataset.cmd==='process'
    busy=true
    const controls=box.querySelectorAll('button')
    controls.forEach(button=>button.disabled=true)
    try{
     const [request,msg]=save(values,finished)
     const affected=reg.requests.find(q=>q.id===request.id)
     const approved=request.type==='invite'||request.type==='review'&&request.decision==='accepted'&&!affected?.accountStatus
     if(request.type==='review'&&affected?.accountStatus==='waiting'&&request.decision!=='accepted'&&
       !window.confirm('Retirer cette acceptation et annuler le lien d’activation ?')){
      controls.forEach(button=>button.disabled=false);busy=false;return
     }
     const response=await run(request)
     if(!box.isConnected||!d.open)return
     closeModal()
     const filters=root.querySelector('.ad-filters'),query=filters?Object.fromEntries(new FormData(filters)):null
     await render()
     const next=root.querySelector('.ad-filters')
     if(query&&next&&location.hash.split('/')[2]===page){
      for(const field of next.elements){
       if(query[field.name]!==undefined&&(field.tagName!=='SELECT'||[...field.options].some(o=>o.value===query[field.name])))field.value=query[field.name]
      }
      next.dispatchEvent(new Event('input'))
     }
     if(approved&&root.querySelector('.ad-shell')&&!d.open)return welcome(response.invitation,request.id,demo,run)
     toast(msg)
    }catch(error){
     const label=form.querySelector('.err')
     label.textContent=error.message;label.scrollIntoView({block:'nearest'})
     controls.forEach(button=>button.disabled=false);busy=false
    }
   }
   form.onsubmit=post
   const quick=box.querySelector('[data-cmd=process]')
   if(quick){
    quick.onclick=post
    const decision=form.elements.decision
    const initial=decision.value
    decision.addEventListener('change',()=>{quick.hidden=decision.value!==initial})
   }
  }
  d.querySelector('.x').focus()
 }
 function dispatch(event){
  const button=event.target.closest('[data-ad]')
  if(!button)return
  const {ad,id,module}=button.dataset
  const q=reg.requests.find(r=>r.id===id),person=reg.members.find(x=>x.t.id===id)?.t
  const row=reg.events.find(x=>x.s.id===id)
  if(ad==='refresh'){render();return}
  if(ad==='invite'&&q?.accountStatus==='waiting'){
   dialog('Renouveler le lien',`<p>Le lien précédent de <b>${h(q.email)}</b> cessera de fonctionner. Si cette adresse vient d’être confirmée, le compte sera directement rattaché.</p>
    <form class="ad-form">${errorBox}<button class="btn">Confirmer le renouvellement</button></form>`,
    ()=>[{type:'invite',id,expectedUpdatedAt:q.updatedAt},'Lien renouvelé.'])
  }
  if(ad==='demoActivate'&&demo&&q?.accountStatus==='waiting'){
   welcome({email:q.email},id,true,run)
  }
  if(ad==='request'&&q){
   dialog(types[q.type],requestSheet(q,demo),(v,finished)=>[
    {type:'review',id,decision:finished?'processed':v.decision,note:v.note,expected:q.decision||q.status,expectedUpdatedAt:q.updatedAt||''},
    finished?'Demande traitée.':'Suivi enregistré.'])
  }
  if(ad==='member'&&person)dialog(person.name,memberSheet(person,reg,module,demo))
  if(ad==='stage'&&row)dialog('Suivi du stage',stageSheet(row))
  if(ad==='attendees'&&row)exportList('inscrits-'+row.s.date,[['Date','Ville','Module','Participant','E-mail','Téléphone'],...row.confirmed.map(p=>[row.s.date,row.s.city,short(row.s.module),p.name,p.email,p.phone])])
  if(ad==='edit'&&person)dialog('Modifier le profil',correction(person),profile=>[{type:'editTrainer',trainerId:id,profile},'Coordonnées mises à jour.'])
  if(ad==='holdStage'||ad==='holdTrainer'){
   const trainer=ad==='holdTrainer',target=trainer?person:row?.s
   if(!target)return
   const affected=reg.events.filter(x=>x.future&&x.s.status!=='cancelled'&&(trainer?x.s.trainerId===id:x.s.id===id))
   dialog(target.onHold?'Lever la suspension':'Suspendre la publication',holdForm(target,trainer,affected),v=>[
    {type:ad,...(trainer?{trainerId:id}:{id}),hold:!target.onHold,reason:v.reason||'',expected:!!target.onHold},
    target.onHold?'Suspension levée.':'Publication suspendue.'])
  }
  if(ad==='cancelRegistration'){
   const event=reg.events.find(x=>x.participants.some(r=>r.id===id)),participant=event?.participants.find(r=>r.id===id)
   if(!participant)return
   dialog('Confirmer le désistement',`<p>Retirer ${h(participant.name)} de la liste des inscrits à ${h(event.s.city)} le ${shortDay(event.s.date)} ?</p>
   ${note('Le désistement restera visible dans la liste. Aucun message ni remboursement ne sera déclenché.')}
   <form class="ad-form">${errorBox}<button class="btn ad-red">Confirmer le désistement</button></form>`,
    ()=>[{type:'cancelRegistration',id},'Désistement enregistré.'])
  }
 }
 root.onclick=dispatch
}
