import {createHash,randomBytes} from 'node:crypto'
import {HttpError} from './supabase.mjs'

const fingerprint=value=>createHash('sha256').update(value,'utf8').digest('hex')
const invalid='Lien expiré ou adresse différente de celle de la candidature. Vérifiez votre adresse ou demandez un nouveau lien.'
const duration=7*24*60*60*1000

// L'invitation ne permet pas de se connecter. Elle ouvre uniquement
// l'inscription à l'adresse décidée par l'administrateur.
export async function activate(db,action){
 const {token,password}=action
 const email=typeof action.email==='string'?action.email.trim().toLowerCase():''
 if(typeof token!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(token)||email.length>180||!/^\S+@[^\s@]+\.[^\s@]+$/.test(email))
  throw new HttpError(422,invalid)
 if(typeof password!=='string'||Array.from(password).length<12||Buffer.byteLength(password,'utf8')>72||password.includes('\0'))
  throw new HttpError(422,'Choisissez un mot de passe de 12 caractères minimum et de 72 octets maximum.')
 const status=await db.signupStatus(fingerprint(token),email)
 if(status==='busy')throw new HttpError(429,'Une demande vient d’être reçue. Patientez 90 secondes avant de réessayer.')
 if(status==='existing')return {activation:'existing'}
 if(status!=='new')throw new HttpError(422,invalid)
 return {activation:await db.signup(email,password)}
}

export async function provision(db,userId,row,q,renew){
 if(row.actor.role!=='admin'||q?.type!=='training'||q.decision!=='accepted'||q.accountStatus!=='waiting')
  throw new HttpError(422,'Cette candidature n’attend pas d’activation.')
 if(renew){
  if(renew.expectedUpdatedAt!==q.updatedAt)throw new HttpError(409,'Le dossier a changé. Actualisez la page.')
  q.updatedAt=new Date(Math.max(Date.now(),Date.parse(q.updatedAt)+1)).toISOString()
  q.history=[...(q.history||[]).slice(-49),{at:q.updatedAt,label:'Nouveau lien d’activation demandé'}]
 }
 const token=randomBytes(32).toString('base64url')
 const digest=fingerprint(token)
 q.inviteHash=digest
 q.inviteExpiresAt=new Date(Date.now()+duration).toISOString()
 delete q.inviteAttemptAt
 if(!await db.accept(userId,row,q.id))return null
 const next=await db.read(userId)
 const result=next.state.requests.find(r=>r.id===q.id)
 if(next.actor.role!=='admin'||!result||result.accountStatus!=='linked'&&result.inviteHash!==digest)
  throw new HttpError(409,'La fiche a changé. Actualisez le suivi de la candidature.')
 return {row:next,invitation:result.accountStatus==='linked'?undefined:{token,origin:db.invitationOrigin,expiresAt:result.inviteExpiresAt,email:result.email}}
}
