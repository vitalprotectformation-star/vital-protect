import {act,snapshot} from './model.mjs'
import {seed} from './seed.mjs'
// Mode choisi uniquement par la construction, jamais à partir d'une URL.
export const demo=true
const key='vp-reseau-maquette-2'
const guest={role:'guest'}
export let actor=guest, state, selected='vp0'
let volatileDB, local=true
try{selected=sessionStorage.getItem('vp-trainer')||selected;localStorage.getItem(key)}catch{local=false}
function read(){
 if(!local)return volatileDB??=seed()
 const raw=localStorage.getItem(key)
 if(raw)return JSON.parse(raw)
 let s=seed();localStorage.setItem(key,JSON.stringify(s));return s
}
async function remote(action){
 const res=await fetch('/api/reseau',{method:action?'POST':'GET',credentials:'same-origin',cache:'no-store',...(action?{body:JSON.stringify(action),headers:{'content-type':'application/json'}}:{})})
 const data=await res.json().catch(()=>({}))
 if(!res.ok||!data.state||!data.actor)throw new Error(data.error||'Le service est momentanément indisponible.')
 actor=data.actor;state=data.state;return {id:data.id}
}
export function choose(id){if(!demo)return;selected=id;try{sessionStorage.setItem('vp-trainer',id)}catch{}}
export async function refresh(page){
 if(!demo)return remote()
 const db=read()
 actor=page==='admin'?{role:'admin'}:page==='espace'?{role:'trainer',trainerId:selected}:guest
 state=snapshot(db,actor)
}
export async function run(action){
 if(!demo)return remote(action)
 const apply=()=>{
  const db=structuredClone(read()),result=act(db,action,actor)
  if(local)localStorage.setItem(key,JSON.stringify(db));else volatileDB=db
  state=snapshot(db,actor);return result
 }
 return navigator.locks?navigator.locks.request(key,apply):apply()
}
export function reset(){if(demo){if(local)localStorage.removeItem(key);volatileDB=null;choose('vp0')}}

