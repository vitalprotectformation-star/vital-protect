// Ce pilote ne peut utiliser que les identifiants de test dédiés à la V2.
// Aucune clé de l'ancien site et aucun paiement Connect ne sont utilisés.
import Stripe from 'stripe'
import {randomUUID,randomInt} from 'node:crypto'
import {HttpError} from './supabase.mjs'
import {sessionStarted,snapshot} from '../public/model.mjs'

const disabled='Le paiement de test Vital Protect n’est pas encore configuré.'
const retry='Le paiement reste à vérifier. Actualisez son état avant de réessayer.'
const product='vp_v2_formation'
const ensure=(condition,message,status=422)=>{if(!condition)throw new HttpError(status,message)}
const conflict=()=>new HttpError(409,'L’inscription a changé. Vérifiez son état dans votre espace.')
const booking=(state,sessionId,bookingId)=>{
 const s=state.sessions?.find(s=>s.id===sessionId)
 const b=s?.bookings.find(b=>b.id===bookingId)
 const r=b&&state.requests.find(r=>r.id===b.requestId)
 return {s,b,r}
}

export function testConfig(config,env){
 if(!config?.pilot||env.VP_V2_STRIPE_READY!=='test')return null
 const {VP_V2_STRIPE_TEST_KEY:key,VP_V2_STRIPE_TEST_ACCOUNT:account,VP_V2_STRIPE_TEST_WEBHOOK:secret}=env
 if(!/^rk_test_[A-Za-z0-9]{16,}$/.test(key)||!/^acct_[a-zA-Z0-9]{6,}$/.test(account)||
   !/^whsec_[A-Za-z0-9]{12,}$/.test(secret))return null
 return {key,account,secret,origin:config.origin}
}
export function clientFor(settings){
 ensure(settings,disabled,503)
 return new Stripe(settings.key,{apiVersion:'2026-12-16.endive',timeout:6500,maxNetworkRetries:1})
}

async function verifyAccount(api,settings){
 // Contrôle du compte effectif AVANT tout appel de création, même en mode test.
 const actual=await api.accounts.retrieve()
 ensure(actual.id===settings.account,'Le compte Stripe de test ne correspond pas à Vital Protect.',503)
}
function authorize({s,b,r},actor,action){
 const sync=action.type==='syncPayment'
 const owns=actor.role==='trainer'&&actor.trainerId&&r?.trainerId===actor.trainerId
 ensure((owns||sync&&actor.role==='admin')&&b&&b.status==='confirmed'&&s.status!=='cancelled'&&
   ['training','renewal'].includes(s.type)&&s.type===r?.type&&
   (s.type==='renewal'||r.accountStatus==='linked'&&r.decision==='accepted'),'Inscription indisponible.')
 if(!sync){
  ensure(!sessionStarted(s)&&['published','closed'].includes(s.status),'Cette session a déjà commencé ou est fermée.')
  ensure(Number.isFinite(b.price)&&b.price>=0.5&&b.price<=100000,'Aucun règlement par carte pour ce tarif.')
 }
}
function begin(settings,{s,b},at){
 const attempt=randomUUID()
 return {status:'creating',mode:'test',attempt,account:settings.account,amount:Math.round(b.price*100),
  origin:settings.origin,createdAt:at,updatedAt:at,expiresAt:Math.floor(Date.parse(at)/1000)+3600,
  label:'vp_formation_'+Array.from({length:8},()=>String.fromCharCode(97+randomInt(26))).join(''),
  title:(s.type==='renewal'?'Recyclage':'Formation de formateur')+' Vital Protect · '+s.city+' · '+s.date.split('-').reverse().join('/')}
}
function params({s,b},p){
 const metadata={product,session:s.id,booking:b.id,attempt:p.attempt}
 const back=p.origin+'/#/espace/retour/'+s.id+'/'+b.id
 return {mode:'payment',locale:'fr',client_reference_id:b.id,metadata,
  integration_identifier:p.label,expires_at:p.expiresAt,adaptive_pricing:{enabled:false},
  line_items:[{quantity:1,price_data:{currency:'eur',unit_amount:p.amount,product_data:{name:p.title}}}],
  success_url:back,cancel_url:back,payment_intent_data:{metadata}}
}
function disposition(value,p,s,b,eventType){
 const m=value?.metadata
 ensure(value?.livemode===false&&value.mode==='payment'&&/^cs_test_[a-zA-Z0-9]+$/.test(value.id)&&
  (!p.checkoutId||value.id===p.checkoutId)&&m?.product===product&&m.session===s.id&&m.booking===b.id&&
  m.attempt===p.attempt&&value.client_reference_id===b.id,'Référence de paiement incorrecte.',409)
 if(value.currency!=='eur'||value.amount_total!==p.amount||Math.round(b.price*100)!==p.amount)return 'review'
 if(value.payment_status==='paid'&&value.status==='complete')return 'paid'
 if(value.payment_status!=='unpaid')return 'review'
 if(value.status==='expired')return 'expired'
 if(value.status==='complete')return eventType==='checkout.session.async_payment_failed'?'failed':'processing'
 if(value.status==='open')return 'open'
 return 'review'
}
const urlFor=value=>{
 if(!value.url||!URL.canParse(value.url))return
 const u=new URL(value.url)
 if(u.origin==='https://checkout.stripe.com'&&!u.username&&!u.password)return u.href
}

// Relire avant d'écrire. Un retour navigateur ancien ne peut pas faire
// repasser une session payée à l'état ouvert ni écraser un changement de place.
async function reconcile(db,user,settings,info,attempt,value,eventType){
 for(let i=0;i<4;i++){
  const row=await db.read(user)
  const {s,b,r}=booking(row.state,info.sessionId,info.bookingId)
  if(user)authorize({s,b,r},row.actor,{type:'syncPayment'})
  const p=b?.payment
  if(!p||p.attempt!==attempt||p.mode!=='test'||p.account!==settings.account)throw conflict()
  const next=disposition(value,p,s,b,eventType)
  if(p.status===next||['paid','review'].includes(p.status)||
   (next!=='paid'&&(['expired','failed'].includes(p.status)||p.status==='processing'&&next==='open')))return row
  if(b.status!=='confirmed'||s.status==='cancelled')throw conflict()
  p.status=next;p.checkoutId=value.id;p.updatedAt=new Date().toISOString()
  if(await db.save(user,row))return row
 }
 throw conflict()
}

function response(row,url){
 const {actor,state}=row
 return {actor,state:snapshot(state,actor),...(url?{url}:{})}
}

export async function paymentAction(db,user,action,settings,api=clientFor(settings)){
 ensure(settings&&user,disabled,503)
 ensure(['checkout','syncPayment'].includes(action.type),'Action de paiement inconnue.')
 let info,verified=false
 for(let i=0;i<4;i++){
  const row=await db.read(user)
  const found=booking(row.state,action.sessionId,action.bookingId)
  authorize(found,row.actor,action)
  const p=found.b.payment
  if(p)ensure(p.account===settings.account&&p.mode==='test','Compte de test différent.',409)
  if(p?.status==='paid'||p?.status==='review')return response(row)
  if(!verified){await verifyAccount(api,settings);verified=true}
  if(!p||['expired','failed'].includes(p.status)){
   ensure(action.type==='checkout','Aucun paiement en cours.')
   found.b.payment=begin(settings,found,new Date().toISOString())
   if(!await db.save(user,row))continue
  }
  info=found
  break
 }
 if(!info)throw conflict()
 const p=info.b.payment
 let value
 if(p.checkoutId){
  value=await api.checkout.sessions.retrieve(p.checkoutId)
 }else{
  // En cas de coupure, la même tentative reprend avec les mêmes paramètres.
  // Une session qui aurait été créée expire avant toute nouvelle tentative.
  ensure(p.status==='creating',retry,409)
  if(action.type!=='checkout')throw new HttpError(409,'Le formateur doit reprendre son essai pour terminer la création du paiement.')
  ensure(Date.parse(p.createdAt)>Date.now()-23*3600000,'Vérification manuelle de cette tentative nécessaire.',409)
  try{
   value=await api.checkout.sessions.create(params(info,p),{idempotencyKey:'vp-v2-'+p.attempt})
  }catch(error){
   // Un rejet de paramètres explicite peut libérer l'inscription. En cas de
   // doute (délai, conflit, panne), ne jamais lancer une tentative différente.
   if(error?.type==='StripeInvalidRequestError'&&error.statusCode===400&&error.param&&
      p.expiresAt>Date.now()/1000+1800){
    const row=await db.read(user)
    const latest=booking(row.state,action.sessionId,action.bookingId)
    authorize(latest,row.actor,{type:'syncPayment'})
    const current=latest.b.payment
    if(current?.attempt===p.attempt&&current.status==='creating'&&!current.checkoutId){
     current.status='failed';current.updatedAt=new Date().toISOString()
     if(await db.save(user,row))throw new HttpError(422,'La demande de paiement a été refusée. Contactez Vital Protect.')
    }
   }
   throw new HttpError(503,'Création à vérifier. Rechargez votre espace puis reprenez ce même paiement.')
  }
 }
 const next=await reconcile(db,user,settings,action,p.attempt,value)
 const result=booking(next.state,action.sessionId,action.bookingId)
 if(action.type==='checkout'&&result.b.payment.status==='open'){
  const url=urlFor(value)
  ensure(url,retry,503)
  return response(next,url)
 }
 return response(next)
}

const events=new Set(['checkout.session.completed','checkout.session.expired',
 'checkout.session.async_payment_succeeded','checkout.session.async_payment_failed'])
export async function receiveEvent(db,settings,raw,signature,api=clientFor(settings)){
 let event
 try{event=api.webhooks.constructEvent(raw,signature,settings.secret,300)}
 catch{throw new HttpError(400,'Signature invalide.')}
 ensure(!event.account&&event.livemode===false,'Événement hors du pilote.',400)
 if(!events.has(event.type))return
 const value=event.data?.object,m=value?.metadata
 if(m?.product!==product)return
 ensure(/^cs_test_[a-zA-Z0-9]+$/.test(value.id)&&value.livemode===false,'Session invalide.',400)
 const row=await db.read(null)
 const {b}=booking(row.state,m.session,m.booking)
 const p=b?.payment
 if(!p||p.attempt!==m.attempt||p.account!==settings.account||p.mode!=='test')return
 if(p.checkoutId&&p.checkoutId!==value.id)throw conflict()
 if(p.status==='paid')return
 await verifyAccount(api,settings)
 const actual=await api.checkout.sessions.retrieve(value.id)
 ensure(actual.id===value.id,'Session de paiement incorrecte.',409)
 await reconcile(db,null,settings,{sessionId:m.session,bookingId:m.booking},m.attempt,actual,event.type)
}
