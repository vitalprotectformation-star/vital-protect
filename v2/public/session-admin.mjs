import {MODULES, PRICES, today, sessionCompatible, sessionRemaining, sessionPrice, sessionStarted, sessionEnded,
 paymentAllowsCancellation, paymentLabel, canSyncPayment} from './model.mjs'
import {esc as h, icon, money, modal, closeModal, toast} from './ui.mjs'
import {short, shortDay, matches, exportList} from './admin-data.mjs'

const home='#/admin/sessions'
const path=s=>home+'/'+encodeURIComponent(s.id)
const types={training:'Formation initiale',renewal:'Recyclage'}
const states={published:'Ouverte',full:'Complète',closed:'Inscriptions closes',draft:'Brouillon',running:'En cours',past:'Terminée',cancelled:'Annulée'}
const tones={published:'green',full:'amber',running:'blue',cancelled:'red'}
const attendance={'':'À renseigner',present:'Présent',absent:'Absent'}
const tag=(text,color='')=>`<span class="ad-badge ${color}">${h(text)}</span>`
const command=(action,label,id='',style='secondary')=>`<button class="btn small ${style}" type="button" data-sa="${action}" data-id="${h(id)}">${label}</button>`
const empty=(title,text)=>`<div class="ad-empty">${icon('calendar')}<div><strong>${title}</strong><p>${text}</p></div></div>`
const plural=(n,text)=>n+' '+text+(n>1?'s':'')
const confirmed=s=>s.bookings.filter(b=>b.status==='confirmed')
const dates=s=>shortDay(s.date)+(s.date===s.endDate?'':' – '+shortDay(s.endDate))
const schedule=s=>dates(s)+' · '+s.time+' – '+s.endTime
const modules=m=>m.map(short).join(' · ')
const option=(key,label,value)=>`<option value="${h(key)}" ${value===key?'selected':''}>${h(label)}</option>`
const select=(key,label,values,current)=>`<label class="field">${label}<select name="${key}">${Object.entries(values).map(([v,name])=>option(v,name,current)).join('')}</select></label>`
const dateSort=(a,b)=>(a.date+a.time).localeCompare(b.date+b.time)
function status(s){
 if(s.status==='cancelled')return 'cancelled'
 if(s.status==='draft')return 'draft'
 if(sessionEnded(s))return 'past'
 if(sessionStarted(s))return 'running'
 if(s.status==='closed')return 'closed'
 return sessionRemaining(s)>0?'published':'full'
}
const badge=s=>tag(states[status(s)],tones[status(s)])
const progress=s=>`<span class="ad-cap">${confirmed(s).length} / ${s.capacity} inscrits<progress aria-label="Places réservées" max="${s.capacity}" value="${confirmed(s).length}"></progress></span>`
function sessionLine(s){
 const month=new Date(s.date+'T12:00Z').toLocaleDateString('fr-FR',{month:'short'}).replace('.','')
 return `<a class="ad-line sa-line" data-session-link="${h(s.id)}" href="${h(path(s))}">
  <span class="ad-person">
   <span class="ad-date"><b>${h(s.date.slice(-2))}</b>${h(month)}</span>
   <span><b>${h(s.city)} · ${types[s.type]}</b><small>${h(schedule(s))}</small></span>
  </span>
  <span class="ad-col">${h(modules(s.modules))}</span>
  ${progress(s)}${badge(s)}${icon('chevron')}
 </a>`
}
function list(root,sessions){
 if(!sessions.length){
  root.innerHTML=`<section class="ad-guide"><div>${icon('calendar')}</div><div><h2>Planifiez votre première session</h2>
   <p>Choisissez « Nouvelle session » pour préparer une formation initiale ou une journée de recyclage. Enregistrez un brouillon ou ouvrez les demandes d’inscription.</p></div></section>`
  return
 }
 const upcoming=s=>!sessionEnded(s)&&s.status!=='cancelled'
 const ordered=sessions.slice().sort((a,b)=>upcoming(a)!==upcoming(b)?(upcoming(a)?-1:1):upcoming(a)?dateSort(a,b):dateSort(b,a))
 root.innerHTML=`<section class="ad-panel">
  <form class="ad-filters" id="sa-filters">
   <label class="field">Rechercher<span>${icon('search')}<input type="search" name="q" placeholder="Ville, adresse, module…"></span></label>
   ${select('type','Parcours',{'':'Tous les parcours',...types})}
   ${select('status','État',{'':'Tous les états',future:'À venir',...states})}
  </form>
  <div class="ad-toolbar"><strong aria-live="polite"></strong><button class="ad-clear" type="button">Réinitialiser</button></div>
  <div id="sa-results"></div></section>`
 const form=root.querySelector('form')
 function update(){
  const {type,status:filter,q}=Object.fromEntries(new FormData(form))
  const rows=ordered.filter(s=>(!type||s.type===type)&&matches(q,s.city,s.zip,s.address,types[s.type],modules(s.modules),s.date)&&
   (!filter||filter===status(s)||filter==='future'&&!sessionStarted(s)&&s.status!=='cancelled'))
  root.querySelector('.ad-toolbar strong').textContent=plural(rows.length,'session')
  root.querySelector('#sa-results').innerHTML=rows.map(sessionLine).join('')||empty('Aucun résultat','Modifiez les filtres ou réinitialisez la recherche.')
 }
 form.oninput=update
 form.onchange=update
 form.onsubmit=e=>{e.preventDefault();update()}
 root.querySelector('.ad-clear').onclick=()=>{form.reset();update()}
 update()
}

const errorBox='<p class="err" role="alert"></p>'
const field=(key,label,type,value,attrs='')=>`<label class="field">${label}<input required type="${type}" name="${key}" value="${h(value)}" ${attrs}></label>`
const price=(key,label,v)=>field(key,label,'number',v,'min="0" max="100000" step="0.01" inputmode="decimal"')
function editor(s,submit){
 const locked=s&&confirmed(s).length>0
 const training=s?.type==='training'?s.prices:PRICES.training
 const renewal=s?.type==='renewal'?s.prices[1]:PRICES.renewal
 const choices=s?.modules??MODULES.map(m=>m.id)
 const dlg=modal(s?'Modifier la session':'Nouvelle session',`<form class="ad-form sa-form" id="sa-editor">
  ${locked?'<p class="notice">Des places sont réservées. Vous pouvez ajuster la capacité, les informations pratiques et les inscriptions.</p>':''}
  <fieldset class="sa-grid" ${locked?'disabled':''}>
   <div class="sa-wide">${select('type','Parcours',types,s?.type||'training')}</div>
   <div class="sa-wide sa-options" data-initial>
    <strong>Modules proposés</strong>
    <div class="row">${MODULES.map(m=>`<label><input type="checkbox" name="module" value="${m.id}" ${choices.includes(m.id)?'checked':''}>${h(m.short)}</label>`).join('')}</div>
   </div>
   ${field('date','Début','date',s?.date,'min="'+today()+'"')}
   ${field('time','Heure de début','time',s?.time||'09:00')}
   ${field('endDate','Fin','date',s?.endDate,'min="'+today()+'"')}
   ${field('endTime','Heure de fin','time',s?.endTime||'17:00')}
   <small class="sa-wide">Horaires de Paris. Une journée pour le recyclage.</small>
   <div class="sa-wide">${field('address','Adresse ou lieu','text',s?.address,'maxlength="200" autocomplete="off"')}</div>
   ${field('zip','Code postal','text',s?.zip,'maxlength="5" pattern="[0-9]{5}" inputmode="numeric"')}
   ${field('city','Ville','text',s?.city,'maxlength="90"')}
   <div class="sa-wide sa-prices" data-initial>${training.slice(1).map((v,i)=>price('price'+(i+1),plural(i+1,'module')+' (€)',v)).join('')}</div>
   <div class="sa-wide" data-renewal>${price('renewalPrice','Forfait de recyclage (€)',renewal)}</div>
  </fieldset>
  <div class="sa-grid">
   ${field('capacity','Places','number',s?.capacity,'min="'+Math.max(1,s?confirmed(s).length:0)+'" max="1000" inputmode="numeric"')}
   ${select('status','État',{...(!locked?{draft:'Brouillon'}:{}),published:'Ouvrir les inscriptions',closed:'Clore les inscriptions'},s?.status||'draft')}
  </div>
  <label class="field">Informations pratiques (facultatif)<textarea name="notes" rows="2" maxlength="1200" placeholder="Accès, matériel à prévoir…">${h(s?.notes)}</textarea></label>
  ${errorBox}<button type="submit" class="btn">Enregistrer</button>
 </form>`)
 const form=dlg.querySelector('form'),f=form.elements
 const modulesChosen=()=>[...form.querySelectorAll('[name=module]:checked')].map(i=>i.value)
 function sync(){
  const renewal=f.type.value==='renewal'
  for(const item of form.querySelectorAll('[data-initial]'))item.hidden=renewal
  form.querySelector('[data-renewal]').hidden=!renewal
  f.endDate.min=f.date.value||today()
  if(renewal||!f.endDate.value||f.endDate.value<f.date.value)f.endDate.value=f.date.value
  f.endDate.readOnly=renewal
  f.renewalPrice.disabled=!renewal
  for(let n=1;n<=3;n++){
   const inactive=renewal||n>modulesChosen().length
   f['price'+n].disabled=inactive
   f['price'+n].parentElement.hidden=inactive
  }
  form.querySelector('[name=module]').setCustomValidity(!renewal&&!modulesChosen().length?'Choisissez au moins un module.':'')
  f.endTime.setCustomValidity(f.date.value===f.endDate.value&&f.time.value>=f.endTime.value?'Choisissez une heure de fin postérieure au début.':'')
  form.querySelector('button').textContent={draft:'Enregistrer le brouillon',published:!s||s.status!=='published'?'Publier la session':'Enregistrer les modifications',closed:'Clore les inscriptions'}[f.status.value]
 }
 form.oninput=sync
 form.onchange=sync
 sync()
 submit(form,()=>{
  const renewal=f.type.value==='renewal'
  const session={...(s?{id:s.id}:{}),type:f.type.value,status:f.status.value,
   modules:renewal?MODULES.map(m=>m.id):modulesChosen(),
   prices:renewal?[0,Number(f.renewalPrice.value)]:[0,...[1,2,3].map(n=>Number(f['price'+n].value||training[n]))],
   capacity:Number(f.capacity.value)}
  for(const key of ['date','time','endDate','endTime','address','zip','city','notes'])session[key]=f[key].value.trim()
  return {type:'session',session,expectedUpdatedAt:s?.updatedAt}
 },'Session enregistrée.')
}

function available(state,s){
 const used=new Set((state.sessions||[]).filter(x=>x.status!=='cancelled').flatMap(x=>confirmed(x).map(b=>b.requestId)))
 return state.requests.filter(q=>q.type===s.type&&!used.has(q.id)&&
  (q.status==='pending'||q.type==='training'&&q.decision==='accepted'))
}
const eligible=(s,q)=>sessionCompatible(s,q.type,q.modules)&&(q.type==='renewal'?q.status==='pending':q.decision==='accepted'&&['linked','waiting'].includes(q.accountStatus))
const person=q=>`<div class="sa-name"><button class="ad-link" type="button" data-sa="request" data-id="${h(q.id)}">${h(q.name)} ${icon('chevron')}</button><small>${h(q.email)} · ${h(modules(q.modules))}</small></div>`

function paymentSummary(roster,mode){
 const expected=roster.reduce((n,b)=>n+Math.round(b.price*100),0)
 const paid=roster.reduce((n,b)=>n+(b.payment?.status==='paid'?Math.round(b.price*100):0),0)
 return `<div class="sa-pay-summary">
  <div><b>${mode==='demo'?'Simulation locale':'Paiements test'}</b>
  <span>Réglé en test <strong>${money(paid/100)}</strong> sur ${money(expected/100)} attendus</span></div>
  <small>${mode==='unavailable'?'Le compte Stripe de test n’est pas configuré. ':''}Aucun encaissement réel.</small>
 </div>`
}
function detail(root,s,requests,filtered,mode){
 const roster=confirmed(s),departed=s.bookings.filter(b=>b.status==='cancelled')
 const cancelled=s.status==='cancelled',future=!sessionStarted(s)
 const canEdit=!cancelled&&(future||s.status==='draft')
 const showPayments=!cancelled&&(mode||roster.some(b=>b.payment))
 const canCancel=s.bookings.every(paymentAllowsCancellation)
 const open=status(s)==='published'
 const booked=new Map(requests.map(q=>[q.id,q]))
 const tariffs=s.type==='training'?s.modules.map((_,i)=>plural(i+1,'module')+' · '+money(s.prices[i+1])):['Forfait · '+money(s.prices[1])]
 const requested=filtered.filter(q=>q.sessionId===s.id&&!s.bookings.some(b=>b.requestId===q.id))
 const waiting=requested.map(q=>{
  const ready=eligible(s,q)
  const text=!sessionCompatible(s,q.type,q.modules)?'Modules incompatibles':!ready?'À examiner':!open?'En attente':null
  return `<div class="sa-record">${person(q)}${text?tag(text,'amber'):command('book','Inscrire',q.id,'')}</div>`
 }).join('')
 const line=b=>{
  const q=booked.get(b.requestId)
  if(!q)return ''
  const withdrawn=b.status==='cancelled'
  const out=!cancelled&&!withdrawn&&(future||sessionEnded(s)&&b.attendance==='absent')
  const removable=paymentAllowsCancellation(b)
  const tone=b.payment?.status==='paid'?'green':['review','failed'].includes(b.payment?.status)?'red':removable?'':'amber'
  const call=!cancelled&&!withdrawn&&!future&&!q.renewedAt
  return `<div class="sa-record">
   ${person(q)}
   <span class="sa-amount">${money(b.price)}</span>
   ${showPayments&&!withdrawn?`<div class="sa-pay">${tag(paymentLabel(b),tone)}
    ${canSyncPayment(b,mode)?command('syncPayment','Vérifier le paiement',b.id):''}</div>`:''}
   ${call?command('attendance',attendance[b.attendance||''],b.id,'secondary sa-att '+(b.attendance||'')):q.renewedAt&&!withdrawn&&!cancelled?tag('Recyclage validé','green'):''}
   ${out&&removable?command('remove',future?'Désistement':'Retirer de la liste',b.id):''}
   ${out&&!removable?'<small class="sa-locked">Le paiement test bloque le retrait de cette inscription.</small>':''}
  </div>`
 }
 const attendanceText=!cancelled&&!future&&roster.length?`<div class="sa-hint">${plural(roster.filter(b=>b.attendance==='present').length,'présent')} · ${plural(roster.filter(b=>b.attendance==='absent').length,'absent')} · ${roster.filter(b=>!b.attendance).length} à renseigner. Ouvrez ensuite chaque dossier pour valider la formation.</div>`:''
 root.innerHTML=`<div class="row sa-nav"><a class="ad-link" href="${home}">${icon('back')} Toutes les sessions</a>
  ${canEdit?command('edit',icon('edit')+' Modifier'):''}</div>
  <article class="ad-panel sa-card">
   <div class="sa-top">
    <div><div class="row"><strong>${types[s.type]}</strong>${badge(s)}</div>
     <h2>${h(s.city)}</h2><p>${icon('calendar')} ${h(schedule(s))}</p>
     <p>${icon('mapPin')} ${h(s.address)} · ${h(s.zip)}</p></div>
    <div class="sa-gauge">${progress(s)}
     <small>${cancelled?'Liste conservée':plural(Math.max(0,s.capacity-roster.length),'place')+(s.capacity-roster.length>1?' libres':' libre')}</small></div>
   </div>
   <div class="sa-info"><p><b>${s.type==='training'?h(modules(s.modules)):'Tous les modules habilités'}</b></p>
    <div class="row">${tariffs.map(t=>tag(t,'blue')).join('')}</div>
    ${s.notes?`<p class="sa-notes">${h(s.notes)}</p>`:''}</div>
  </article>
  ${cancelled?'<div class="ad-warning">Session annulée. Prévenez les participants et proposez une autre date.</div>':''}
  ${future&&!cancelled&&waiting?`<section class="ad-panel"><div class="ad-panelhead"><h2>Demandes pour cette date (${requested.length})</h2></div>
    <div class="sa-hint">Une demande ne réserve aucune place. Cliquez sur un nom pour consulter le dossier.</div>${waiting}</section>`:''}
  <section class="ad-panel"><div class="ad-panelhead sa-head">
   <h2>${cancelled?'Liste initiale':future?'Inscrits':'Émargement'} (${roster.length})</h2>
   <div class="row">${roster.length?command('csv',icon('download')+' Exporter en CSV'):''}
   ${open?command('add',icon('plus')+' Ajouter un inscrit','',''):''}</div></div>
   ${attendanceText}
   ${showPayments?paymentSummary(roster,mode):''}
   ${roster.map(line).join('')||empty('Aucun inscrit',open?'Ajoutez une personne depuis son dossier de candidature retenue ou sa demande de recyclage.':'La liste se remplit à la confirmation des inscriptions.')}
   ${departed.length?`<details class="sa-removed"><summary>Désistements (${departed.length})</summary>${departed.map(line).join('')}</details>`:''}
  </section>
  ${canEdit&&future?canCancel?`<div class="sa-bottom">${command('cancel','Annuler la session','','secondary sa-danger')}</div>`:
   '<div class="ad-warning">Un paiement test en cours, validé ou à contrôler bloque l’annulation de cette session.</div>':''}`
}

function exportRoster(s,lookup,mode){
 const header=['Parcours','Début','Heure','Fin','Heure de fin','Ville','Code postal','Adresse','Nom','E-mail','Téléphone','Modules','Tarif (€)','Présence',mode==='demo'?'Paiement simulé':'Paiement test']
 const rows=confirmed(s).map(b=>{
  const q=lookup(b.requestId)
  return [types[s.type],s.date,s.time,s.endDate,s.endTime,s.city,s.zip,s.address,q.name,q.email,q.phone,modules(q.modules),String(b.price).replace('.',','),attendance[b.attendance||''],paymentLabel(b)]
 })
 exportList('session-'+s.date+(s.status==='cancelled'?'-annulee':''),[header,...rows])
}

export function sessionAdmin(root,{state,route,render,run,openRequest}){
 const sessions=state.sessions||[]
 const s=sessions.find(d=>d.id===route[2])
 const request=id=>state.requests.find(q=>q.id===id)
 function submit(form,makeAction,message){
  const button=form.querySelector('button[type=submit]'),err=form.querySelector('.err')
  form.onsubmit=async event=>{
   event.preventDefault()
   if(button.disabled)return
   button.disabled=true;err.textContent=''
   try{
    const action=makeAction()
    const result=await run(action)
    if(!form.isConnected||!form.closest('dialog')?.open)return
    closeModal()
    if(action.type==='session'&&!action.session.id&&result?.id)history.pushState(null,'',path(result))
    await render()
    toast(message)
   }catch(error){
    err.textContent=error.message
    button.disabled=false
    err.scrollIntoView({block:'nearest'})
   }
  }
 }
 function confirm(title,body,label,action,message,danger=false){
  const dlg=modal(title,`<div class="ad-sheet"><form class="ad-form">${body}${errorBox}<button class="btn ${danger?'ad-red':''}" type="submit">${label}</button></form></div>`)
  const form=dlg.querySelector('form')
  submit(form,()=>action(form),message)
  return form
 }
 const create=document.getElementById('ad-new-session')
 if(create)create.onclick=()=>editor(null,submit)
 if(!route[2])return list(root,sessions)
 if(!s){
  root.innerHTML=`<a class="ad-link" href="${home}">${icon('back')} Toutes les sessions</a><p>Cette session est introuvable.</p>`
  return
 }
 const filtered=available(state,s)
 detail(root,s,state.requests,filtered,state.paymentMode)
 function book(selected){
  const choices=filtered.filter(q=>eligible(s,q)&&(!selected||selected===q.id))
   .sort((a,b)=>Number(b.sessionId===s.id)-Number(a.sessionId===s.id)||a.name.localeCompare(b.name,'fr'))
  if(!choices.length){
   modal('Ajouter un inscrit',`<p>${s.type==='training'?'Aucune candidature retenue ne correspond aux modules de cette session.':'Aucune demande de recyclage disponible.'}</p><a class="btn" href="#/admin/demandes">Voir les demandes</a>`)
   return
  }
  const opts=choices.map(q=>option(q.id,q.name+' · '+q.email+(q.sessionId===s.id?' · Date souhaitée':''),selected)).join('')
  const form=confirm('Confirmer une inscription',`<p>${h(s.city)} · ${h(schedule(s))}</p>
    <label class="field">Dossier<select name="requestId" required>${opts}</select></label>
    <div id="sa-fee" class="ad-info"></div>
    <small>Une place sera réservée. Aucun paiement ni e-mail automatique.</small>`,
    'Confirmer l’inscription',form=>{
     const q=request(form.elements.requestId.value)
     return {type:'bookSession',sessionId:s.id,requestId:q.id,expectedPrice:sessionPrice(s,q.modules)}
    },'Inscription confirmée.')
  function fee(){
   const q=request(form.elements.requestId.value),price=sessionPrice(s,q.modules)
   const warning=q.sessionId&&q.sessionId!==s.id?'Le candidat avait demandé une autre date. Vérifiez son accord.':
    q.requestedPrice!=null&&price!==q.requestedPrice?'Le tarif a changé depuis la demande ('+money(q.requestedPrice)+'). Vérifiez son accord.':''
   form.querySelector('#sa-fee').innerHTML=`<b>${h(modules(q.modules))} · ${money(price)}</b>${warning?`<p>${warning}</p>`:''}`
  }
  form.onchange=fee;fee()
 }
 root.onclick=async event=>{
  const btn=event.target.closest('[data-sa]')
  if(!btn||btn.disabled)return
  const {sa,id}=btn.dataset
  const booking=s.bookings.find(b=>b.id===id)
  const who=booking&&request(booking.requestId)
  if(sa==='edit')editor(s,submit)
  if(sa==='request')openRequest(id)
  if(sa==='csv')exportRoster(s,request,state.paymentMode)
  if(sa==='syncPayment'&&booking?.status==='confirmed'&&canSyncPayment(booking,state.paymentMode)){
   btn.disabled=true
   try{
    await run({type:'syncPayment',sessionId:s.id,bookingId:id})
    if(btn.isConnected){await render();toast('Statut du paiement vérifié.')}
   }catch(error){toast(error.message)}
   finally{btn.disabled=false}
  }
  if(sa==='book'||sa==='add')book(id)
  if(sa==='cancel'&&s.bookings.every(paymentAllowsCancellation)){
   const session={...s,status:'cancelled'}
   delete session.bookings;delete session.remaining
   confirm('Annuler cette session ?',`<p>${h(s.city)} · ${h(schedule(s))}</p><p class="ad-info">Cette action est définitive. ${confirmed(s).length?'La liste des inscrits sera conservée. Prévenez les participants et prévoyez une autre date. Aucun e-mail automatique.':'La session disparaîtra du calendrier.'}</p>`,
    'Confirmer l’annulation',()=>({type:'session',session,expectedUpdatedAt:s.updatedAt}),'Session annulée.',true)
  }
  if(sa==='remove'&&who&&paymentAllowsCancellation(booking))confirm('Retirer cette inscription ?',`<p>${h(who.name)} · ${h(s.city)} · ${h(dates(s))}</p><p>Le dossier pourra être inscrit à une autre date. Aucun e-mail ni remboursement automatique.</p>`,
   'Confirmer le retrait',()=>({type:'cancelBooking',sessionId:s.id,bookingId:id}),'Inscription retirée.',true)
  if(sa==='attendance'&&who)confirm('Émargement',`<p><b>${h(who.name)}</b> · ${h(s.city)}</p>${select('attendance','Présence',attendance,booking.attendance||'')}<small>La validation pédagogique reste une étape distincte.</small>`,
   'Enregistrer la présence',form=>({type:'attendance',sessionId:s.id,bookingId:id,attendance:form.elements.attendance.value,expected:booking.attendance}),'Émargement enregistré.')
 }
}

