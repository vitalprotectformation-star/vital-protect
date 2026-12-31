import test from 'node:test'
import assert from 'node:assert/strict'
import {csv,period,matches,registry} from '../public/admin-data.mjs'
import {today} from '../public/model.mjs'

test('Échéances inclusives par jour civil, y compris au changement d’heure',()=>{
 const day='2026-03-01'
 for(const [date,status,days] of [
  ['2026-02-28','expired',-1],['2026-03-01','urgent',0],['2026-03-31','urgent',30],
  ['2026-04-01','soon',31],['2026-04-30','soon',60],['2026-05-01','valid',61]
 ]){
  assert.equal(period(date,day).key,status)
  assert.equal(period(date,day).days,days)
 }
 assert.equal(period(day,day).label,'Dernier jour')
})

test('Les stages suspendus et les désistements restent consultables hors des totaux publics',()=>{
 const after=n=>new Date(Date.parse(today())+n*86400000).toISOString().slice(0,10)
 const t={name:'Alix',id:'t',qualifications:{m1:after(32),m2:after(-1)}}
 const s={trainerId:'t',status:'published',module:'m1',date:after(3),time:'15:00',capacity:1}
 const q={type:'renewal',status:'pending',trainerId:'t'}
 const db={trainers:[t],requests:[q],stages:[{...s,id:'a'},{...s,id:'b',onHold:true},{...s,id:'c',module:'m2'}],
  registrations:[{stageId:'a',status:'confirmed'},{stageId:'a',status:'cancelled'},{stageId:'b',status:'confirmed'}]}
 const reg=registry(db)
 assert.equal(reg.registrations,1)
 assert.equal(reg.agenda.length,1)
 assert.equal(reg.agenda[0].status,'full')
 assert.equal(reg.agenda[0].participants.length,2)
 assert.deepEqual(reg.blocked.map(r=>r.status),['held','invalid'])
 assert.equal(reg.blocked[0].confirmed.length,1)
 assert.equal(reg.expired.length,1)
 assert.equal(reg.due.length,1)
 assert.equal(reg.due[0].request,q)
 assert.equal(reg.pending.length,1)
})

test('Recherche avec accents, mots dans le désordre, apostrophes et traits d’union',()=>{
 assert.ok(matches('d ardeche elodie','Élodie','Pont-d’Ardèche'))
 assert.equal(matches('lyon elodie','Élodie','Pont-d’Ardèche'),false)
})

test('CSV pour tableur, colonnes et retours à la ligne protégés, valeurs textuelles conservées',()=>{
 assert.equal(csv([['Nom','Ville'],['Élodie "A"','Lyon; France\n69']]),'\uFEFF"Nom";"Ville"\r\n"Élodie ""A""";"Lyon; France 69"\r\n')
 for(const cell of ['=1+1','+33600000000','-4','@a','  =a','07000','\t＝a']){
  assert.ok(csv([[cell]]).startsWith('\uFEFF"\''))
 }
})
