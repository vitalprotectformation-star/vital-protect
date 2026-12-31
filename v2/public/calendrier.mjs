// Export local et ponctuel. Aucune identité de participant dans le calendrier.
import {MODULES} from './model.mjs'

const paris=new Intl.DateTimeFormat('sv-SE',{
 timeZone:'Europe/Paris', year:'numeric', month:'2-digit', day:'2-digit',
 hour:'2-digit', minute:'2-digit', hourCycle:'h23'
})

function instant(date,time){
 const value=date+'T'+time
 const utc=Date.parse(value+'Z')
 if(!Number.isFinite(utc))return null
 // Une heure locale supprimée lors du changement de saison ne doit pas
 // décaler le rendez-vous sans avertir le participant.
 for(const h of [2,1]){
  const candidate=new Date(utc-h*3600000)
  if(paris.format(candidate).replace(' ','T')===value)return candidate
 }
 return null
}
const stamp=d=>d.toISOString().replaceAll('-','').replaceAll(':','').replace(/\.\d+Z$/,'Z')
const escapeValue=s=>String(s).replaceAll('\\','\\\\').replace(/\r\n|\n|\r/g,'\\n').replace(/[,;]/g,'\\$&')
function fold(line){
 let bytes=0,txt=''
 const encoder=new TextEncoder()
 for(const c of line){
  const n=encoder.encode(c).length
  if(bytes+n>75){txt+='\r\n ';bytes=1}
  txt+=c;bytes+=n
 }
 return txt
}
export function eventFile(stage,url){
 const module=MODULES.find(m=>m.id===stage?.module)
 if(!module||stage.status==='cancelled')return null
 const start=instant(stage.date,stage.time)
 if(!start)return null
 const end=new Date(start.getTime()+module.duration*3600000)
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Vital Protect//Stages//FR','CALSCALE:GREGORIAN',
  'BEGIN:VEVENT','UID:'+escapeValue(stage.id)+'@vital-protect.fr','DTSTAMP:'+stamp(new Date()),
  'DTSTART:'+stamp(start),'DTEND:'+stamp(end),'SUMMARY:'+escapeValue('Vital Protect · '+module.name),
  'LOCATION:'+escapeValue(stage.address+', '+stage.zip+' '+stage.city)]
 if(url&&url.startsWith('https://'))lines.push('URL:'+url)
 lines.push('END:VEVENT','END:VCALENDAR')
 return lines.map(fold).join('\r\n')+'\r\n'
}
export function downloadEvent(stage){
 const contents=eventFile(stage,new URL('#/stage/'+encodeURIComponent(stage.id),location.href).href)
 if(!contents)throw Error('Export indisponible pour cet horaire. Vérifiez la date avec l’organisateur.')
 const url=URL.createObjectURL(new Blob([contents],{type:'text/calendar;charset=utf-8'}))
 const a=document.createElement('a')
 a.href=url;a.download='Vital-Protect-'+stage.date+'.ics';document.body.appendChild(a);a.click();a.remove()
 setTimeout(()=>URL.revokeObjectURL(url),30000)
}
