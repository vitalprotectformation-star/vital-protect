import test from 'node:test'
import assert from 'node:assert/strict'
import {seed} from '../public/seed.mjs'
import {act,snapshot,remaining,today,addYears,PRICES} from '../public/model.mjs'
const actor={role:'trainer',trainerId:'vp0'},admin={role:'admin'},guest={role:'guest'}
const create=(db,values={})=>act(db,{type:'stage',stage:{...db.stages[0],id:undefined,...values}},actor)
const client={name:'Profil de test',email:'profil@example.invalid',phone:'',type:'register'}
test('publication à tarif libre avec programme fixe et sans reversement',()=>{
 const db=seed(),{id}=create(db,{price:37.5,duration:1,commission:50,trainerId:'other'})
 const stage=db.stages.find(s=>s.id===id)
 assert.equal(stage.price,37.5)
 assert.equal(stage.trainerId,actor.trainerId)
 assert(!('commission' in stage || 'duration' in stage))
 assert.throws(()=>act(db,{type:'stage',stage},guest))
})
test('date de validité incluse et recyclage requis après échéance',()=>{
 const db=seed(),date=db.trainers[0].qualifications.pro
 assert.ok(create(db,{date,module:'pro'}))
 const future=addYears(date,1)
 assert.throws(()=>create(db,{date:future,module:'pro'}))
 const {id}=create(db,{date:future,module:'pro',status:'draft'})
 assert(!snapshot(db,guest).stages.find(s=>s.id===id))
 act(db,{type:'request',request:{type:'renewal'}},actor)
 assert.equal(db.trainers[0].qualifications.pro,date)
 const action={type:'qualify',trainerId:actor.trainerId,module:'pro',until:addYears(today(),PRICES.years)}
 assert.throws(()=>act(db,action,actor));act(db,action,admin)
 act(db,{type:'stage',stage:{...db.stages.find(s=>s.id===id),status:'published'}},actor)
 assert(snapshot(db,guest).stages.some(s=>s.id===id))
 act(db,{...action,until:''},admin)
 assert(!snapshot(db,guest).stages.some(s=>s.id===id))
 assert.throws(()=>act(db,{...client,stageId:id},guest))
})
test('une place, refus de doublon et de surbooking, désistement puis annulation',()=>{
 const db=seed(),{id}=create(db,{capacity:2}),s=db.stages.at(-1),reg={...client,stageId:id}
 const {id:person}=act(db,reg,guest)
 assert.throws(()=>act(db,{...reg,email:reg.email.toUpperCase()},guest))
 act(db,{...reg,email:'autre@example.invalid'},guest)
 assert.throws(()=>act(db,{...reg,email:'trois@example.invalid'},guest))
 assert.equal(remaining(db,s),0)
 assert.throws(()=>act(db,{type:'stage',stage:{...s,price:200}},actor))
 assert.equal(snapshot(db,guest).registrations.length,0)
 const remove={type:'cancelRegistration',id:person}
 assert.throws(()=>act(db,remove,{...actor,trainerId:'vp1'}))
 act(db,remove,actor);assert.equal(remaining(db,s),1)
 act(db,{type:'stage',stage:{id,status:'cancelled'}},actor)
 assert.throws(()=>act(db,reg,guest))
})
test('informations privées et demandes limitées au destinataire',()=>{
 const db=seed()
 act(db,{type:'request',request:{...client,type:'training',modules:['m1']}},guest)
 assert.equal(snapshot(db,guest).requests.length,0)
 assert.equal(snapshot(db,actor).requests.length,0)
 assert.equal(snapshot(db,admin).requests.length,1)
 assert.equal(snapshot(db,{...actor,trainerId:'vp2'}).registrations.length,0)
})
test('année bissextile et tarifs',()=>{
 assert.equal(addYears('2028-02-29',2),'2030-02-28')
 assert.deepEqual(PRICES.training,[0,490,590,690]);assert.equal(PRICES.renewal,249)
})
test('fiche incomplète et brouillon restent privés même lors d’une annulation',()=>{
 const db=seed(),t=db.trainers[0]
 db.stages=[];db.registrations=[]
 t.visible=false;t.city='';t.zip='';t.email=''
 const stage={...seed().stages[0],id:undefined}
 const submit=status=>act(db,{type:'stage',stage:{...stage,status}},actor)
 const {id}=submit('draft')
 assert.throws(()=>submit('published'))
 assert.throws(()=>act(db,{type:'stage',stage:{id,status:'cancelled'}},actor))
 assert.equal(snapshot(db,guest).stages.length,0)
 assert(!snapshot(db,guest).trainers.find(u=>u.id===t.id))
})
test('un recyclage validé couvre tous les modules du dossier, une seule fois',()=>{
 const db=seed(),t=db.trainers[0]
 const {id}=act(db,{type:'request',request:{type:'renewal'}},actor)
 const renew={type:'renew',id}
 assert.throws(()=>act(db,renew,actor))
 assert.throws(()=>act(db,{type:'qualify',module:'pro',trainerId:t.id,until:'2099-01-01'},admin))
 act(db,renew,admin)
 assert.equal(db.requests[0].status,'processed')
 assert.deepEqual(Object.values(t.qualifications),Array(3).fill(addYears(today(),2)))
 assert.throws(()=>act(db,renew,admin))
})
test('un recyclage en attente ne peut pas rétablir un module retiré',()=>{
 const db=seed(),t=db.trainers[0]
 const {id}=act(db,{type:'request',request:{type:'renewal'}},actor)
 act(db,{type:'qualify',trainerId:t.id,module:'m1',until:''},admin)
 assert.throws(()=>act(db,{type:'renew',id},admin))
 assert.equal(db.requests[0].status,'pending')
 assert(!t.qualifications.m1)
})
test('ville demandée visible uniquement dans l’administration',()=>{
 const db=seed(),request={type:'local',modules:['m2'],name:'Nom essai',email:'nom@example.invalid',city:'Viviers',message:'Samedi'}
 const {id}=act(db,{type:'request',request},guest)
 assert(!snapshot(db,guest).requests.some(r=>r.id===id))
 assert(!snapshot(db,actor).requests.some(r=>r.id===id))
 assert.equal(snapshot(db,admin).requests.find(r=>r.id===id).city,'Viviers')
 for(const invalid of [{city:''},{modules:['m2','m1']},{modules:['autre']}]){
  assert.throws(()=>act(db,{type:'request',request:{...request,...invalid}},guest))
 }
})
