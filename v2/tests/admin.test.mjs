import test from 'node:test'
import assert from 'node:assert/strict'
import {seed} from '../public/seed.mjs'
import {act,snapshot,visibleStage,today,addYears,PRICES} from '../public/model.mjs'

const guest={role:'guest'},admin={role:'admin'}
const trainer={role:'trainer',trainerId:'vp0'},other={role:'trainer',trainerId:'vp1'}
const person={name:'Profil essai',email:'essai@example.invalid',city:'Viviers'}
const holdTrainer={type:'holdTrainer',trainerId:'vp0',hold:true,reason:'Contrôle du dossier'}
const holdStage={type:'holdStage',id:'date0',hold:true,reason:'Vérification en cours'}
const editTrainer={type:'editTrainer',trainerId:'vp0',profile:{...person,zip:'07220',phone:'06 00 00 00 00'}}
const suspend=(action,hold)=>({...action,hold,expected:!hold,reason:hold?action.reason:''})
const until=()=>addYears(today(),PRICES.years)
function request(db,type='training'){
 const {id}=act(db,{type:'request',request:{...person,type,modules:['m1']}},type==='renewal'?trainer:guest)
 return db.requests.find(r=>r.id===id)
}
function denied(db,action,actor=admin){
 const before=structuredClone(db)
 assert.throws(()=>act(db,action,actor))
 assert.deepEqual(db,before)
}
function checkPrivate(db){
 for(const actor of [guest,trainer,other]){
  const view=snapshot(db,actor)
  for(const item of Object.values(view).flat()){
   for(const prop of ['adminNote','decision','updatedAt','history','holdReason']){
    assert.ok(!(prop in item),prop+' ne doit jamais sortir de l’administration.')
   }
   if('onHold' in item){
    assert.equal(actor.role,'trainer')
    assert.ok(item.id===actor.trainerId||item.trainerId===actor.trainerId)
   }
  }
 }
}

test('actions de modération réservées à l’administration',()=>{
 const db=seed(),r=request(db),renewal=request(db,'renewal')
 for(const action of [
  holdTrainer,holdStage,editTrainer,{type:'process',id:r.id},
  {type:'review',id:r.id,decision:'accepted'},{type:'renew',id:renewal.id},
  {type:'qualify',trainerId:'vp0',module:'m1',until:''}
 ]){
  for(const role of [trainer,other,guest])denied(db,action,role)
 }
})
test('suivi de candidature, note privée et fiche en attente sans habilitation automatique',()=>{
 const db=seed(),r=request(db),id=r.id,before=structuredClone(db.trainers)
 const review=(decision,options={})=>act(db,{type:'review',id,decision,...options},admin)
 review('reviewing',{expected:'pending',note:'  Documents à examiner  '})
 assert.equal(r.status,'pending')
 assert.equal(r.decision,'reviewing')
 assert.equal(r.adminNote,'Documents à examiner')
 const version=r.updatedAt
 review('reviewing',{expectedUpdatedAt:version,note:'Dossier complet'})
 denied(db,{type:'review',id,decision:'declined',expectedUpdatedAt:version})
 denied(db,{type:'review',id,decision:'declined',expected:'pending'})
 review('accepted',{expected:'reviewing'})
 assert.equal(r.status,'processed')
 assert.equal(r.decision,'accepted')
 assert.equal(r.adminNote,'Dossier complet')
 assert.equal(r.accountStatus,'waiting')
 assert.equal(r.trainerId,db.trainers.at(-1).id)
 assert.deepEqual(db.trainers.at(-1).qualifications,{})
 assert.deepEqual(db.trainers.slice(0,-1),before)
 review('pending',{note:''})
 assert.deepEqual(db.trainers,before)
 assert.equal(r.status,'pending')
 assert.equal(r.adminNote,'')
 act(db,{type:'process',id},admin)
 assert.equal(r.decision,'processed')
 assert.equal(r.history.length,5)
 assert.match(r.history.at(-1).label,/traitée/)
 checkPrivate(db)
})
test('contrôles des motifs, des décisions, des notes et compatibilité des anciens dossiers',()=>{
 const db=seed(),r=request(db,'contact'),id=r.id
 delete r.decision
 for(const values of [{decision:'accepted'},{decision:'autre'},{decision:'constructor'},
  {decision:'reviewing',note:false},{decision:'reviewing',note:'x'.repeat(1501)}]){
  denied(db,{type:'review',id,...values})
 }
 for(const values of [{reason:'   '},{reason:'x'.repeat(501)},{reason:true},{hold:'false'},{expected:true}]){
  denied(db,{...holdStage,...values})
 }
 act(db,{type:'review',id,expected:'pending',decision:'reviewing'},admin)
 assert.equal(r.decision,'reviewing')
})
test('recyclage refusé, nouvelle demande unique et impossibilité de rouvrir après validation',()=>{
 const db=seed(),t=db.trainers[0],r=request(db,'renewal'),before=structuredClone(t.qualifications)
 act(db,{type:'review',id:r.id,decision:'declined',note:'Justificatifs à contrôler'},admin)
 assert.deepEqual(t.qualifications,before)
 const next=request(db,'renewal')
 for(const decision of ['pending','reviewing'])denied(db,{type:'review',id:r.id,decision})
 act(db,{type:'review',id:next.id,decision:'reviewing'},admin)
 denied(db,{type:'renew',id:next.id,expected:'pending'})
 act(db,{type:'renew',id:next.id,expected:'reviewing'},admin)
 assert.equal(next.decision,'processed')
 assert.equal(next.until,until())
 assert.deepEqual(t.history.at(-1),next.history.at(-1))
 assert.match(t.history.at(-1).label,/Recyclage validé/)
 for(const decision of ['pending','reviewing','declined'])denied(db,{type:'review',id:next.id,decision})
 assert.equal(snapshot(db,trainer).requests.length,2)
 checkPrivate(db)
})
test('suspension du formateur sans perte des inscriptions, des brouillons ou des habilitations',()=>{
 const db=seed(),t=db.trainers[0],stage=db.stages[0],before=structuredClone(t.qualifications)
 const reg={...person,type:'register',stageId:stage.id}
 act(db,suspend(holdTrainer,true),admin)
 for(const actor of [guest,other]){
  const view=snapshot(db,actor)
  assert(!view.trainers.some(q=>q.id===t.id))
  assert(!view.stages.some(q=>q.trainerId===t.id))
 }
 const mine=snapshot(db,trainer)
 assert.equal(mine.trainers.find(q=>q.id===t.id).onHold,true)
 assert.equal(mine.registrations.length,3)
 assert(!visibleStage(db,stage))
 denied(db,reg,guest)
 denied(db,{type:'stage',stage:{...stage,id:undefined}},trainer)
 act(db,{type:'profile',profile:{...t,onHold:false,history:[],holdReason:''}},trainer)
 const draft=act(db,{type:'stage',stage:{...stage,id:undefined,status:'draft'}},trainer)
 assert.ok(snapshot(db,trainer).stages.find(q=>q.id===draft.id))
 assert.equal(t.onHold,true)
 assert.equal(t.holdReason,holdTrainer.reason)
 assert.deepEqual(t.qualifications,before)
 checkPrivate(db)
 act(db,suspend(holdTrainer,false),admin)
 assert.equal(t.history.length,2)
 assert.equal(t.holdReason,'')
 assert.ok(visibleStage(db,stage))
 act(db,reg,guest)
 assert.equal(snapshot(db,trainer).registrations.length,4)
 checkPrivate(db)
})
test('suspensions imbriquées et contrôle de la reprise à la date du stage',()=>{
 const db=seed(),stage=db.stages[0],t=db.trainers[0]
 act(db,suspend(holdStage,true),admin)
 assert.equal(snapshot(db,trainer).stages.find(s=>s.id===stage.id).onHold,true)
 assert(snapshot(db,guest).trainers.find(q=>q.id===t.id))
 assert(!snapshot(db,guest).stages.find(s=>s.id===stage.id))
 denied(db,{type:'stage',stage:{...stage,onHold:false}},trainer)
 denied(db,{type:'register',stageId:stage.id,...person},guest)
 act(db,suspend(holdTrainer,true),admin)
 act(db,suspend(holdTrainer,false),admin)
 assert(!visibleStage(db,stage))
 const revoke={type:'qualify',trainerId:t.id,module:stage.module,until:''}
 denied(db,{...revoke,expected:'2000-01-01'})
 act(db,{...revoke,expected:t.qualifications[stage.module]},admin)
 act(db,suspend(holdStage,false),admin)
 assert(!visibleStage(db,stage))
 act(db,{...revoke,until:until(),expected:''},admin)
 assert(visibleStage(db,stage))
 assert.equal(stage.history.length,2)
 assert.equal(t.history.length,4)
 checkPrivate(db)
})
test('correction des coordonnées sans écrasement du profil ou de sa suspension',()=>{
 const db=seed(),t=db.trainers[0]
 act(db,holdTrainer,admin)
 const before=structuredClone(t)
 denied(db,{...editTrainer,profile:{...editTrainer.profile,email:'invalide'}})
 act(db,{...editTrainer,profile:{...editTrainer.profile,id:'faux',onHold:false,qualifications:{},visible:false,bio:''}},admin)
 for(const key of ['id','onHold','qualifications','visible','bio','holdReason'])assert.deepEqual(t[key],before[key])
 assert.equal(t.name,person.name)
 assert.equal(t.city,'Viviers')
 assert.equal(t.lat,null)
 assert.equal(t.lng,null)
 assert.equal(t.history.length,2)
})
test('les décisions sont tracées sur les objets concernés sans fuite et limitées à 50 entrées',()=>{
 const db=seed(),id=db.registrations[0].id
 const action={type:'cancelRegistration',id}
 act(db,action,admin)
 denied(db,action)
 assert.equal(db.registrations[0].history.length,1)
 const r=request(db)
 for(let i=0;i<55;i++){
  act(db,{type:'review',id:r.id,decision:i%2?'pending':'reviewing'},admin)
 }
 assert.equal(r.history.length,50)
 assert.ok(r.history.every(({at,label})=>Number.isFinite(Date.parse(at))&&label.length>0))
 assert.equal(snapshot(db,admin).requests.find(q=>q.id===r.id).history.length,50)
 checkPrivate(db)
})

test('une seule fiche privée par acceptation, y compris si l’adresse est déjà publique ailleurs',()=>{
 const db=seed(),initial=structuredClone(db.trainers),r=request(db)
 r.email=db.trainers[0].email
 r.city='A'.repeat(100)
 const action={type:'review',id:r.id,decision:'accepted'}
 const {id}=act(db,action,admin)
 assert.equal(id,r.id)
 assert.match(r.trainerId,/^[a-f0-9-]{36}$/)
 assert.deepEqual(db.trainers.at(-1),{
  id:r.trainerId,name:r.name,city:r.city.slice(0,90),zip:'',lat:null,lng:null,
  email:'',phone:'',photo:'',bio:'',visible:false,qualifications:{},pendingActivation:true
 })
 const snapshotBefore=structuredClone(db.trainers)
 r.inviteHash='valeur-interne-de-test'
 r.inviteAttemptAt='2027-01-03T17:00:00Z'
 r.inviteExpiresAt='2027-01-03T18:00:00Z'
 act(db,{...action,note:'Note confidentielle'},admin)
 act(db,action,admin)
 assert.deepEqual(db.trainers,snapshotBefore)
 assert.equal(r.trainerId,snapshotBefore.at(-1).id)
 assert.deepEqual(db.trainers.slice(0,-1),initial)
 assert.equal(r.accountStatus,'waiting')
 for(const role of [admin,guest,trainer,other,{role:'trainer',trainerId:r.trainerId}]){
  const view=snapshot(db,role)
  assert(!JSON.stringify(view).includes('valeur-interne-de-test'))
  assert(!JSON.stringify(view).includes('inviteAttemptAt'))
  if(role===admin)assert.equal(view.requests.at(-1).inviteExpiresAt,r.inviteExpiresAt)
  else{
   assert(!view.requests.some(q=>q.id===r.id))
   assert(!view.trainers.some(t=>t.id===r.trainerId))
  }
 }
 assert.equal(r.inviteHash,'valeur-interne-de-test')
 const second=request(db)
 second.email=' '+r.email.toUpperCase()+' '
 denied(db,{...action,id:second.id})
})
test('un retrait annule l’invitation et préserve le dossier et les autres formateurs',()=>{
 const db=seed(),r=request(db),initial=structuredClone(db.trainers)
 act(db,{type:'review',id:r.id,decision:'accepted'},admin)
 const first=r.trainerId
 Object.assign(r,{inviteHash:'valeur-interne-de-test',inviteAttemptAt:'2027-01-03T17:00:00Z',inviteExpiresAt:'2027-01-03T18:00:00Z'})
 act(db,{type:'review',id:r.id,decision:'declined',note:'Décision revue'},admin)
 assert.deepEqual(db.trainers,initial)
 for(const key of ['accountStatus','trainerId','inviteHash','inviteAttemptAt','inviteExpiresAt'])assert(!(key in r))
 assert.equal(r.history.length,2)
 assert.equal(r.adminNote,'Décision revue')
 assert.equal(r.decision,'declined')
 act(db,{type:'review',id:r.id,decision:'accepted'},admin)
 assert.notEqual(r.trainerId,first)
 const saved=db.trainers.at(-1)
 for(const patch of [{bio:'Profil renseigné'},{pendingActivation:false},{qualifications:{pro:until()}},{history:[{at:'test',label:'test'}]}]){
  db.trainers[db.trainers.length-1]={...saved,...patch}
  denied(db,{type:'process',id:r.id})
 }
 db.trainers[db.trainers.length-1]=saved
 db.stages.push({...db.stages[0],trainerId:r.trainerId,id:'stage-inattendu'})
 denied(db,{type:'review',id:r.id,decision:'reviewing'})
})
test('un profil en attente ne peut ni être modifié, ni publier, ni être habilité',()=>{
 const db=seed(),r=request(db)
 act(db,{type:'review',id:r.id,decision:'accepted'},admin)
 const trainerId=r.trainerId,pending={role:'trainer',trainerId}
 denied(db,{...editTrainer,trainerId})
 denied(db,{...holdTrainer,trainerId})
 denied(db,{type:'qualify',trainerId,module:'pro',until:until()})
 denied(db,{type:'profile',profile:{...editTrainer.profile,pendingActivation:false}},pending)
 denied(db,{type:'stage',stage:{...db.stages[0],id:undefined,status:'draft'}},pending)
 const t=db.trainers.at(-1)
 Object.assign(t,{...editTrainer.profile,visible:true,qualifications:{m1:until()}})
 const s={...db.stages[0],trainerId,id:'stage-inattendu'}
 db.stages.push(s)
 assert.equal(visibleStage(db,s),false)
 assert.equal(visibleStage(db,{...s,status:'cancelled'}),false)
 denied(db,{...person,type:'register',stageId:s.id},guest)
 for(const actor of [pending,guest,other]){
  const view=snapshot(db,actor)
  assert(!view.stages.some(q=>q.id===s.id))
  assert(!view.trainers.some(q=>q.id===t.id))
 }
})
test('une activation définitive conserve la fiche et ne révèle jamais la candidature à son titulaire',()=>{
 const db=seed(),r=request(db)
 act(db,{type:'review',id:r.id,decision:'accepted'},admin)
 const t=db.trainers.at(-1),owner={role:'trainer',trainerId:t.id}
 Object.assign(r,{accountStatus:'linked'})
 delete t.pendingActivation
 for(const decision of ['reviewing','processed','declined','pending']){
  denied(db,{type:'review',id:r.id,decision})
 }
 denied(db,{type:'process',id:r.id})
 act(db,{type:'review',id:r.id,decision:'accepted',note:'Rattachement vérifié'},admin)
 assert.equal(r.accountStatus,'linked')
 assert.equal(r.trainerId,t.id)
 assert.equal(db.trainers.at(-1),t)
 act(db,{type:'profile',profile:editTrainer.profile},owner)
 act(db,{type:'qualify',trainerId:t.id,module:'m1',until:until()},admin)
 const renewal=act(db,{type:'request',request:{type:'renewal'}},owner)
 const mine=snapshot(db,owner)
 assert.deepEqual(mine.requests.map(q=>q.id),[renewal.id])
 assert.ok(!JSON.stringify(mine).includes('Rattachement vérifié'))
})
