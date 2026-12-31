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
export const eligible=(t,m,date=today())=>!!t&&hasModule(m)&&!!t.qualifications?.[m]&&t.qualifications[m]>=date
export const upcoming=s=>s.date>today()||(s.date===today()&&s.time>clock())
export const remaining=(db,s)=>s.status==='full'||s.status==='cancelled'?0:Math.max(0,s.remaining??s.capacity-db.registrations.filter(r=>r.stageId===s.id&&r.status==='confirmed').length)
export function visibleStage(db,s){
 return s.status!=='draft'&&(s.status==='cancelled'||eligible(db.trainers.find(t=>t.id===s.trainerId),s.module,s.date))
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
export function snapshot(db,actor){
 const admin=actor.role==='admin',mine=t=>actor.role==='trainer'&&actor.trainerId===t.trainerId
 const stages=db.stages.filter(s=>admin||mine(s)||visibleStage(db,s)).map(s=>({...s,remaining:remaining(db,s)}))
 const directory=t=>t.visible&&MODULES.some(m=>eligible(t,m.id))
 const trainers=db.trainers.filter(t=>admin||t.id===actor.trainerId||directory(t)||stages.some(s=>s.trainerId===t.id)).map(t=>{
  const {id,name,city,zip,email,phone,bio,photo,visible,lat,lng,qualifications}=t
  if(!admin&&t.id!==actor.trainerId){
   const current=Object.fromEntries(Object.entries(qualifications).filter(([m])=>eligible(t,m)))
   if(!directory(t))return {id,name,visible:false,qualifications:current,email,phone,photo:''}
   return {id,name,city,zip,email,phone,bio,photo,visible,lat,lng,qualifications:current}
  }
  return {id,name,city,zip,email,phone,bio,photo,visible,lat,lng,qualifications}
 })
 return {trainers,stages,registrations:db.registrations.filter(r=>admin||stages.some(s=>s.id===r.stageId&&mine(s))),requests:db.requests.filter(r=>admin||mine(r))}
}
export function act(db,a,actor){
 must(a&&typeof a==='object','Action manquante.')
 const admin=actor.role==='admin'
 const t=actor.role==='trainer'&&db.trainers.find(t=>t.id===actor.trainerId)
 const createdAt=new Date().toISOString()
 switch(a.type){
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
  r.status='cancelled';return {id:r.id}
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
  db.requests.push({id,type,...contact(who),city:clean(who.city,100),message:clean(q.message,1500),modules,...(type==='renewal'?{trainerId:t.id}:{}),createdAt,status:'pending'})
  return {id}
 }
 case 'process':{
  const r=db.requests.find(q=>q.id===a.id)
  must(admin&&r,'Demande non accessible.')
  r.status='processed';return {id:r.id}
 }
 case 'renew':{
  const r=db.requests.find(q=>q.id===a.id&&q.type==='renewal'&&q.status==='pending')
  const target=r&&db.trainers.find(t=>t.id===r.trainerId)
  must(admin&&target,'Demande non accessible ou déjà traitée.')
  must(r.modules.length&&r.modules.every(m=>hasModule(m)&&target.qualifications[m]),'Les habilitations ont changé. Vérifiez le dossier.')
  const until=addYears(today(),PRICES.years)
  for(const m of r.modules)target.qualifications[m]=until
  Object.assign(r,{status:'processed',renewedAt:createdAt,until})
  return {id:r.id}
 }
 case 'qualify':{
  const target=db.trainers.find(q=>q.id===a.trainerId)
  must(admin&&target&&hasModule(a.module)&&(a.until===''||a.until===addYears(today(),PRICES.years)),'Habilitation non modifiable.')
  if(a.until)target.qualifications[a.module]=a.until;else delete target.qualifications[a.module]
  return {id:target.id}
 }
 default: throw new Error('Action inconnue.')
 }
}
