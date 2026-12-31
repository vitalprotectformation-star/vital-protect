import test from 'node:test'
import assert from 'node:assert/strict'
import {eventFile} from '../public/calendrier.mjs'
const stage={id:'essai',date:'2027-01-16',time:'14:30',address:'Salle, 5 rue des Tests',zip:'26200',city:'Montélimar',module:'m1',status:'published',email:'contact-prive@example.invalid'}
test('calendrier à l’heure de Paris en hiver et en été, trois heures sans données personnelles',()=>{
 const output=eventFile(stage,'https://exemple.invalid/#/stage/essai')
 assert.match(output,/DTSTART:20270116T133000Z/)
 assert.match(output,/DTEND:20270116T163000Z/)
 assert.match(output,/URL:https:\/\/exemple.invalid\/#\/stage\/essai/)
 assert(!output.includes(stage.email))
 const output2=eventFile({...stage,date:'2027-07-12',address:'É'.repeat(100)+'\r\nATTENDEE:intrus'},'file:///tmp/essai.html')
 assert.match(output2,/DTSTART:20270712T123000Z/)
 assert(!output2.includes('file:'))
 assert(!output2.includes('\nATTENDEE:'))
 assert(output2.split('\r\n').every(line=>Buffer.byteLength(line)<=75))
 assert.equal(eventFile({...stage,status:'cancelled'}),null)
})
