import test from 'node:test'
import assert from 'node:assert/strict'
import {act,snapshot,today,paymentAllowsCancellation,paymentLabel,canSyncPayment} from '../public/model.mjs'
import {seed} from '../public/seed.mjs'

const admin={role:'admin'},guest={role:'guest'}
const owner={role:'trainer',trainerId:'vp0'},peer={role:'trainer',trainerId:'vp1'}
const day=n=>new Date(Date.parse(today())+n*86400000).toISOString().slice(0,10)
const payment=status=>({status,updatedAt:'2026-01-02T03:04:05Z',amount:24900,internal:'donnée confidentielle',metadata:{private:true}})

test('les libellés distinguent la gratuité et les paiements à vérifier, la synchronisation reste en mode test',()=>{
 assert.equal(paymentLabel({price:0}),'Gratuit')
 assert.equal(paymentLabel({price:249}),'Non initié')
 assert.equal(canSyncPayment({price:249},'test'),false)
 const labels={
  creating:'Création en cours',open:'Ouvert',processing:'En traitement',paid:'Réglé',
  expired:'Expiré',failed:'Échec',review:'À contrôler',inconnu:'À contrôler'
 }
 for(const [status,label] of Object.entries(labels)){
  const b={price:249,payment:payment(status)}
  assert.equal(paymentLabel(b),label)
  assert.equal(canSyncPayment(b,'test'),['open','processing'].includes(status))
  assert.equal(canSyncPayment(b,'live'),false)
 }
})

function setup(type='renewal'){
 const db=seed(),date=day(10)
 const session={
  type,date,endDate:date,time:'09:00',endTime:'17:00',status:'published',modules:['m1'],
  address:'Salle de formation',zip:'07400',city:'Meysse',capacity:3,prices:type==='renewal'?[0,249]:[0,495,590,700]
 }
 const {id:sessionId}=act(db,{type:'session',session},admin)
 const request=type==='renewal'?{type,sessionId}:{type,sessionId,modules:['m1'],name:'Candidat',email:'nom@example.invalid'}
 const {id:requestId}=act(db,{type:'request',request},type==='renewal'?owner:guest)
 if(type==='training')act(db,{type:'review',id:requestId,decision:'accepted'},admin)
 const {id:bookingId}=act(db,{type:'bookSession',sessionId,requestId},admin)
 const s=db.sessions[0],b=s.bookings[0]
 const cancel={type:'cancelBooking',sessionId,bookingId}
 const cancelSession={type:'session',session:{id:sessionId,status:'cancelled'}}
 return {db,s,b,cancel,cancelSession}
}

test('les vues isolent le paiement de chaque inscrit et ne partagent aucune inscription avec la base',()=>{
 const {db,s,b}=setup('training')
 b.payment=payment('paid')
 const r=db.requests[0],trainer={role:'trainer',trainerId:r.trainerId}
 const view=actor=>snapshot(db,actor).sessions[0]
 assert.equal(view(trainer).myBooking,undefined)
 r.accountStatus='linked'
 delete db.trainers.find(t=>t.id===r.trainerId).pendingActivation
 const before=structuredClone(db)
 for(const actor of [guest,peer]){
  const session=view(actor)
  assert.equal(session.bookings,undefined)
  assert.equal(session.myBooking,undefined)
  assert(!JSON.stringify(snapshot(db,actor)).includes('"payment"'))
 }
 const roster=view(admin).bookings
 assert.notEqual(roster,s.bookings)
 for(const row of [roster[0],view(trainer).myBooking]){
  assert.deepEqual(row.payment,{status:'paid',updatedAt:b.payment.updatedAt})
  assert.notEqual(row,b)
  assert.notEqual(row.payment,b.payment)
  row.payment.status='expired'
  row.status='cancelled'
 }
 roster.length=0
 assert.deepEqual(db,before)
})

test('seuls un paiement échoué, expiré ou absent permettent le désistement et l’annulation de la session',()=>{
 for(const status of ['creating','open','processing','review','paid','inconnu',undefined]){
  const {db,b,cancel,cancelSession}=setup()
  b.payment=payment(status)
  const before=structuredClone(db)
  assert.equal(paymentAllowsCancellation(b),false)
  for(const [action,role] of [[cancel,owner],[cancel,admin],[cancelSession,admin]]){
   assert.throws(()=>act(db,{...action,payment:payment('failed')},role),/paiement/)
   assert.deepEqual(db,before)
  }
 }
 for(const status of [null,'expired','failed']){
  for(const role of [owner,admin]){
   const {db,s,b,cancel,cancelSession}=setup()
   if(status)b.payment=payment(status)
   else assert(!('payment' in snapshot(db,owner).sessions[0].myBooking))
   assert.equal(paymentAllowsCancellation(b),true)
   act(db,cancel,role)
   assert.equal(b.status,'cancelled')
   act(db,cancelSession,admin)
   assert.equal(s.status,'cancelled')
  }
 }
})

test('un seul paiement en cours bloque toute annulation de la session, sans exposer les autres inscrits',()=>{
 const {db,s,b,cancelSession}=setup()
 const {id:requestId}=act(db,{type:'request',request:{type:'renewal',sessionId:s.id}},peer)
 act(db,{type:'bookSession',sessionId:s.id,requestId},admin)
 b.payment=payment('failed')
 s.bookings[1].payment=payment('processing')
 assert.equal(snapshot(db,owner).sessions[0].myBooking.payment.status,'failed')
 assert.equal(snapshot(db,peer).sessions[0].myBooking.payment.status,'processing')
 const before=structuredClone(db)
 assert.throws(()=>act(db,cancelSession,admin),/paiement/)
 assert.deepEqual(db,before)
 s.bookings[1].payment.status='expired'
 act(db,cancelSession,admin)
 assert.equal(s.status,'cancelled')
})

test('les actions publiques ne peuvent créer, remplacer ou effacer un paiement',()=>{
 const {db,s,b,cancel}=setup()
 const fake=payment('paid')
 act(db,{...cancel,payment:fake},owner)
 assert(!('payment' in b))
 act(db,{type:'bookSession',sessionId:s.id,requestId:b.requestId,payment:fake},admin)
 const current=s.bookings.at(-1)
 assert(!('payment' in current))
 current.payment=payment('open')
 const before=structuredClone(current)
 act(db,{type:'session',session:{id:s.id,notes:'Accueil',payment:fake,bookings:[{...current,payment:fake}]}},admin)
 assert(!('payment' in s))
 assert.deepEqual(s.bookings.at(-1),before)
 assert.throws(()=>act(db,{type:'payment',sessionId:s.id,bookingId:current.id,payment:fake},admin),/inconnue/)
 assert.deepEqual(current,before)
})

test('la présence et l’habilitation restent indépendantes du règlement',()=>{
 const {db,s,b}=setup()
 b.payment=payment('processing')
 s.date=s.endDate=day(-1)
 act(db,{type:'attendance',sessionId:s.id,bookingId:b.id,attendance:'present',payment:payment('paid')},admin)
 act(db,{type:'renew',id:b.requestId,payment:null},admin)
 assert.equal(b.attendance,'present')
 assert(db.requests[0].renewedAt)
 assert.deepEqual(b.payment,payment('processing'))
})
