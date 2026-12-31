import {act,snapshot,sessionStarted,paymentAllowsCancellation} from './model.mjs'
import {seed} from './seed.mjs'
// Mode choisi uniquement par la construction, jamais à partir d'une URL.
export const demo=true
const key='vp-reseau-maquette-2'
const guest={role:'guest'}
export let actor=guest, state, selected='vp0'
let volatileDB, local=true
if(demo)try{selected=sessionStorage.getItem('vp-trainer')||selected;localStorage.getItem(key)}catch{local=false}
function read(){
 if(!local)return volatileDB??=seed()
 const raw=localStorage.getItem(key)
 if(raw)return JSON.parse(raw)
 let s=seed();localStorage.setItem(key,JSON.stringify(s));return s
}
let sessionVersion=0
async function remote(action){
 const version=sessionVersion
 const res=await fetch('/api/reseau',{method:action?'POST':'GET',credentials:'same-origin',cache:'no-store',...(action?{body:JSON.stringify(action),headers:{'content-type':'application/json'}}:{})})
 if(!res.headers.get('content-type')?.includes('application/json'))throw new Error('Accès à la version pilote interrompu. Rechargez la page pour rétablir votre accès Vercel.')
 const data=await res.json()
 if(version!==sessionVersion)throw Object.assign(new Error('Session modifiée.'),{sessionExpired:true})
 if([401,403].includes(res.status)){
  sessionVersion++
  actor=guest;state={trainers:[],stages:[],registrations:[],requests:[]}
  if(action?.type!=='login'){
   window.dispatchEvent(new Event('vp-session-expired'))
   throw Object.assign(new Error('Session terminée.'),{sessionExpired:true})
  }
 }
 if(action?.type==='activate'&&res.ok&&data.activation)return {activation:data.activation}
 if(!res.ok||!data.state||!data.actor)throw new Error(data.error||'Le service est momentanément indisponible.')
 if(action?.type==='login'||action?.type==='logout')sessionVersion++
 actor=data.actor;state=data.state;return {id:data.id,invitation:data.invitation,url:data.url}
}
export function choose(id){if(!demo)return;selected=id;try{sessionStorage.setItem('vp-trainer',id)}catch{}}
export async function refresh(page){
 if(!demo)return remote()
 const db=read()
 actor=page==='admin'?{role:'admin'}:page==='espace'?{role:'trainer',trainerId:selected}:guest
 state=snapshot(db,actor);state.paymentMode='demo'
}
export async function run(action){
 if(!demo)return remote(action)
 const apply=()=>{
  const db=structuredClone(read())
  let result
  if(action.type==='checkout'){
   const s=db.sessions?.find(s=>s.id===action.sessionId)
   const b=s?.bookings.find(b=>b.id===action.bookingId)
   const q=b&&db.requests.find(r=>r.id===b.requestId)
   if(actor.role!=='trainer'||!q||!actor.trainerId||actor.trainerId!==q.trainerId||
     s.type!==q.type||!(q.type==='renewal'||q.type==='training'&&q.accountStatus==='linked'&&q.decision==='accepted')||
     !['published','closed'].includes(s.status)||sessionStarted(s)||b.status!=='confirmed'||
     !Number.isFinite(b.price)||b.price<0.5||!paymentAllowsCancellation(b))throw Error('Simulation indisponible pour cette inscription.')
   b.payment={status:'paid',updatedAt:new Date().toISOString()}
   result={id:b.id}
  }else if(action.type==='demoTrainer'&&actor.role==='admin'){
   const name=action.name.trim(),email=action.email.toLowerCase().trim()
   if(name.length<2||db.trainers.some(t=>t.email.toLowerCase()===email))throw Error('Indiquez un nom et une adresse fictive distincte.')
   const id=crypto.randomUUID()
   db.trainers.push({id,name,email,city:'',zip:'',lat:null,lng:null,phone:'',bio:'',photo:'',visible:false,qualifications:{}})
   result={id}
  }else if(action.type==='demoActivate'&&actor.role==='admin'){
   const q=db.requests.find(r=>r.id===action.id&&r.type==='training'&&r.accountStatus==='waiting')
   const t=q&&db.trainers.find(t=>t.id===q.trainerId&&t.pendingActivation)
   if(!t)throw Error('Actualisez cette candidature.')
   delete t.pendingActivation
   q.accountStatus='linked';q.updatedAt=new Date().toISOString()
   q.history=[...(q.history||[]).slice(-49),{at:q.updatedAt,label:'Activation de démonstration'}]
   choose(t.id)
   result={id:q.id}
  }else{
   const fresh=action.type==='review'&&action.decision==='accepted'&&db.requests.find(r=>r.id===action.id&&!r.accountStatus)
   result=act(db,action,actor)
   if(fresh)result.invitation={demo:true,email:fresh.email}
  }
  if(local)localStorage.setItem(key,JSON.stringify(db));else volatileDB=db
  state=snapshot(db,actor);state.paymentMode='demo';return result
 }
 return navigator.locks?navigator.locks.request(key,apply):apply()
}
export function reset(){if(demo){if(local)localStorage.removeItem(key);volatileDB=null;choose('vp0')}}

