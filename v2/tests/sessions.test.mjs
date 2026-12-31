import test from 'node:test'
import assert from 'node:assert/strict'
import {seed} from '../public/seed.mjs'
import {act,snapshot,today,addYears,sessionCompatible,sessionRemaining,sessionPrice,sessionStarted,sessionEnded} from '../public/model.mjs'

const guest={role:'guest'},admin={role:'admin'}
const trainer={role:'trainer',trainerId:'vp0'},other={role:'trainer',trainerId:'vp1'}
const day=n=>new Date(Date.parse(today())+n*86400000).toISOString().slice(0,10)
const fresh=()=>{
 const {trainers}=seed()
 return {trainers,stages:[],registrations:[],requests:[]}
}
const initial=(patch={})=>({
 type:'training',date:day(10),time:'09:00',endDate:day(11),endTime:'17:00',
 modules:['m1','m2'],address:'Salle de formation',zip:'07400',city:'Meysse',
 capacity:2,prices:[0,495,598.5,705],status:'published',notes:'Accueil dès 8 h 45.',...patch
})
const recycling=(patch={})=>initial({type:'renewal',modules:['m1','m2','pro'],endDate:day(10),prices:[0,249],...patch})
const application=(patch={})=>({type:'training',modules:['m2','m1'],name:'Nom du dossier',email:'nom@example.invalid',...patch})
const send=(db,request,role=guest)=>act(db,{type:'request',request},role).id
const approval=id=>({type:'review',id,decision:'accepted',note:'Note confidentielle'})
function accept(db,patch){
 const id=send(db,application(patch))
 act(db,approval(id),admin)
 return id
}
function create(db,session=initial()){
 const {id}=act(db,{type:'session',session},admin)
 return db.sessions.find(s=>s.id===id)
}
const edit=(s,patch={},expectedUpdatedAt=s.updatedAt)=>({type:'session',session:{id:s.id,...patch},expectedUpdatedAt})
const book=(s,requestId,patch)=>({type:'bookSession',sessionId:s.id,requestId,...patch})
const cancel=(s,bookingId)=>({type:'cancelBooking',sessionId:s.id,bookingId})
const mark=(s,bookingId,attendance)=>({type:'attendance',sessionId:s.id,bookingId,attendance})
function denied(db,action,role=admin){
 const before=structuredClone(db)
 assert.throws(()=>act(db,action,role))
 assert.deepEqual(db,before)
}
function linked(db,id){
 const q=db.requests.find(r=>r.id===id)
 q.accountStatus='linked'
 delete db.trainers.find(t=>t.id===q.trainerId).pendingActivation
 return {role:'trainer',trainerId:q.trainerId}
}

test('planning distinct des stages, accès administrateur et modifications concurrentes',()=>{
 const db=fresh(),before=structuredClone(db)
 for(const role of [guest,trainer,admin])assert.deepEqual(snapshot(db,role).sessions||[],[])
 assert.deepEqual(db,before)
 for(const role of [guest,trainer])denied(db,{type:'session',session:initial()},role)
 const s=create(db,initial({status:'draft',bookings:[{status:'confirmed'}],remaining:0,private:'x'}))
 assert.deepEqual(s.bookings,[])
 assert.equal(s.private,undefined)
 assert.equal(sessionRemaining(s),2)
 assert.equal(snapshot(db,guest).sessions.length,0)
 assert.equal(snapshot(db,trainer).sessions.length,0)
 const publish=edit(s,{status:'published'})
 denied(db,publish,trainer)
 act(db,publish,admin)
 denied(db,publish)
 assert(!sessionStarted(s)&&!sessionEnded(s))
 assert.equal(snapshot(db,guest).sessions[0].remaining,2)
 assert.equal(snapshot(db,admin).sessions[0].remaining,2)
 assert.equal(db.stages.length,0)
 act(db,edit(s,{status:'closed'}),admin)
 assert.equal(snapshot(db,guest).sessions.length,0)
 act(db,edit(s,{status:'cancelled'}),admin)
 denied(db,edit(s,{status:'published'}))
 denied(db,edit(s,{status:'cancelled'}))
})

test('contrôles des horaires de Paris, des formats, des prix et des capacités',()=>{
 const db=fresh()
 const march=new Date(Date.UTC(Number(today().slice(0,4))+1,3,0))
 march.setUTCDate(march.getUTCDate()-march.getUTCDay())
 const gap=march.toISOString().slice(0,10)
 for(const patch of [
  {date:'2030-02-31'},{date:day(-1)},{time:'25:00'},{endTime:'17:65'},{date:gap,time:'02:30',endDate:gap},
  {endDate:day(9)},{endDate:day(10),endTime:'09:00'},{capacity:0},{capacity:1.5},{capacity:1001},
  {status:'cancelled'},{status:'other'},{type:'stage'},{modules:[]},{modules:['m1','m1']},{modules:['x']},
  {prices:[0,490]},{prices:[1,490,590,690]},{prices:[0,490.005,590,690]},{prices:[0,-1,590,690]},
  {prices:[0,490,590,NaN]},{prices:[0,'490',590,690]},{prices:[0,490,590,100001]},
  {zip:'7400'},{city:'  '},{address:''},{notes:'a'.repeat(1201)}
 ])denied(db,{type:'session',session:initial(patch)})
 denied(db,{type:'session',session:recycling({endDate:day(11)})})
 denied(db,{type:'session',session:recycling({prices:[0,249,249]})})
 const s=create(db,recycling({modules:['m1']}))
 assert.deepEqual(s.modules,['m1','m2','pro'])
 assert.equal(sessionPrice(s,['m1','pro']),249)
})

test('la date souhaitée reste une préférence et son tarif provient du serveur',()=>{
 const db=fresh(),s=create(db,initial({capacity:1})),renewal=create(db,recycling())
 assert(sessionCompatible(s,'training',['m2']))
 assert(!sessionCompatible(s,'training',['pro']))
 assert(!sessionCompatible(s,'renewal',['m2']))
 assert.equal(sessionPrice(s,['m2','m1']),598.5)
 const request=application({sessionId:s.id,requestedPrice:1,expectedPrice:598.5})
 for(const patch of [{modules:['pro']},{sessionId:'inconnu'},{sessionId:renewal.id},{expectedPrice:590},{type:'contact'}]){
  denied(db,{type:'request',request:{...request,...patch}},guest)
 }
 denied(db,{type:'request',request:{type:'renewal',sessionId:renewal.id}},guest)
 const id=send(db,request),r=db.requests[0]
 assert.equal(r.sessionId,s.id)
 assert.equal(r.requestedPrice,598.5)
 assert.equal(sessionRemaining(s),1)
 denied(db,book(s,id))
 act(db,approval(id),admin)
 for(const role of [trainer,guest])denied(db,book(s,id),role)
 act(db,edit(s,{prices:[0,490,600,700]}),admin)
 denied(db,book(s,id,{expectedPrice:598.5}))
 denied(db,book(renewal,id))
 const result=act(db,book(s,id,{expectedPrice:600,price:1,attendance:'present'}),admin)
 assert.equal(r.requestedPrice,598.5)
 const [b]=s.bookings
 assert.deepEqual(b,{id:result.id,requestId:id,status:'confirmed',price:600,attendance:'',createdAt:b.createdAt})
 assert.equal(sessionRemaining(s),0)
 assert.equal(sessionRemaining(snapshot(db,guest).sessions[0]),0)
 denied(db,{type:'request',request:application({sessionId:s.id})},guest)
 const second=accept(db,{email:'deux@example.invalid'})
 denied(db,book(s,second))
 denied(db,{type:'review',id,decision:'declined'})
 denied(db,{type:'process',id})
 act(db,cancel(s,b.id),admin)
 assert.equal(sessionRemaining(s),1)
 act(db,book(s,second),admin)
 assert.equal(s.bookings.length,2)
 assert.equal(s.bookings[0].status,'cancelled')
})

test('une même personne ne peut occuper deux places simultanément, les détails réservés sont protégés',()=>{
 const db=fresh(),s=create(db),same=create(db),later=create(db,initial({date:day(15),endDate:day(16)}))
 const id=accept(db),owner=linked(db,id)
 const duplicate=accept(db,{email:'NOM@example.invalid'})
 act(db,book(s,id),admin)
 denied(db,book(s,id))
 denied(db,book(s,duplicate))
 denied(db,book(same,duplicate))
 denied(db,book(later,id))
 const second=accept(db,{email:'deux@example.invalid'})
 act(db,book(s,second),admin)
 for(const patch of [
  {date:day(9)},{endDate:day(12)},{time:'10:00'},{endTime:'16:00'},{zip:'26200'},{city:'Montélimar'},
  {address:'Autre salle'},{modules:['m1']},{capacity:1},{prices:[0,400,500,600]},{status:'draft'}
 ])denied(db,edit(s,patch))
 act(db,edit(s,{notes:'Accueil à 8 h 30.',status:'closed',capacity:3,bookings:[]}),admin)
 assert.equal(s.bookings.length,2)
 const b=s.bookings[0]
 denied(db,cancel(s,b.id),trainer)
 denied(db,cancel(s,b.id),guest)
 act(db,cancel(s,b.id),owner)
 denied(db,cancel(s,b.id),owner)
 denied(db,book(s,id))
 act(db,edit(s,{status:'published'}),admin)
 act(db,book(s,id),admin)
 assert.equal(snapshot(db,owner).sessions[0].myBooking.id,s.bookings.at(-1).id)
 act(db,edit(s,{status:'cancelled'}),admin)
 assert.equal(s.bookings.length,3)
 assert.equal(sessionRemaining(s),0)
 act(db,book(later,id),admin)
})

test('les visiteurs et les formateurs ne reçoivent ni la liste ni les candidatures ni les notes internes',()=>{
 const db=fresh(),s=create(db),renewal=create(db,recycling()),id=accept(db),owner=linked(db,id)
 const otherId=accept(db,{name:'Nom du tiers',email:'tiers@example.invalid'})
 act(db,book(s,id),admin)
 act(db,book(s,otherId),admin)
 const first=s.bookings[0],last=s.bookings[1]
 const pub=snapshot(db,guest),peer=snapshot(db,other),mine=snapshot(db,owner)
 assert.deepEqual(pub.sessions.map(s=>s.id),[s.id])
 assert.deepEqual(peer.sessions.map(s=>s.id),[s.id,renewal.id])
 assert(!pub.sessions[0].myBooking&&!peer.sessions[0].myBooking)
 assert.deepEqual(mine.sessions[0].myBooking,{id:first.id,price:598.5,status:'confirmed',attendance:'',modules:['m2','m1']})
 for(const view of [mine,peer,pub]){
  assert.equal(view.requests.length,0)
  assert(!('bookings' in view.sessions[0]))
  for(const secret of [id,otherId,last.id,'Note confidentielle','tiers@example.invalid','Nom du tiers']){
   assert(!JSON.stringify(view).includes(secret))
  }
 }
 assert.equal(snapshot(db,admin).sessions[0].bookings.length,2)
 act(db,edit(s,{status:'cancelled'}),admin)
 assert.equal(snapshot(db,owner).sessions[0].status,'cancelled')
 assert(!snapshot(db,other).sessions.some(item=>item.id===s.id))
})

test('recyclage, suivi de la préférence, désistement, émargement et validation pédagogique séparée',()=>{
 const db=fresh(),s=create(db,recycling()),request={type:'renewal',sessionId:s.id,expectedPrice:249}
 const before=structuredClone(db.trainers[0].qualifications)
 const id=send(db,request,trainer),renew={type:'renew',id}
 const mine=()=>snapshot(db,trainer)
 assert.equal(mine().requests[0].sessionId,s.id)
 assert.equal(mine().requests[0].requestedPrice,249)
 act(db,edit(s,{status:'closed'}),admin)
 assert.equal(mine().sessions[0].status,'closed')
 assert.equal(snapshot(db,other).sessions.length,0)
 denied(db,renew)
 denied(db,book(s,id))
 act(db,edit(s,{status:'published'}),admin)
 const first=act(db,book(s,id),admin).id
 assert.equal(mine().sessions[0].myBooking.requestId,id)
 denied(db,{type:'process',id})
 denied(db,renew)
 denied(db,cancel(s,first),other)
 act(db,cancel(s,first),trainer)
 assert(!('sessionId' in mine().requests[0]))
 assert(!('requestedPrice' in mine().requests[0]))
 assert.equal(mine().sessions[0].myBooking.status,'cancelled')
 denied(db,renew)
 const next=act(db,book(s,id),admin).id
 denied(db,mark(s,next,'present'))
 // Passage du créneau dans le passé sans modifier l'horloge des autres tests.
 Object.assign(s,{date:day(-1),endDate:day(1)})
 assert(sessionStarted(s)&&!sessionEnded(s))
 denied(db,edit(s,{status:'cancelled'}))
 denied(db,cancel(s,next),trainer)
 denied(db,cancel(s,next),admin)
 denied(db,mark(s,next,'present'),trainer)
 denied(db,mark(s,next,'intrus'))
 act(db,mark(s,next,'present'),admin)
 denied(db,renew)
 s.endDate=day(-1)
 assert(sessionEnded(s))
 assert.deepEqual(db.trainers[0].qualifications,before)
 assert.equal(mine().sessions[0].myBooking.attendance,'present')
 act(db,renew,admin)
 assert.deepEqual(Object.values(db.trainers[0].qualifications),Array(3).fill(addYears(today(),2)))
 denied(db,renew)
 denied(db,mark(s,next,'absent'))
})

test('une absence ou une annulation ne vaut pas recyclage et permet une nouvelle inscription',()=>{
 const db=fresh(),s=create(db,recycling()),later=create(db,recycling({date:day(15),endDate:day(15)}))
 const id=send(db,{type:'renewal'},trainer)
 const first=act(db,book(s,id),admin).id
 Object.assign(s,{date:day(-1),endDate:day(-1)})
 act(db,mark(s,first,'absent'),admin)
 denied(db,{type:'renew',id})
 denied(db,cancel(s,first),trainer)
 act(db,cancel(s,first),admin)
 act(db,book(later,id),admin)
 act(db,edit(later,{status:'cancelled'}),admin)
 denied(db,{type:'renew',id})
 const replacement=create(db,recycling())
 act(db,book(replacement,id),admin)
 assert.equal(sessionRemaining(replacement),1)
})
