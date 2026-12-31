import test from 'node:test'
import assert from 'node:assert/strict'
import {testConfig,clientFor,paymentAction,receiveEvent} from './stripe.mjs'
import webhook from '../../api/stripe-test.mjs'
import {Readable} from 'node:stream'

const env={VP_V2_STRIPE_READY:'test',VP_V2_STRIPE_TEST_KEY:'rk_test_'+'x'.repeat(24),
 VP_V2_STRIPE_TEST_ACCOUNT:'acct_fictif01',VP_V2_STRIPE_TEST_WEBHOOK:'whsec_'+'y'.repeat(20)}
const pilot={pilot:true,origin:'https://pilote.example.invalid'}
const settings=testConfig(pilot,env)
const checkout={type:'checkout',sessionId:'s1',bookingId:'b1'}
const sync={...checkout,type:'syncPayment'}
const url='https://checkout.stripe.com/c/pay/cs_test_fake0'

function fixture(type='training',price=590){
 const booking={id:'b1',requestId:'r1',status:'confirmed',price}
 const s={id:'s1',type,status:'published',city:'Meysse',date:'2099-12-19',time:'09:00',capacity:8,bookings:[booking]}
 const r={id:'r1',type,trainerId:'owner',decision:'accepted',accountStatus:'linked',modules:['m1','m2']}
 const store={revision:0,state:{trainers:[{id:'owner',qualifications:{}}],sessions:[s],requests:[r],stages:[],registrations:[]}}
 const db={
  async read(id){
   const actor=!id?{role:'guest'}:id==='admin'?{role:'admin'}:{role:'trainer',trainerId:id}
   return {...structuredClone(store),actor}
  },
  async save(id,row){
   if(row.revision!==store.revision)return false
   store.revision++
   store.state=structuredClone(row.state)
   return true
  }
 }
 const data=new Map(),calls=[]
 const api={
  accounts:{retrieve:async()=>({id:settings.account})},
  webhooks:clientFor(settings).webhooks,
  checkout:{sessions:{
   async create(params,{idempotencyKey:key}){
    calls.push({params,key})
    if(!data.has(key))data.set(key,{id:'cs_test_fake'+data.size,mode:params.mode,livemode:false,
     client_reference_id:params.client_reference_id,metadata:params.metadata,
     amount_total:params.line_items[0].price_data.unit_amount,currency:'eur',payment_status:'unpaid',status:'open',url})
    return structuredClone(data.get(key))
   },
   async retrieve(id){return structuredClone([...data.values()].find(c=>c.id===id))}
  }}
 }
 const pay=(a=checkout,user='owner')=>paymentAction(db,user,a,settings,api)
 const current=()=>store.state.sessions[0].bookings[0].payment
 const session=()=>[...data.values()].at(-1)
 function event(type='checkout.session.completed',extra={},secret=settings.secret){
  const payload=JSON.stringify({id:'evt_fixture',type,livemode:false,data:{object:session()},...extra})
  const signature=api.webhooks.generateTestHeaderString({payload,secret})
  return ()=>receiveEvent(db,settings,Buffer.from(payload),signature,api)
 }
 return {s,r,booking,store,db,api,data,calls,current,pay,session,event}
}

test('Stripe reste désactivé hors pilote et rejette toutes les clés réelles ou partagées',()=>{
 assert.equal(testConfig({},env),null)
 assert.equal(testConfig(pilot,{STRIPE_SECRET_KEY:env.VP_V2_STRIPE_TEST_KEY}),null)
 for(const field of Object.keys(env))assert.equal(testConfig(pilot,{...env,[field]:undefined}),null)
 for(const prefix of ['sk_live_','rk_live_','sk_test_','pk_test_']){
  assert.equal(testConfig(pilot,{...env,VP_V2_STRIPE_TEST_KEY:prefix+'x'.repeat(24)}),null)
 }
 assert.equal(settings.account,env.VP_V2_STRIPE_TEST_ACCOUNT)
 assert.throws(()=>clientFor(null),/configuré/)
})

test('Le webhook refuse tout GET et toute publication hors du pilote',async()=>{
 for(const method of ['GET','POST']){
  const req=Object.assign(Readable.from([]),{headers:{host:'example.invalid'},method})
  const res={setHeader(){},end(s){assert.equal(JSON.parse(s).received,false)}}
  await webhook(req,res)
  assert.ok([403,404,405,503].includes(res.statusCode))
 }
})

test('Tarif figé, métadonnées et destination imposés par Vital Protect, sans transfert',async()=>{
 for(const [type,price] of [['training',490],['training',590],['training',690],['renewal',249]]){
  const f=fixture(type,price)
  if(type==='renewal')delete f.r.accountStatus
  const result=await f.pay({...checkout,price:1,status:'paid',success_url:'https://example.invalid/'})
  const {params,key}=f.calls[0]
  assert.equal(params.line_items[0].price_data.unit_amount,price*100)
  assert.equal(params.line_items[0].price_data.currency,'eur')
  assert.equal(params.success_url,pilot.origin+'/#/espace/retour/s1/b1')
  assert.equal(params.cancel_url,params.success_url)
  assert.equal(key,'vp-v2-'+params.metadata.attempt)
  assert.deepEqual(params.payment_intent_data,{metadata:params.metadata})
  assert.equal(result.url,url)
  assert.equal(result.state.sessions[0].myBooking.payment.status,'open')
  for(const item of [f.current().checkoutId,settings.account,f.current().attempt])assert.ok(!JSON.stringify(result.state).includes(item))
 }
})

test('Aucune création pour les autres comptes, stages et inscriptions non éligibles',async()=>{
 for(const actor of ['admin','other',null]){
  const f=fixture()
  await assert.rejects(f.pay(checkout,actor))
  assert.equal(f.store.revision,0)
 }
 for(const change of [
  f=>f.booking.status='cancelled', f=>f.s.status='cancelled', f=>f.s.status='draft',
  f=>f.s.date='1999-01-01', f=>f.s.type=f.r.type='stage', f=>f.booking.price=0,
  f=>f.booking.price=0.01, f=>f.r.accountStatus='waiting', f=>f.r.decision='pending',
  f=>f.api.accounts.retrieve=async()=>({id:'acct_autre01'})
 ]){
  const f=fixture()
  change(f)
  await assert.rejects(f.pay())
  assert.equal(f.store.revision,0)
  assert.equal(f.calls.length,0)
 }
})

test('Double clic et dossier déjà payé ne créent jamais de seconde session',async()=>{
 const f=fixture()
 await Promise.all([f.pay(),f.pay()])
 assert.equal(f.data.size,1)
 assert.equal(new Set(f.calls.map(c=>c.key)).size,1)
 await assert.rejects(f.pay(sync,'other'))
 Object.assign(f.session(),{status:'complete',payment_status:'paid'})
 const result=await f.pay(sync,'admin')
 assert.equal(result.state.sessions[0].bookings[0].payment.status,'paid')
 assert.equal((await f.pay()).url,undefined)
 assert.equal(f.data.size,1)
})

test('Coupure après création, reprise avec le même identifiant et les mêmes paramètres',async()=>{
 const f=fixture()
 const create=f.api.checkout.sessions.create
 f.api.checkout.sessions.create=async(...a)=>{await create(...a);throw Error('interruption')}
 await assert.rejects(f.pay(),/reprenez ce même paiement/)
 assert.equal(f.current().status,'creating')
 await assert.rejects(f.pay(sync),/reprendre/)
 f.api.checkout.sessions.create=create
 assert.equal((await f.pay()).url,url)
 assert.deepEqual(f.calls[0],f.calls[1])
 assert.equal(f.data.size,1)
})

test('Un refus de paramètres explicite libère la réservation pour un autre essai',async()=>{
 const f=fixture()
 const create=f.api.checkout.sessions.create
 f.api.checkout.sessions.create=async()=>{throw Object.assign(Error('rejet'),{type:'StripeInvalidRequestError',statusCode:400,param:'locale'})}
 await assert.rejects(f.pay(),/refusée/)
 assert.equal(f.current().status,'failed')
 const old=f.current().attempt
 f.api.checkout.sessions.create=create
 await f.pay()
 assert.notEqual(f.current().attempt,old)
 assert.equal(f.current().status,'open')
})

test('Aucun lien externe inattendu, aucune validation pour une devise ou un montant différent',async()=>{
 const f=fixture()
 await f.pay()
 f.session().url='https://checkout.stripe.com.example.invalid/faux'
 await assert.rejects(f.pay(),/vérifier/)
 for(const change of [{currency:'usd'},{amount_total:24900}]){
  const x=fixture()
  await x.pay()
  Object.assign(x.session(),{status:'complete',payment_status:'paid',...change})
  await x.pay(sync)
  assert.equal(x.current().status,'review')
  assert.equal((await x.pay()).url,undefined)
 }
})

test('Compte, références et mode doivent tous correspondre à la session de test',async()=>{
 for(const change of [{livemode:true},{client_reference_id:'autre'},{mode:'setup'},{metadata:{}}]){
  const f=fixture()
  await f.pay()
  Object.assign(f.session(),{status:'complete',payment_status:'paid',...change})
  await assert.rejects(f.pay(sync))
  assert.equal(f.current().status,'open')
 }
})

test('Signature et contexte du webhook contrôlés avant la mise à jour',async()=>{
 const f=fixture()
 await f.pay()
 const event=f.event()
 const forged=f.event(undefined,{},'incorrect')
 await assert.rejects(forged(),/Signature/)
 await assert.rejects(f.event(undefined,{livemode:true})(),/hors du pilote/)
 await assert.rejects(f.event(undefined,{account:'acct_autre01'})(),/hors du pilote/)
 await f.event('autre')()
 await event()
 assert.equal(f.current().status,'open')
 Object.assign(f.session(),{status:'complete',payment_status:'paid'})
 await event()
 assert.equal(f.current().status,'paid')
 const revision=f.store.revision
 await event()
 await f.event('checkout.session.expired')()
 assert.equal(f.store.revision,revision)
})

test('Notification différée, échec et expiration permettent un nouvel essai sans réutiliser le lien',async()=>{
 for(const failed of [true,false]){
  const f=fixture()
  await f.pay()
  const old=f.event()
  f.session().status=failed?'complete':'expired'
  await f.event(failed?'checkout.session.completed':'checkout.session.expired')()
  if(failed){
   assert.equal(f.current().status,'processing')
   assert.equal((await f.pay()).url,undefined)
   await f.event('checkout.session.async_payment_failed')()
  }
  assert.equal(f.current().status,failed?'failed':'expired')
  await f.pay()
  await old()
  assert.equal(f.data.size,2)
  assert.equal(f.current().checkoutId,'cs_test_fake1')
  Object.assign(f.session(),{status:'complete',payment_status:'paid'})
  await f.event('checkout.session.async_payment_succeeded')()
  assert.equal(f.current().status,'paid')
 }
})

test('Conflit de révision et synchronisation obsolète préservent un paiement validé',async()=>{
 const f=fixture()
 await f.pay()
 const save=f.db.save
 let first=true
 f.db.save=async(id,row)=>{
  if(first){
   first=false
   Object.assign(f.session(),{status:'complete',payment_status:'paid'})
   await f.event()()
  }
  return save(id,row)
 }
 f.session().status='complete'
 await f.pay(sync)
 assert.equal(f.current().status,'paid')
})
