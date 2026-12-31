// Ce module est partagé entre la prévisualisation et la validation serveur.
export const MODULES=[
 {id:'m1',short:'Module 1',name:'Prévenir, éviter, réagir · Module 1',audience:'Grand public',duration:3,description:'Repérer les signes de tension, garder ses distances, poser une limite et choisir une issue.',image:'visuel-mise-distance.webp',objectives:['Observer les comportements et les issues possibles.','Exprimer une limite clairement et retrouver de la distance.','Choisir entre dialogue, évitement et mise à l’abri.']},
 {id:'m2',short:'Module 2',name:'Prévenir, éviter, réagir · Module 2',audience:'Grand public adulte',duration:3,description:'S’exercer à retrouver de l’espace et à se dégager dans des situations de proximité, en binôme et à son rythme.',image:'vital-protect-slide-4.webp',objectives:['Repérer les contraintes de déplacement.','Recréer de l’espace face à un partenaire.','Prendre de la distance et retrouver ses repères.']},
 {id:'pro',short:'Module pro',name:'Faire face aux situations tendues et comportements agressifs en milieu professionnel',audience:'Professionnels exposés aux tensions',duration:3,description:'Travailler la posture, les mots et la coordination avec son équipe face à une tension au travail.',image:'visuel-prevenir-proteger-agir.webp',objectives:['Reconnaître les signes d’escalade dans une interaction professionnelle.','S’entraîner à reformuler et poser un cadre.','Organiser le relais et le retour d’expérience en équipe.']}
]
export const PRICES={training:[0,490,590,690],renewal:249,years:2}
export const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Paris'}).format(new Date())
const clock=()=>new Intl.DateTimeFormat('fr-FR',{timeZone:'Europe/Paris',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date())
export function addYears(date,years){
 const d=new Date(date+'T12:00Z'),m=d.getUTCMonth()
 d.setUTCFullYear(d.getUTCFullYear()+years)
 if(m!==d.getUTCMonth())d.setUTCDate(0)
 return d.toISOString().slice(0,10)
}
const hasModule=m=>MODULES.some(v=>v.id===m)
export const eligible=(t,m,date=today())=>!!t&&!t.pendingActivation&&hasModule(m)&&!!t.qualifications?.[m]&&t.qualifications[m]>=date
export const upcoming=s=>s.date>today()||(s.date===today()&&s.time>clock())
export const remaining=(db,s)=>s.status==='full'||s.status==='cancelled'?0:Math.max(0,s.remaining??s.capacity-db.registrations.filter(r=>r.stageId===s.id&&r.status==='confirmed').length)
export function visibleStage(db,s){
 if(!s||s.onHold||!['published','full','cancelled'].includes(s.status))return false
 const trainer=db.trainers.find(t=>t.id===s.trainerId)
 return !!trainer&&!trainer.pendingActivation&&!trainer.onHold&&(s.status==='cancelled'||eligible(trainer,s.module,s.date))
}
function must(condition,err){if(!condition)throw new Error(err)}
function clean(v,max=100,min=0,label='Champ'){
 const x=String(v??'').trim()
 must(x.length>=min&&x.length<=max&&!/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(x),label+' à vérifier ('+min+' à '+max+' caractères).')
 return x
}
const uid=()=>globalThis.crypto.randomUUID()
const isDate=d=>typeof d==='string'&&/^20\d\d-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d
function place(o){
 const city=clean(o.city,90,1,'Ville'),zip=clean(o.zip,5,5,'Code postal')
 must(/^\d{5}$/.test(zip),'Code postal à cinq chiffres attendu.')
 return {city,zip}
}
function contact(o){
 const name=clean(o.name,100,2,'Nom'), email=clean(o.email,180,4,'E-mail').toLowerCase(),phone=clean(o.phone,30)
 must(/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email),'Adresse e-mail invalide.')
 must(!phone||(/^[+\d.() \-]+$/.test(phone)&&phone.replace(/\D/g,'').length>=8),'Numéro de téléphone invalide.')
 return {name,email,phone}
}
// Les listes explicites empêchent les notes et les historiques internes
// d'arriver dans les réponses des visiteurs et des formateurs.
const pick=(item,fields)=>Object.fromEntries(fields.filter(key=>Object.hasOwn(item,key)).map(key=>[key,item[key]]))
const stageFields=['id','trainerId','module','city','zip','address','date','time','price','capacity','notes','status']
const trainerFields=['id','name','city','zip','email','phone','bio','photo','visible','lat','lng','qualifications']
const contactFields=['id','name','email','phone','createdAt','status']
const withoutInvite=({inviteHash,inviteAttemptAt,...fields})=>fields

// Les sessions sont organisées par Vital Protect. Leurs inscrits proviennent
// des dossiers du réseau, indépendamment des stages ouverts au grand public.
const sessionFields=['id','type','modules','date','time','endDate','endTime','city','zip','address','capacity','prices','notes','status']
const bookingFields=['id','status','price','attendance']
const adminBookingFields=[...bookingFields,'requestId','createdAt']
const paris=new Intl.DateTimeFormat('sv-SE',{
 timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'
})
const start=s=>s.date+' '+s.time
const end=s=>s.endDate+' '+s.endTime
export const sessionStarted=s=>start(s)<=paris.format(new Date())
export const sessionEnded=s=>end(s)<=paris.format(new Date())
const confirmed=b=>b.status==='confirmed'
export function sessionRemaining(s){
 if(s.status==='cancelled')return 0
 // Après filtrage des inscrits, le navigateur ne dispose que du total calculé.
 return Math.max(0,Array.isArray(s.bookings)?s.capacity-s.bookings.filter(confirmed).length:s.remaining??s.capacity)
}
export const sessionCompatible=(s,type,modules=[])=>!!s&&s.type===type&&Array.isArray(modules)&&
 modules.every(m=>hasModule(m)&&s.modules.includes(m))
export const sessionPrice=(s,modules)=>s.prices[s.type==='renewal'?1:modules.length]

// Seul le serveur modifie le paiement. Aucun identifiant ni lien de paiement
// ne doit figurer dans les vues, même pour l'administration.
function bookingView(b,fields){
 const row=pick(b,fields)
 if(b.payment!=null){
  const {status,updatedAt}=b.payment
  row.payment={status:typeof status==='string'?status:'review'}
  if(typeof updatedAt==='string'||Number.isFinite(updatedAt))row.payment.updatedAt=updatedAt
 }
 return row
}
export const paymentAllowsCancellation=b=>b.payment==null||['expired','failed'].includes(b.payment.status)
const paymentLabels={
 creating:'Création en cours',open:'Ouvert',processing:'En traitement',paid:'Réglé',
 expired:'Expiré',failed:'Échec',review:'À contrôler'
}
export function paymentLabel(b){
 if(b.payment==null)return b.price===0?'Gratuit':'Non initié'
 const {status}=b.payment
 return Object.hasOwn(paymentLabels,status)?paymentLabels[status]:paymentLabels.review
}
export const canSyncPayment=(b,mode)=>mode==='test'&&['open','processing'].includes(b.payment?.status)

function sessionView(db,self){
 const mine=new Map()
 const preferred=new Set()
 if(self)for(const r of db.requests){
  if(r.trainerId!==self.id)continue
  if(r.type==='renewal'&&r.status==='pending'&&r.sessionId)preferred.add(r.sessionId)
  if(r.type==='renewal'||r.type==='training'&&r.accountStatus==='linked')mine.set(r.id,r)
 }
 const sessions=[]
 for(const s of db.sessions){
  if(s.status==='draft')continue
  const b=self&&s.bookings.findLast(b=>mine.has(b.requestId))
  const published=s.status==='published'&&!sessionStarted(s)&&(self||s.type==='training')
  if(!published&&!b&&!(s.type==='renewal'&&preferred.has(s.id)))continue
  const row={...pick(s,sessionFields),remaining:sessionRemaining(s)}
  if(b){
   const r=mine.get(b.requestId)
   row.myBooking={...bookingView(b,bookingFields),modules:r.modules}
   if(r.type==='renewal')row.myBooking.requestId=r.id
  }
  sessions.push(row)
 }
 return sessions
}

export function snapshot(db,actor){
 if(actor.role==='admin')return {
  trainers:db.trainers.map(withoutInvite),stages:db.stages.map(s=>({...withoutInvite(s),remaining:remaining(db,s)})),
  registrations:db.registrations.map(withoutInvite),requests:db.requests.map(withoutInvite),
  ...(db.sessions?{sessions:db.sessions.map(s=>({
   ...s,bookings:s.bookings.map(b=>bookingView(b,adminBookingFields)),remaining:sessionRemaining(s)
  }))}:{})
 }
 const self=actor.role==='trainer'&&db.trainers.find(t=>t.id===actor.trainerId&&!t.pendingActivation)
 const owns=id=>!!self&&self.id===id
 const owned=new Set(db.stages.filter(s=>owns(s.trainerId)).map(s=>s.id))
 const stages=db.stages.filter(s=>owned.has(s.id)||visibleStage(db,s)).map(s=>({
  ...pick(s,stageFields),remaining:remaining(db,s),...(owned.has(s.id)?{onHold:!!s.onHold}:{})
 }))
 const directory=t=>!t.onHold&&t.visible&&MODULES.some(m=>eligible(t,m.id))
 const trainers=db.trainers.filter(t=>!t.pendingActivation&&(owns(t.id)||directory(t)||stages.some(s=>s.trainerId===t.id))).map(t=>{
  if(owns(t.id))return {...pick(t,trainerFields),onHold:!!t.onHold}
  const qualifications=Object.fromEntries(Object.entries(t.qualifications||{}).filter(([m])=>eligible(t,m)))
  if(!directory(t))return {...pick(t,['id','name','email','phone']),visible:false,qualifications,photo:''}
  return {...pick(t,trainerFields),qualifications}
 })
 const registrations=db.registrations.filter(r=>owned.has(r.stageId)).map(r=>pick(r,[...contactFields,'stageId']))
 const requests=db.requests.filter(r=>r.type==='renewal'&&owns(r.trainerId)).map(r=>pick(r,[
  ...contactFields,'type','trainerId','city','modules','message','renewedAt','until','sessionId','requestedPrice'
 ]))
 return {trainers,stages,registrations,requests,...(db.sessions?{sessions:sessionView(db,self)}:{})}
}

function log(item,at,label){
 item.history=[...(item.history||[]).slice(-49),{at,label}]
}
function checkExpected(expected,current){
 if(expected!==undefined)must(expected===current,'Le dossier a changé. Actualisez la page avant de confirmer.')
}

function validParisTime(date,time){
 if(!isDate(date)||typeof time!=='string'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))return false
 const utc=Date.parse(date+'T'+time+'Z')
 // Refuser une heure locale supprimée ou ambiguë le jour du changement d'heure.
 return [1,2].filter(h=>paris.format(utc-h*3600000)===date+' '+time).length===1
}
const updated=(item,at)=>item?.updatedAt&&item.updatedAt>=at?new Date(Date.parse(item.updatedAt)+1).toISOString():at
const sameList=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i])
function saveSession(db,a,at){
 const input=a.session
 must(input&&typeof input==='object','Session manquante.')
 const old=input.id&&(db.sessions||[]).find(s=>s.id===input.id)
 must(!input.id||old,'Session introuvable.')
 if(old){
  checkExpected(a.expectedUpdatedAt,old.updatedAt)
  must(old.status!=='cancelled','La session a déjà été annulée.')
  must(old.status==='draft'||!sessionStarted(old),'La session a commencé. Seul l’émargement reste disponible.')
 }
 const updatedAt=updated(old,at)
 if(input.status==='cancelled'){
  must(old,'Session introuvable.')
  must(old.bookings.every(paymentAllowsCancellation),'Vérifiez les paiements des inscrits avant d’annuler cette session.')
  Object.assign(old,{status:'cancelled',updatedAt})
  for(const b of old.bookings.filter(confirmed)){
   const r=db.requests.find(q=>q.id===b.requestId)
   if(r)noteSession(r,at,old,'Session annulée')
  }
  return {id:old.id}
 }
 const s={...old,...input}
 must(['draft','published','closed'].includes(s.status)&&['training','renewal'].includes(s.type),'Type ou statut de session invalide.')
 const renewal=s.type==='renewal'
 must(validParisTime(s.date,s.time)&&validParisTime(s.endDate,s.endTime)&&start(s)<end(s),
  'Vérifiez les dates et les horaires de début et de fin, en heure de Paris.')
 must(!sessionStarted(s),'La session doit commencer à une date et une heure à venir.')
 must(!renewal||s.date===s.endDate,'Le recyclage se déroule sur une seule journée.')
 const all=MODULES.map(m=>m.id)
 if(!renewal)must(Array.isArray(s.modules)&&s.modules.length&&s.modules.every(hasModule)&&new Set(s.modules).size===s.modules.length,
  'Choisissez au moins un module valide pour cette formation.')
 const modules=renewal?all:all.filter(m=>s.modules.includes(m))
 must(Number.isInteger(s.capacity)&&s.capacity>0&&s.capacity<=1000,'Capacité de 1 à 1 000 places.')
 must(Array.isArray(s.prices)&&s.prices.length===(renewal?2:all.length+1)&&s.prices[0]===0&&
  s.prices.every(p=>Number.isFinite(p)&&p>=0&&p<=100000&&Math.abs(p*100-Math.round(p*100))<1e-6),
  'Vérifiez les tarifs en euros, avec deux décimales au maximum.')
 const item={
  id:old?.id||uid(),type:s.type,modules,date:s.date,time:s.time,endDate:s.endDate,endTime:s.endTime,
  ...place(s),address:clean(s.address,200,1,'Adresse'),capacity:s.capacity,prices:s.prices.map(p=>Math.round(p*100)/100),
  notes:clean(s.notes,1200,0,'Précisions'),status:s.status,bookings:old?.bookings||[],updatedAt
 }
 const count=item.bookings.filter(confirmed).length
 must(count<=s.capacity,'La capacité est inférieure au nombre d’inscrits.')
 if(count){
  must(s.status!=='draft'&&['type','date','time','endDate','endTime','city','zip','address'].every(k=>old[k]===item[k])&&
   sameList(old.modules,item.modules)&&sameList(old.prices,item.prices),
   'Avec des inscrits, conservez le type, les modules, les tarifs, les dates et le lieu. Vous pouvez fermer les inscriptions.')
 }
 if(old)Object.assign(old,item)
 else (db.sessions??=[]).push(item)
 return {id:item.id}
}

function sessionChoice(db,id,type,modules,expectedPrice){
 const s=(db.sessions||[]).find(item=>item.id===id)
 must(s&&s.status==='published'&&!sessionStarted(s),'Cette session n’est plus ouverte. Actualisez la page.')
 must(sessionCompatible(s,type,modules),'Cette date ne couvre pas les modules demandés.')
 must(sessionRemaining(s)>0,'La session est complète. Choisissez une autre date.')
 const price=sessionPrice(s,modules)
 must(expectedPrice===undefined||expectedPrice===price,'Le tarif a changé. Actualisez la page avant de confirmer.')
 return {s,price}
}
function noteSession(r,at,s,label){
 r.updatedAt=updated(r,at)
 log(r,r.updatedAt,label+' · '+s.city+' · '+s.date.split('-').reverse().join('/')+' à '+s.time)
}
function enrollment(db,r){
 for(const s of db.sessions||[]){
  if(s.status==='cancelled')continue
  const b=s.bookings.find(item=>item.requestId===r.id&&confirmed(item))
  if(b)return {s,b}
 }
}
function bookSession(db,a,at){
 const r=db.requests.find(q=>q.id===a.requestId)
 const owner=r&&db.trainers.find(t=>t.id===r.trainerId)
 must(owner&&(
  r.type==='training'&&r.decision==='accepted'&&['waiting','linked'].includes(r.accountStatus)||
  r.type==='renewal'&&r.status==='pending'&&!r.renewedAt&&!owner.pendingActivation
 ),'Sélectionnez une candidature retenue ou une demande de recyclage en attente.')
 must(r.modules.length&&(r.type!=='renewal'||r.modules.every(m=>owner.qualifications[m])),
  'Les habilitations ont changé. Vérifiez le dossier.')
 const {s,price}=sessionChoice(db,a.sessionId,r.type,r.modules,a.expectedPrice)
 must(!enrollment(db,r),'Ce dossier bénéficie déjà d’une inscription. Enregistrez son désistement avant de changer de date.')
 const samePerson=new Set(db.requests.filter(q=>q.trainerId===r.trainerId||q.email?.toLowerCase()===r.email.toLowerCase()).map(q=>q.id))
 must(!db.sessions.some(other=>other.status!=='cancelled'&&start(other)<end(s)&&start(s)<end(other)&&
  other.bookings.some(b=>confirmed(b)&&samePerson.has(b.requestId))),
  'Cette personne est déjà inscrite sur ce créneau.')
 const id=uid()
 s.bookings.push({id,requestId:r.id,status:'confirmed',price,createdAt:at,attendance:''})
 s.updatedAt=updated(s,at)
 noteSession(r,at,s,'Inscription confirmée')
 return {id}
}
function changeBooking(db,a,at,admin,t){
 const s=(db.sessions||[]).find(q=>q.id===a.sessionId)
 const b=s?.bookings.find(q=>q.id===a.bookingId)
 const r=b&&db.requests.find(q=>q.id===b.requestId)
 must(r&&(admin||t&&a.type==='cancelBooking'&&r.trainerId===t.id),'Inscription non accessible.')
 must(s.status!=='cancelled'&&confirmed(b),'Cette inscription est annulée.')
 if(a.type==='cancelBooking'){
  must(!sessionStarted(s)||admin&&sessionEnded(s)&&b.attendance==='absent','La session a déjà commencé.')
  must(paymentAllowsCancellation(b),admin?'Vérifiez le paiement avant de retirer cette inscription.':
   'Désistement impossible en ligne. Contactez Vital Protect pour vérifier le paiement.')
  b.status='cancelled'
  if(r.type==='renewal'){
   delete r.sessionId
   delete r.requestedPrice
  }
  noteSession(r,at,s,admin?'Inscription retirée par l’administration':'Désistement du formateur')
 }else{
  must(sessionStarted(s),'L’émargement sera disponible au début de la session.')
  must(!r.renewedAt,'Le recyclage est déjà validé.')
  must(['','present','absent'].includes(a.attendance),'Émargement invalide.')
  checkExpected(a.expected,b.attendance)
  b.attendance=a.attendance
  noteSession(r,at,s,b.attendance==='present'?'Présence confirmée':b.attendance==='absent'?'Absence constatée':'Émargement effacé')
 }
 s.updatedAt=updated(s,at)
 return {id:b.id}
}
const decisions={
 pending:'Demande en attente',reviewing:'Examen en cours',accepted:'Candidature retenue',
 declined:'Demande refusée',processed:'Demande traitée'
}
// Le rattachement Auth est distinct. Ne jamais identifier un compte à partir
// de l'adresse publique du profil, librement modifiable par le formateur.
function pendingProfile(r,id){
 return {
  id,name:r.name,city:(r.city??'').slice(0,90),zip:'',lat:null,lng:null,email:'',phone:'',
  bio:'',photo:'',visible:false,qualifications:{},pendingActivation:true
 }
}
function updateApplication(db,r,decision){
 if(r.accountStatus==='linked'){
  must(decision==='accepted','Ce compte est déjà rattaché. Gérez la publication depuis sa fiche.')
  return
 }
 if(r.accountStatus==='waiting'){
  const index=db.trainers.findIndex(t=>t.id===r.trainerId)
  const trainer=db.trainers[index]
  must(trainer?.pendingActivation===true,'Ce compte a changé. Vérifiez le rattachement avant de continuer.')
  if(decision==='accepted')return
  // Seul le brouillon vierge créé par cette candidature peut être retiré.
  const initial=pendingProfile(r,r.trainerId)
  const unchanged=Object.keys(trainer).length===Object.keys(initial).length&&
   Object.keys(initial).every(key=>key==='qualifications'
    ?trainer.qualifications&&Object.keys(trainer.qualifications).length===0
    :trainer[key]===initial[key])
  must(unchanged&&!db.stages.some(s=>s.trainerId===r.trainerId)&&
   !db.requests.some(q=>q.id!==r.id&&q.trainerId===r.trainerId),
   'Cette fiche contient déjà des données. Vérifiez le dossier avant de modifier la décision.')
  db.trainers.splice(index,1)
  delete r.trainerId
  delete r.accountStatus
  delete r.inviteHash
  delete r.inviteAttemptAt
  delete r.inviteExpiresAt
  return
 }
 must(!r.trainerId&&!r.accountStatus,'Rattachement non reconnu. Vérifiez le dossier avant de continuer.')
 if(decision!=='accepted')return
 const email=r.email.trim().toLowerCase()
 must(!db.requests.some(q=>q.id!==r.id&&q.type==='training'&&q.accountStatus==='waiting'&&
  q.email.trim().toLowerCase()===email),'Une autre candidature attend déjà son activation pour cette adresse.')
 const trainer=pendingProfile(r,uid())
 db.trainers.push(trainer)
 Object.assign(r,{trainerId:trainer.id,accountStatus:'waiting'})
}
function review(db,r,a,at){
 const current=r.decision??r.status
 checkExpected(a.expected,current)
 checkExpected(a.expectedUpdatedAt,r.updatedAt??'')
 const decision=a.type==='process'?'processed':a.decision
 must(typeof decision==='string'&&Object.hasOwn(decisions,decision),'Décision non valide.')
 must(decision!=='accepted'||r.type==='training','Seule une candidature peut être retenue.')
 must(!r.renewedAt||decision==='processed','Un recyclage validé ne peut pas être rouvert.')
 const pending=decision==='pending'||decision==='reviewing'
 if(!r.renewedAt&&((r.type==='training'&&decision!=='accepted')||(r.type==='renewal'&&!pending))){
  must(!enrollment(db,r),'Retirez l’inscription à la session avant de modifier cette décision.')
 }
 if(pending&&r.type==='renewal'){
  must(!db.requests.some(q=>q.id!==r.id&&q.type==='renewal'&&q.trainerId===r.trainerId&&q.status==='pending'),
   'Une demande de recyclage est déjà ouverte pour ce formateur.')
 }
 must(a.note===undefined||typeof a.note==='string','Note interne non valide.')
 const note=a.note===undefined?(r.adminNote??''):clean(a.note,1500,0,'Note interne')
 const changed=note!==(r.adminNote??'')
 const action=decision==='pending'&&r.status==='processed'?'Demande rouverte':decisions[decision]
 // Une deuxième modification du même dossier peut tomber dans la même milliseconde.
 if(r.updatedAt&&at<=r.updatedAt)at=new Date(Date.parse(r.updatedAt)+1).toISOString()
 if(r.type==='training')updateApplication(db,r,decision)
 Object.assign(r,{status:pending?'pending':'processed',decision,adminNote:note,updatedAt:at})
 log(r,at,changed?(current===decision?'Note interne modifiée':action+' · Note interne modifiée'):action)
 return {id:r.id}
}
export function act(db,a,actor){
 must(a&&typeof a==='object','Action manquante.')
 const admin=actor.role==='admin'
 const t=actor.role==='trainer'&&db.trainers.find(t=>t.id===actor.trainerId&&!t.pendingActivation)
 const createdAt=new Date().toISOString()
 switch(a.type){
 case 'session':
  must(admin,'Accès administrateur requis.')
  return saveSession(db,a,createdAt)
 case 'bookSession':
  must(admin,'Accès administrateur requis.')
  return bookSession(db,a,createdAt)
 case 'cancelBooking':
 case 'attendance':
  return changeBooking(db,a,createdAt,admin,t)
 case 'editTrainer':{
  const target=db.trainers.find(q=>q.id===a.trainerId)
  must(admin&&target&&!target.pendingActivation&&a.profile,'Profil non modifiable.')
  const details={...contact(a.profile),...place(a.profile)}
  // Les coordonnées de la commune précédente ne doivent pas rester sur la carte.
  if(details.city!==target.city||details.zip!==target.zip)Object.assign(details,{lat:null,lng:null})
  Object.assign(target,details)
  log(target,createdAt,'Coordonnées professionnelles mises à jour')
  return {id:target.id}
 }
 case 'holdTrainer':
 case 'holdStage':{
  const trainer=a.type==='holdTrainer'
  const target=trainer?db.trainers.find(q=>q.id===a.trainerId):db.stages.find(q=>q.id===a.id)
  must(admin&&target&&!target.pendingActivation&&typeof a.hold==='boolean','Publication non modifiable.')
  checkExpected(a.expected,!!target.onHold)
  must(a.hold!==!!target.onHold,'Cette décision est déjà appliquée.')
  must(!a.hold||typeof a.reason==='string','Précisez le motif de suspension.')
  const reason=a.hold?clean(a.reason,500,1,'Motif de suspension'):''
  const scope=trainer?'Publications du formateur':'Publication du stage'
  const status=a.hold?(trainer?'suspendues':'suspendue'):(trainer?'rétablies':'rétablie')
  Object.assign(target,{onHold:a.hold,holdReason:reason})
  log(target,createdAt,scope+' '+status+(reason?' · '+reason:''))
  return {id:target.id}
 }
 case 'profile':{
  must(t&&a.profile,'Accès formateur requis.')
  const p=a.profile,photo=clean(p.photo,128000)
  must(!photo||/^\/images\/[a-zA-Z0-9._-]+\.(?:webp|jpg|png)$/.test(photo)||/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/=]+$/.test(photo),'Photo JPEG trop lourde ou invalide.')
  const lat=p.lat??null,lng=p.lng??null
  must((lat===null&&lng===null)||([lat,lng].every(Number.isFinite)&&Math.abs(lat)<=90&&Math.abs(lng)<=180),'Coordonnées à vérifier.')
  Object.assign(t,{...contact(p),...place(p),photo,lat,lng,bio:clean(p.bio,1200),visible:p.visible===true})
  return {id:t.id}
 }
 case 'stage':{
  must(t&&a.stage,'Accès formateur requis.')
  const s=a.stage,old=s.id&&db.stages.find(q=>q.id===s.id&&q.trainerId===t.id)
  must(!s.id||old,'Stage introuvable.')
  if(old&&s.status==='cancelled'){
   must(old.status!=='draft','Ce brouillon n’a pas été publié.')
   old.status='cancelled';return {id:old.id}
  }
  must(!old||old.status!=='cancelled','Ce stage est annulé.')
  must(hasModule(s.module)&&['draft','full','published'].includes(s.status),'Module ou statut invalide.')
  must(isDate(s.date)&&/^([01]\d|2[0-3]):[0-5]\d$/.test(s.time),'Vérifiez la date et l’heure.')
  if(s.status!=='draft'){
   must(!t.onHold&&!old?.onHold,'Publication suspendue par Vital Protect.')
   contact(t);place(t)
   must(upcoming(s),'La date doit être à venir.')
   must(eligible(t,s.module,s.date),'Habilitation à renouveler avant cette date. Enregistrez un brouillon.')
  }
  must(Number.isInteger(s.capacity)&&s.capacity>0&&s.capacity<=1000,'Capacité de 1 à 1 000 places.')
  must(Number.isFinite(s.price)&&s.price>=0&&s.price<=100000&&Math.abs(s.price*100-Math.round(s.price*100))<1e-6,'Tarif non valide.')
  const count=old?db.registrations.filter(r=>r.stageId===s.id&&r.status==='confirmed').length:0
  must(count<=s.capacity,'La capacité est inférieure au nombre d’inscrits.')
  if(count)must(s.status!=='draft'&&old.module===s.module&&old.price===s.price&&old.date===s.date&&old.time===s.time&&old.city===s.city.trim()&&old.address===s.address.trim()&&old.zip===s.zip.trim(),'Avec des inscrits, conservez le module, le tarif, la date et le lieu. Prévenez les participants avant toute annulation.')
  const item={id:old?.id||uid(),trainerId:t.id,module:s.module,...place(s),address:clean(s.address,200,1,'Adresse'),date:s.date,time:s.time,price:s.price,capacity:s.capacity,notes:clean(s.notes,1200),status:s.status}
  if(old)Object.assign(old,item);else db.stages.push(item)
  return {id:item.id}
 }
 case 'register':{
  const s=db.stages.find(q=>q.id===a.stageId)
  must(s&&s.status==='published'&&upcoming(s)&&visibleStage(db,s),'Ce stage n’est plus ouvert aux inscriptions.')
  must(remaining(db,s)>0,'La dernière place vient d’être réservée.')
  const person=contact(a)
  must(!db.registrations.some(r=>r.stageId===s.id&&r.email.toLowerCase()===person.email&&r.status==='confirmed'),'Cette adresse e-mail a déjà une place sur ce stage.')
  const id=uid()
  db.registrations.push({id,stageId:s.id,...person,status:'confirmed',createdAt})
  return {id}
 }
 case 'cancelRegistration':{
  const r=db.registrations.find(r=>r.id===a.id)
  must(r&&(admin||t&&db.stages.some(s=>s.id===r.stageId&&s.trainerId===t.id)),'Accès refusé.')
  must(r.status==='confirmed','Cette inscription est déjà annulée.')
  r.status='cancelled'
  if(admin)log(r,createdAt,'Désistement enregistré par l’administration')
  return {id:r.id}
 }
 case 'request':{
  const q=a.request, type=q?.type
  must(['training','renewal','enterprise','contact','local'].includes(type),'Demande invalide.')
  const modules=type==='renewal'&&t?Object.keys(t.qualifications).filter(m=>t.qualifications[m]&&hasModule(m)):[...new Set(q.modules||[])]
  must(modules.every(hasModule)&&(!['training','renewal'].includes(type)||modules.length>0),'Choisissez au moins un module.')
  if(type==='renewal'){
   must(t,'Accès formateur requis.')
   must(!db.requests.some(r=>r.type==='renewal'&&r.trainerId===t.id&&r.status==='pending'),'Votre demande est déjà enregistrée.')
  }
  if(type==='local'){
   clean(q.city,90,1,'Ville ou code postal')
   must(modules.length<=1,'Choisissez un seul module.')
  }
  const who=type==='renewal'?t:q,id=uid()
  const choice={}
  if(q.sessionId!==undefined&&q.sessionId!==''){
   const {s,price}=sessionChoice(db,q.sessionId,type,modules,q.expectedPrice)
   Object.assign(choice,{sessionId:s.id,requestedPrice:price})
  }
  db.requests.push({id,type,...contact(who),city:clean(who.city,100),message:clean(q.message,1500),modules,...choice,...(type==='renewal'?{trainerId:t.id}:{}),createdAt,status:'pending',decision:'pending'})
  return {id}
 }
 case 'review':
 case 'process':{
  const r=db.requests.find(q=>q.id===a.id)
  must(admin&&r,'Demande non accessible.')
  return review(db,r,a,createdAt)
 }
 case 'renew':{
  const r=db.requests.find(q=>q.id===a.id&&q.type==='renewal'&&q.status==='pending')
  const target=r&&db.trainers.find(t=>t.id===r.trainerId)
  must(admin&&target&&!target.pendingActivation,'Demande non accessible ou déjà traitée.')
  checkExpected(a.expected,r.decision??r.status)
  checkExpected(a.expectedUpdatedAt,r.updatedAt??'')
  if(r.sessionId||(db.sessions||[]).some(s=>s.bookings.some(b=>b.requestId===r.id))){
   const record=enrollment(db,r)
   must(record&&sessionEnded(record.s)&&record.b.attendance==='present',
    'Validez le recyclage après la fin de la session et la confirmation de la présence du formateur.')
  }
  must(r.modules.length&&r.modules.every(m=>hasModule(m)&&target.qualifications[m]),'Les habilitations ont changé. Vérifiez le dossier.')
  const until=addYears(today(),PRICES.years)
  for(const m of r.modules)target.qualifications[m]=until
  Object.assign(r,{status:'processed',decision:'processed',renewedAt:createdAt,updatedAt:createdAt,until})
  const names=r.modules.map(id=>MODULES.find(m=>m.id===id).short).join(', ')
  const summary='Recyclage validé jusqu’au '+until.split('-').reverse().join('/')+' · '+names
  log(r,createdAt,summary)
  log(target,createdAt,summary)
  return {id:r.id}
 }
 case 'qualify':{
  const target=db.trainers.find(q=>q.id===a.trainerId)
  must(admin&&target&&!target.pendingActivation&&hasModule(a.module)&&(a.until===''||a.until===addYears(today(),PRICES.years)),'Habilitation non modifiable.')
  checkExpected(a.expected,target.qualifications[a.module]??'')
  if(a.until)target.qualifications[a.module]=a.until;else delete target.qualifications[a.module]
  const name=MODULES.find(m=>m.id===a.module).short
  log(target,createdAt,name+' · '+(a.until?'Habilitation validée jusqu’au '+a.until.split('-').reverse().join('/'):'Habilitation retirée'))
  return {id:target.id}
 }
 default: throw new Error('Action inconnue.')
 }
}
