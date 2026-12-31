import {MODULES,PRICES} from './model.mjs'
import {icon,money,modal,closeModal} from './ui.mjs'

const images=[
 ['visuel-mise-distance.webp','Pendant un stage, une participante s’exerce à maintenir une distance avec son partenaire.','Mise à distance'],
 ['vital-protect-slide-4.webp','Deux participants travaillent en binôme sous le regard du formateur.','Travail en binôme'],
 ['visuel-prevenir-proteger-agir.webp','Un intervenant présente les objectifs du module professionnel à une équipe.','En entreprise']
]
export const titles={m1:'Anticiper et désamorcer',m2:'Se dégager et s’éloigner',pro:'Gérer les tensions au travail'}
const illustrations=['vital-protect-slide-3.webp','vital-protect-slide-5.webp','visuel-prevenir-proteger-agir.webp']
const situations=[
 'Une personne hausse le ton et se rapproche. Comment poser une limite tout en gardant la possibilité de partir ?',
 'Dans un espace étroit, quelqu’un vous bloque le passage. Comment retrouver de la mobilité et une issue ?',
 'Un échange avec un usager s’envenime. Comment garder le dialogue et solliciter le relais d’un collègue ?'
]
const link=(url,txt,cls='text',ic='arrow')=>`<a href="#/${url}" class="btn ${cls}">${txt} ${icon(ic)}</a>`
const label=txt=>`<div class="eyebrow">${txt}</div>`
const blockTitle=(rubric,title,more='')=>`<div class="heading"><div>${label(rubric)}<h2>${title}</h2></div>${more}</div>`
const photo=(name,alt='',cls='')=>`<img loading="lazy" decoding="async" class="${cls}" src="images/${name}" alt="${alt}">`
const lecture=(id='')=>`<button class="btn" data-cmd="local" data-id="${id}">Demander un stage ${icon('arrow')}</button>`
const intro=`<section class="vp-hero" aria-labelledby="main-title">
 <div class="wrap"><div class="vp-intro">
 ${label('Stages & formation de formateurs')}
 <h1 id="main-title">La self-défense,<br><em>ça s’apprend.</em></h1>
 <p>Participez à un stage de 3 heures près de chez vous ou devenez formateur indépendant Vital Protect.</p>
 <div class="vp-actions">
 <a class="btn" href="#/stages">${icon('calendar')} Trouver un stage</a>
 ${link('devenir','Devenir formateur','secondary')}
 </div>
 </div></div>
 <div class="vp-gallery" role="region" aria-label="En images" aria-roledescription="carrousel">
 <div class="vp-shots">${images.map(([file,alt],i)=>`<img ${i?'loading="lazy" aria-hidden="true"':'fetchpriority="high"'} alt="${alt}" src="images/${file}">`).join('')}</div>
 <div class="vp-pager">
 <div class="vp-counter" aria-live="polite" aria-atomic="true"><span>01</span><i></i>03<span class="vp-sr"> · Mise à distance</span></div>
 <button type="button" aria-label="Image précédente" data-slide="-1">${icon('back')}</button><button type="button" aria-label="Image suivante" data-slide="1">${icon('arrow')}</button>
 </div></div>
 </section>`

export function gallery(root){
 const gallery=root.querySelector('.vp-gallery')
 const photos=[...gallery.querySelectorAll('img')]
 let index=0,position
 function slide(direction){
  index=(index+direction+photos.length)%photos.length
  photos.forEach((photo,i)=>photo.setAttribute('aria-hidden',i!==index?'true':'false'))
  gallery.querySelector('.vp-counter span').textContent='0'+(index+1)
  gallery.querySelector('.vp-sr').textContent=' · '+images[index][2]
 }
 gallery.querySelectorAll('button').forEach(button=>button.onclick=()=>slide(Number(button.dataset.slide)))
 gallery.addEventListener('keydown',e=>{if(['ArrowRight','ArrowLeft'].includes(e.key)){e.preventDefault();slide(e.key==='ArrowRight'?1:-1)}})
 gallery.addEventListener('touchstart',e=>{position=e.touches[0]},{passive:true})
 gallery.addEventListener('touchend',e=>{
  if(!position)return
  const dx=e.changedTouches[0].clientX-position.clientX,dy=e.changedTouches[0].clientY-position.clientY
  if(Math.abs(dx)>48&&Math.abs(dx)>Math.abs(dy)*1.5)slide(dx>0?-1:1)
  position=null
 },{passive:true})
}
export function programme(id){
 const m=MODULES.find(m=>m.id===id)
 if(!m)return
 const i=MODULES.indexOf(m)
 const d=modal(titles[id],`<div class="vp-module-content">${photo(illustrations[i])}
 <div class="row"><strong>${m.short}</strong> · ${m.audience} · ${m.duration} h</div>
 <p>${situations[i]}</p><h3>Au programme</h3>
 <ul>${m.objectives.map(o=>`<li>${o}</li>`).join('')}</ul>
 <div class="row">${link('stages/'+id,'Voir les dates','', 'calendar')}${id==='pro'?link('entreprises','Mon équipe','secondary'):`<button data-cmd="local" data-id="${id}" class="btn secondary">Demander un stage</button>`}</div></div>`)
 d.querySelectorAll('a').forEach(el=>el.onclick=closeModal)
}
export function modules(home=false){
 return `<section class="wrap vp-modules">
  ${blockTitle('Les modules Vital Protect','Quel stage choisir ?',home?link('methode','Découvrir la méthode'):'')}
  <div class="vp-tracks">${MODULES.map((m,i)=>`<button type="button" class="vp-track" data-cmd="programme" data-id="${m.id}" aria-haspopup="dialog">
  <span class="vp-cover">${photo(illustrations[i])}<span class="vp-index">${m.short}</span><span class="vp-duration">${icon('clock')} 3 h</span></span>
  <span class="vp-caption"><span>${m.audience}</span><strong>${titles[m.id]}</strong>
  <span class="vp-desc">${m.description}</span>
  <span class="vp-view">Voir le programme ${icon('arrow')}</span></span>
  </button>`).join('')}</div></section>`
}
function sectionDates(dates){
 return dates?`<section class="wrap vp-agenda">${blockTitle('L’agenda','Les prochains stages',link('stages','Tout l’agenda'))}${dates}</section>`:
 `<section class="wrap vp-town"><div class="vp-symbol">${icon('mapPin')}</div>
 <div><h2>Un stage dans votre ville ?</h2><p>Indiquez-nous le lieu et le module qui vous intéressent pour nous aider à organiser une prochaine date.</p></div>
 ${lecture()}</section>`
}
export function home(dates){
 return `${intro}${modules(true)}
 <section class="vp-join"><div class="wrap">
 ${photo('photo-test-reseau-formateur.jpg','Échange en groupe entre les formateurs du réseau.')}
 <div>${label('Formation de formateurs')}<h2>Enseignez la méthode<br>à votre compte.</h2>
 <p>Choisissez vos modules et apprenez à les animer. Une fois habilité, vous fixez vos tarifs, publiez vos dates et gérez vos inscriptions depuis votre espace personnel.</p>
 <div class="vp-facts"><div><strong>0 %</strong>de commission</div><div><strong>0 €</strong>de cotisation annuelle</div></div>
 ${link('devenir','Devenir formateur','')}<small>Formation initiale dès ${money(PRICES.training[1])}. Recyclage obligatoire tous les deux ans, ${money(PRICES.renewal)} pour tous vos modules.</small></div>
 </div></section>
 ${sectionDates(dates)}
 <section class="vp-network"><div class="wrap"><div>${label('Le réseau')}<h2>Rencontrez les formateurs</h2>
 <p>Sur la carte, retrouvez les intervenants par ville et par module. Vous pouvez les contacter pour un stage en groupe.</p>
 ${link('reseau','Voir la carte','text','mapPin')}</div><div>
 ${label('Entreprises')}<h2>Formez votre équipe</h2><p>Accueil, vente, service au public… Organisez une session de trois heures sur les tensions rencontrées au travail.</p>
 ${link('entreprises','Découvrir le module pro')}</div></div></section>`
}

const pillars=[
 ['Anticipation','Qu’est-ce qui pourrait faire monter la tension ?'],
 ['Observation','Quels changements remarquez-vous dans la voix, les gestes ou la distance ?'],
 ['Évitement','Comment interrompre l’échange et conserver une sortie ?'],
 ['Réaction','Que pouvez-vous dire ou faire pour retrouver de l’espace ?'],
 ['Après-situation','Une fois à l’abri, qui prévenir et à qui demander de l’aide ?']
]
const steps=[
 ['Comprendre','Le formateur présente la situation et l’objectif de l’exercice.'],
 ['Observer','Il joue la scène avec un partenaire et commente ses choix.'],
 ['Pratiquer','Vous essayez à votre rythme et le formateur vous guide.'],
 ['Débriefer','En groupe, vous revenez sur les difficultés et les choix possibles.']
]
function lead(tag,title,copy,file,action){
 return `<section class="vp-lead"><div class="wrap"><div>${label(tag)}<h1>${title}</h1><p>${copy}</p>${action}</div>${photo(file)}</div></section>`
}
export function method(){
 return lead('La méthode Vital Protect','Prévenir, éviter, <em>réagir.</em>','Une dispute dans un lieu public, un client qui s’emporte, une personne qui s’approche trop près… Les stages partent de situations concrètes pour vous aider à choisir comment réagir.','vital-protect-slide-5.webp',link('stages','Trouver un stage',''))+
 `<section class="wrap vp-practice"><div>${label('Les cinq piliers')}<h2>Lire une situation</h2><p>Dans chaque module, le formateur vous invite à vous poser cinq questions.</p></div>
 <ol>${pillars.map(([title,text],i)=>`<li><b>0${i+1}</b><div><h3>${title}</h3><p>${text}</p></div></li>`).join('')}</ol></section>
 <section class="vp-steps"><div class="wrap">${blockTitle('Sur le terrain','Trois heures de pratique guidée')}<ol>${steps.map(([title,text],i)=>`<li><span>0${i+1}</span><h3>${title}</h3><p>${text}</p></li>`).join('')}</ol></div></section>
 ${modules()}`
}
export function enterprise(){
 const action=`<button class="btn" data-cmd="enterprise">Organiser une session ${icon('arrow')}</button>`
 return lead('Entreprises · Module pro','Quand l’échange <em>se tend.</em>','Un client qui s’impatiente, un refus mal accepté ou une file d’attente sous tension. En trois heures, vos équipes s’exercent à réagir ensemble face à un comportement agressif.','visuel-prevenir-proteger-agir.webp',action)+
 `<section class="wrap vp-practice"><div>${label('Dans vos métiers')}<h2>De la situation au débriefing</h2><p>À partir des situations de votre équipe, le formateur suit le programme commun du module professionnel.</p>${link('stages/pro','Voir les stages ouverts')}</div>
 <ol>${[['Repérer les signes de tension','Observer le ton, les gestes et l’espace disponible avant de répondre.'],['Garder le dialogue','Mettre en pratique la reformulation et poser une limite claire dans un jeu de rôle.'],['Passer le relais','Définir avec ses collègues quand demander du renfort et comment sortir de l’échange.']].map(([title,text],i)=>`<li><b>0${i+1}</b><div><h3>${title}</h3><p>${text}</p></div></li>`).join('')}</ol></section>
 <section class="vp-steps"><div class="wrap"><div class="heading"><div>${label('Module de 3 heures')}<h2>Parlez-nous de votre équipe</h2></div>${action}</div><p>Indiquez votre secteur, votre ville, la taille du groupe et vos disponibilités. Votre demande sera transmise à l’équipe Vital Protect.</p></div></section>`
}
export function contactPage(){
 return `<section class="wrap section vp-contact"><div class="titleblock">${label('Contact')}<h1>Comment pouvons-nous vous aider ?</h1></div>
 <div class="vp-choices">
 ${[['mapPin','Je cherche un stage','Proposez une ville et un module pour une prochaine session.','local','Demander un stage'],['users','Je représente une entreprise','Précisez le contexte de travail et les besoins de votre équipe.','enterprise','Organiser une session'],['mail','J’ai une question','Écrivez à Vital Protect au sujet des formations, du réseau ou de votre compte.','contact','Envoyer un message']].map(([image,title,txt,cmd,cta])=>`<div class="card">${icon(image)}<h2>${title}</h2><p>${txt}</p><button class="btn text" data-cmd="${cmd}">${cta} ${icon('arrow')}</button></div>`).join('')}
 </div><div class="vp-town"><div><h2>Déjà inscrit à un stage ?</h2><p>Pour modifier ou annuler une inscription, contactez directement le formateur depuis la fiche du stage.</p></div>${link('stages','Retrouver un stage','secondary')}</div></section>`
}
