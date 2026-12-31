import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID,randomBytes,createHash} from 'node:crypto'
import handler from '../../api/reseau.mjs'
import {activate,provision} from './invitations.mjs'
import {supabase} from './supabase.mjs'
import {act,snapshot} from '../public/model.mjs'

const email='inscription@example.invalid',password=randomUUID()
const token=randomBytes(32).toString('base64url'),digest=s=>createHash('sha256').update(s).digest('hex')
const action={type:'activate',token,email,password}
const admin=randomUUID(),guest={role:'guest'}
const params={pilot:true,base:'https://test.invalid',publishable:'public',secret:'private',invitationHost:'test.invalid'}

function application(){
 const state={requests:[],trainers:[],stages:[],registrations:[]}
 const {id}=act(state,{type:'request',request:{type:'training',name:'Camille Test',email,modules:['m1']}},guest)
 const actor={role:'admin'}
 act(state,{type:'review',decision:'accepted',id,note:'À rappeler'},actor)
 return {state,actor,revision:'4'}
}

test('Création et remplacement du lien, durée limitée, masquage et concurrence',async()=>{
 const row=application(),q=row.state.requests[0]
 const mock={invitationOrigin:'https://preview.invalid',accept:async()=>true,read:async()=>row}
 const start=Date.now()
 const {invitation}=await provision(mock,admin,row,q,null)
 assert.equal(invitation.origin,'https://preview.invalid')
 assert.match(invitation.token,/^[A-Za-z0-9_-]{43}$/)
 assert.equal(digest(invitation.token),q.inviteHash)
 assert(!JSON.stringify(row).includes(invitation.token))
 const ttl=Date.parse(q.inviteExpiresAt)-start
 assert.ok(ttl>=604800000&&ttl<604805000)
 const expectedUpdatedAt=q.updatedAt
 const b=await provision(mock,admin,row,q,{expectedUpdatedAt})
 assert.notEqual(b.invitation.token,invitation.token)
 assert.equal(digest(b.invitation.token),q.inviteHash)
 await assert.rejects(provision(mock,admin,row,q,{expectedUpdatedAt}),{status:409})
 await assert.rejects(provision(mock,admin,{...row,actor:guest},q,null),{status:422})
 assert.equal(row.state.trainers.length,1)
 for(const actor of [guest,row.actor]){
  const visible=JSON.stringify(snapshot(row.state,actor))
  assert(!visible.includes(q.inviteHash)&&!visible.includes(b.invitation.token))
 }
})

test('Un compte confirmé ne reçoit aucun lien, un refus de révision ne divulgue rien',async()=>{
 const row=application(),q=row.state.requests[0]
 assert.equal(await provision({accept:async()=>false},admin,row,q,null),null)
 const linked=structuredClone(row)
 linked.state.requests[0].accountStatus='linked'
 delete linked.state.requests[0].inviteHash
 const result=await provision({accept:async()=>true,read:async()=>linked},admin,row,q,null)
 assert.equal(result.invitation,undefined)
})

test('Aucune modification de compte existant et aucun appel Auth avec un lien incorrect',async()=>{
 let calls=0
 const mock={signupStatus:async(hash,address)=>{assert.equal(hash,digest(token));assert.equal(address,email);calls++;return 'existing'}}
 for(const values of [{token:'x'},{email:''},{password:'court'},{password:'é'.repeat(37)},{password:null}]){
  await assert.rejects(activate(mock,{...action,...values}),{status:422})
 }
 assert.equal(calls,0)
 assert.deepEqual(await activate(mock,{...action,email:email.toUpperCase()}),{activation:'existing'})
 assert.equal(calls,1)
 await assert.rejects(activate({signupStatus:async()=>'invalid'},action),{status:422})
 await assert.rejects(activate({signupStatus:async()=>'busy'},action),{status:429})
})

test('Inscription invitée, séparation des accès serveur, aucune session automatique',async t=>{
 const db=supabase(params)
 const calls=[]
 let immediate=false
 t.mock.method(globalThis,'fetch',async(url,opts)=>{
  const u=new URL(url)
  calls.push(u.pathname)
  assert.equal(u.origin,params.base)
  assert.equal(opts.redirect,'error')
  assert(!url.includes(token)&&!url.includes(password))
  if(u.pathname.endsWith('/vp_v2_signup_status')){
   assert.equal(opts.headers.apikey,params.secret)
   assert.deepEqual(JSON.parse(opts.body),{p_hash:digest(token),p_email:email})
   return Response.json('new')
  }
  assert.equal(opts.headers.apikey,params.publishable)
  if(u.pathname.endsWith('/logout')){
   assert.equal(u.search,'?scope=local')
   return new Response(null,{status:204})
  }
  assert.equal(u.pathname,'/auth/v1/signup')
  assert.deepEqual(JSON.parse(opts.body),{email,password})
  assert.equal(u.searchParams.get('redirect_to'),'https://test.invalid/?confirmation=1')
  return Response.json(immediate?{access_token:'test.session.local',refresh_token:'invisible'}:{id:randomUUID()})
 })
 assert.deepEqual(await activate(db,action),{activation:'confirm'})
 immediate=true
 assert.deepEqual(await activate(db,action),{activation:'ready'})
 assert.equal(calls.length,5)
 assert.equal(calls.at(-1),'/auth/v1/logout')
})

test('Rattachement Auth uniquement à la connexion avec identité vérifiée par le serveur',async t=>{
 const db=supabase(params),uid=randomUUID(),trainerId=randomUUID(),state=application().state
 let linked=false
 t.mock.method(globalThis,'fetch',async(url,opts)=>{
  assert.deepEqual(JSON.parse(opts.body),{p_user:uid})
  if(url.endsWith('/vp_v2_activate_trainer')){linked=true;return Response.json('linked')}
  assert(url.endsWith('/vp_v2_read'))
  return Response.json({state:linked?state:null,actor:linked?{role:'trainer',trainerId}:null,revision:'9'})
 })
 await assert.rejects(db.read(uid),{status:403})
 assert.equal(linked,false)
 assert.deepEqual((await db.read(uid,true)).actor,{role:'trainer',trainerId})
})

test('L’API refuse la création sans autorisation et ne renvoie le lien qu’à l’administrateur',async t=>{
 const prev={...process.env}
 const host='private.vercel.app',env={VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'v2-reseau-independant',
  VERCEL_PROJECT_ID:'prj_DUAmyhw9dCGiuCwwZhA9sSM1gYg8',VERCEL_URL:host,VERCEL_BRANCH_URL:'stable.vercel.app',
  SUPABASE_URL:'https://zsraqxzneghkzaozzuci.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'server.test.local',
  VP_V2_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_factice',VP_V2_ENABLED:'1'}
 Object.assign(process.env,env)
 t.after(()=>{for(const key of Object.keys(env)){if(key in prev)process.env[key]=prev[key];else delete process.env[key]}})
 const state={requests:[],stages:[],trainers:[],registrations:[]}
 const {id}=act(state,{type:'request',request:{type:'training',name:'Sam Test',email,modules:['m2']}},guest)
 const row={state,revision:'4'}
 let writes=0
 t.mock.method(globalThis,'fetch',async(url,opts)=>{
  if(url.endsWith('/user'))return Response.json({id:admin,email_confirmed_at:'2025-01-01'})
  const values=JSON.parse(opts.body)
  if(url.endsWith('/vp_v2_read'))return Response.json({...row,actor:values.p_user?{role:'admin'}:guest})
  assert(url.endsWith('/vp_v2_accept_trainer'))
  assert.equal(values.p_admin,admin)
  assert.equal(values.p_request,id)
  writes++
  row.state=values.p_state
  return Response.json('saved')
 })
 async function send(body,auth){
  const res={setHeader(){},end(s){this.json=JSON.parse(s)}}
  await handler({body,method:body?'POST':'GET',headers:{host,origin:'https://'+host,'content-type':'application/json',
   cookie:auth?'__Host-vp-v2=local.test.auth':''}},res)
  return res
 }
 const review={type:'review',id,decision:'accepted',expected:'pending'}
 assert.equal((await send(review,false)).statusCode,401)
 assert.equal((await send({type:'invite',id},false)).statusCode,401)
 assert.equal(writes,0)
 const r=await send(review,true)
 assert.equal(r.statusCode,200)
 assert.equal(r.json.invitation.origin,'https://stable.vercel.app')
 const hash=row.state.requests[0].inviteHash
 assert.equal(digest(r.json.invitation.token),hash)
 assert(!JSON.stringify(r.json).includes(hash))
 assert.equal(writes,1)
 assert.equal((await send(review,true)).statusCode,422)
 assert.equal(writes,1)
 const later=await send(null,true)
 assert(!later.json.invitation&&!JSON.stringify(later.json).includes(hash))
 assert.equal((await send(null,false)).json.state.trainers.length,0)
})
