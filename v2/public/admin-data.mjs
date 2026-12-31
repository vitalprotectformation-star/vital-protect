// Calculs communs au tableau de bord, aux filtres et aux exports administrateur.
import {MODULES,eligible,upcoming,visibleStage,today} from './model.mjs'

export const types={training:'Candidature',renewal:'Recyclage',local:'Stage demandé',enterprise:'Entreprise',contact:'Message'}
export const decisions={pending:'À traiter',reviewing:'En cours',accepted:'Retenue',declined:'Refusée',processed:'Traitée',renewed:'Recyclage validé'}
export const decision=q=>q.renewedAt?'renewed':(q.decision||q.status)
export const norm=s=>String(s??'').trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[-’']/g,' ').replace(/\s+/g,' ')
export const matches=(query,...values)=>{const index=norm(values.join(' '));return norm(query).split(' ').every(w=>index.includes(w))}
export const short=id=>MODULES.find(m=>m.id===id)?.short||''
export const shortDay=d=>d?new Date(d+'T12:00Z').toLocaleDateString('fr-FR',{timeZone:'Europe/Paris',day:'2-digit',month:'short',year:'numeric'}):'—'
export const localTime=d=>d?new Date(d).toLocaleString('fr-FR',{timeZone:'Europe/Paris',day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}):''
export const coverage={expired:'Expirée',urgent:'Sous 30 jours',soon:'31 à 60 jours',valid:'Valide'}
export const publication={published:'Ouvert',full:'Complet',held:'Suspendu',invalid:'Non couvert',draft:'Brouillon',past:'Passé',cancelled:'Annulé'}
export const profileState={waiting:'À activer',active:'Dans l’annuaire',hidden:'Fiche masquée',incomplete:'À compléter',unqualified:'Sans habilitation active',held:'Suspendu'}
export function period(until,day=today()){
 const days=Math.round((Date.parse(until)-Date.parse(day))/86400000)
 const key=days<0?'expired':days<=30?'urgent':days<=60?'soon':'valid'
 const label=days<0?'Expirée':days===0?'Dernier jour':days===1?'Demain':days<=60?'Dans '+days+' jours':'Valide'
 return {key,label,days}
}
export function registry(db){
 const day=today(),people=new Map(db.trainers.map(t=>[t.id,t]))
 const requests=db.requests.slice().reverse().sort((a,b)=>(b.createdAt||'').localeCompare(a.createdAt||''))
 const pending=requests.filter(r=>r.status==='pending')
 const renewals=new Map(pending.filter(q=>q.type==='renewal').map(q=>[q.trainerId,q]))
 const grouped=new Map()
 for(const r of db.registrations){
  if(!grouped.has(r.stageId))grouped.set(r.stageId,[])
  grouped.get(r.stageId).push(r)
 }
 const events=db.stages.map(s=>{
  const t=people.get(s.trainerId),participants=grouped.get(s.id)||[]
  const confirmed=participants.filter(r=>r.status==='confirmed')
  const future=upcoming(s),live=visibleStage(db,s)
  const status=s.status==='cancelled'?'cancelled':s.status==='draft'?'draft':!future?'past':
   s.onHold||t?.onHold?'held':!live?'invalid':s.status==='full'||confirmed.length>=s.capacity?'full':'published'
  return {s,t,participants,confirmed,status,future,live}
 }).sort((a,b)=>(a.s.date+a.s.time).localeCompare(b.s.date+b.s.time))
 const agenda=events.filter(row=>['published','full'].includes(row.status))
 const blocked=events.filter(row=>['held','invalid'].includes(row.status))
 const members=[...people.values()].sort((a,b)=>a.name.localeCompare(b.name,'fr')).map(t=>{
  const active=MODULES.filter(m=>eligible(t,m.id,day))
  const status=t.pendingActivation?'waiting':t.onHold?'held':!(t.city&&t.zip&&t.email)?'incomplete':!active.length?'unqualified':t.visible?'active':'hidden'
  return {t,active,status,stages:agenda.filter(e=>e.t===t).length}
 })
 const qualifications=members.flatMap(({t})=>MODULES.filter(m=>t.qualifications[m.id]).map(m=>{
  const until=t.qualifications[m.id]
  return {t,m,until,...period(until,day),request:renewals.get(t.id)}
 })).sort((a,b)=>a.days-b.days||a.t.name.localeCompare(b.t.name,'fr'))
 const due=qualifications.filter(q=>q.days>=0&&q.days<=60)
 const expired=qualifications.filter(q=>q.days<0)
 return {requests,pending,renewals,events,agenda,blocked,members,qualifications,due,expired,
  registrations:agenda.reduce((sum,e)=>sum+e.confirmed.length,0)}
}
// CSV Excel français, téléchargé localement à la demande. Les contenus
// commençant par une formule doivent rester du texte à l’ouverture.
export function csv(rows){
 const quote=value=>{
  let txt=String(value??'').replace(/[\x00-\x1f\x7f]+/g,' ')
  if(/^[\s\u200b]*[=+@\-＝＋＠－]/u.test(txt)||/^0\d/.test(txt))txt="'"+txt
  return '"'+txt.replaceAll('"','""')+'"'
 }
 return '\uFEFF'+rows.map(row=>row.map(quote).join(';')).join('\r\n')+'\r\n'
}
export function exportList(section,rows){
 const file=URL.createObjectURL(new Blob([csv(rows)],{type:'text/csv;charset=utf-8'}))
 const a=document.createElement('a')
 a.href=file;a.download='Vital-Protect-'+section+'-'+today()+'.csv'
 document.body.appendChild(a);a.click();a.remove()
 setTimeout(()=>URL.revokeObjectURL(file),30000)
}
