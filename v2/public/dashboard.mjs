import { MODULES, today, eligible, remaining, upcoming, PRICES, visibleStage, paymentAllowsCancellation, paymentLabel, canSyncPayment,
  sessionRemaining, sessionCompatible, sessionPrice, sessionStarted, sessionEnded } from './model.mjs';
import { esc, dateFr, money, icon, share, toast, modal, closeModal } from './ui.mjs';

const pages = {accueil:'Vue d’ensemble', stages:'Mes stages', inscriptions:'Inscriptions', modules:'Mes habilitations', profil:'Mon profil'};
const h = value => esc(String(value ?? ''));
const currentModule = id => MODULES.find(m=>m.id===id);
const link = (href,label,style='secondary small') => `<a class="btn ${style}" href="#/${href}">${label}</a>`;
const button = (action,label,id='',style='secondary small') =>
  `<button type="button" class="btn ${style}" data-task="${action}" data-id="${h(id)}">${label}</button>`;
const field = (name,label,value,attrs='',wide=false) => `<label class="field${wide?' wide':''}">${label}<input name="${name}" value="${h(value)}" ${attrs}></label>`;
const info = message => `<p class="d-hint">${message}</p>`;
const empty = text => `<p class="d-empty">${text}</p>`;
const errorBox = '<p class="d-error wide" role="alert"></p>';
const byDate = (a,b) => (a.date+a.time).localeCompare(b.date+b.time);
const status = (text,tone='') => `<span class="d-badge ${tone}">${h(text)}</span>`;
const av = (photo,name) => photo ? `<img class="d-avatar" src="${h(photo)}" alt="">` :
  `<span class="d-avatar">${h((name||'').trim().split(/\s+/).slice(0,2).map(p=>p.charAt(0)).join(''))||icon('user')}</span>`;
const stageDate = d => new Date(d+'T12:00:00Z').toLocaleDateString('fr-FR',{month:'short',timeZone:'Europe/Paris'});
const fileDate = d => d?.split('-').reverse().join('/') || '—';
const office = 'espace/';
const sessions = office+'stages';
const qualifications = office+'modules';
const profilePath = office+'profil';

const courseName = s=>s.type==='renewal'?'Recyclage':'Formation de formateur';
const courseTime = s=>s.date===s.endDate
  ? `${dateFr(s.date)} de ${s.time} à ${s.endTime}`.replace(/^./,c=>c.toUpperCase())
  : `Du ${dateFr(s.date)} à ${s.time} au ${dateFr(s.endDate)} à ${s.endTime}`;
const coursePlace = s=>[s.address, s.zip+' '+s.city].join(' · ');
const courseConfirmed = s=>s.status!=='cancelled'&&s.myBooking?.status==='confirmed';
const canWithdraw = s=>courseConfirmed(s)&&!sessionStarted(s)&&paymentAllowsCancellation(s.myBooking);
const payable = s=>courseConfirmed(s)&&['published','closed'].includes(s.status)&&
  ['training','renewal'].includes(s.type)&&Number.isFinite(s.myBooking.price)&&s.myBooking.price>0;
const validAmount = b=>b.price>=0.5&&b.price<=100000;
const resumePayment = b=>['creating','open'].includes(b.payment?.status);
const canCheckout = (s,mode)=>payable(s)&&validAmount(s.myBooking)&&!sessionStarted(s)&&['demo','test'].includes(mode)&&
  (paymentAllowsCancellation(s.myBooking)||resumePayment(s.myBooking));
function checkoutDestination(url){
  if(typeof url!=='string'||!url.startsWith('https://checkout.stripe.com/')||
    new URL(url).origin!=='https://checkout.stripe.com')throw Error('Adresse de paiement invalide. Contactez Vital Protect.');
  return url;
}
const courseAvailable = s=>s.status==='published'&&!sessionStarted(s)&&sessionRemaining(s)>0;
const seats = s=>sessionRemaining(s)===1?'1 place disponible':sessionRemaining(s)+' places disponibles';

function profileIssues(t) {
  const issues=[];
  if((t.name||'').trim().length<2)issues.push('nom public');
  if(!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test((t.email||'').trim()))issues.push('e-mail professionnel');
  const phone=(t.phone||'').trim();
  if(phone&&(!/^[+\d.() \-]+$/.test(phone)||phone.replace(/\D/g,'').length<8))issues.push('téléphone professionnel');
  if(!(t.city||'').trim())issues.push('ville');
  if(!/^\d{5}$/.test(String(t.zip??'').trim()))issues.push('code postal');
  return issues;
}

// Two calendar dates in Paris, compared at UTC midnight to ignore clock changes.
function deadline(expiry,date) {
  const days=(Date.parse(expiry)-Date.parse(date))/86400000;
  const shortDate=fileDate(expiry);
  if(days<0)return {days,tone:'red',label:'Expirée le '+shortDate};
  if(days>60)return {days,tone:'green',label:'Valide jusqu’au '+shortDate};
  const time=days===0?'aujourd’hui':days===1?'demain':'dans '+days+' jours';
  return {days,tone:days<=30?'amber':'blue',label:'Expire '+time+' · '+shortDate};
}
const lessons = {
  m1:['Identifier les signes de tension dans une situation du quotidien.','Illustrer la différence entre un échange serein et une limite qui doit être posée.','Par deux, travailler la communication et la distance avec un scénario simple.','Qu’est-ce qui a permis de reconnaître la tension plus tôt ?'],
  m2:['Identifier les contraintes de déplacement dans un espace partagé.','Faire observer la posture et les possibilités de retrait dans une situation simulée.','Faire varier un seul paramètre du scénario à la fois, puis inverser les rôles.','À quel moment la personne a-t-elle retrouvé une marge de décision ?'],
  pro:['Partir d’une situation de travail décrite par le groupe, en préservant l’anonymat.','Montrer une reformulation calme et un passage de relais à un collègue.','Faire jouer les rôles d’agent, d’interlocuteur et d’observateur, puis les alterner.','Quelles formulations ont facilité l’apaisement ? Quel relais existe dans l’équipe ?']
};

export function dashboard(root, {state,trainer:t,run,render,route}) {
  const page = Object.hasOwn(pages,route[1]) ? route[1] : 'accueil';
  const date = today();
  const owned = state.stages.filter(s=>s.trainerId===t.id).sort(byDate);
  const known = MODULES.filter(m=>t.qualifications?.[m.id]);
  const active = known.filter(m=>eligible(t,m.id,date));
  const issues = profileIssues(t);
  const complete = !issues.length;
  const suspended = t.onHold===true;
  const held = s=>suspended||s?.onHold===true;
  const listed = complete&&!suspended&&t.visible&&active.length>0;
  const contactTeam = link('contact','Contacter Vital Protect');
  const deadlines = known.map(m=>({module:m,...deadline(t.qualifications[m.id],date)}))
    .filter(d=>d.days<=60).sort((a,b)=>a.days-b.days);
  const pending = state.requests.find(r=>r.type==='renewal' && r.trainerId===t.id && r.status==='pending');
  const courses = (state.sessions||[]).slice().sort(byDate);
  const mode=state.paymentMode;
  const moduleIds = known.map(m=>m.id);
  const options = courses.filter(s=>courseAvailable(s)&&sessionCompatible(s,'renewal',moduleIds));
  const related = courses.filter(s=>pending&&s.type==='renewal'&&s.myBooking?.requestId===pending.id);
  const reserved = related.find(courseConfirmed);
  // La date souhaitée peut être remplacée lors de la confirmation du dossier.
  const wished = !related.length&&pending?.sessionId ? courses.find(s=>s.id===pending.sessionId&&s.type==='renewal') : null;
  const selectedRenewal = reserved || (wished&&courseAvailable(wished)?wished:null);
  const renewalPrice = selectedRenewal?.myBooking?.price ?? (selectedRenewal?sessionPrice(selectedRenewal,moduleIds):PRICES.renewal);
  const live = s => ['published','full'].includes(s.status);
  const future = owned.filter(s=>live(s)&&upcoming(s));
  const drafts = owned.filter(s=>s.status==='draft');
  const old = owned.filter(s=>s.status==='cancelled'||(live(s)&&!upcoming(s))).reverse();
  const roster = id=>state.registrations.filter(r=>r.stageId===id);
  const count = id=>roster(id).filter(r=>r.status==='confirmed').length;
  const creation = button('stage',icon('plus')+(suspended?'Créer un brouillon':'Créer un stage'),'','');
  const lookup = id=>owned.find(s=>s.id===id);
  const heading = (name,side='') => `<div class="d-head"><h2>${h(name)}</h2>${side}</div>`;
  const renewal = pending ? reserved
    ? status(sessionEnded(reserved)?'Session terminée':sessionStarted(reserved)?'Session en cours':'Inscription confirmée','green')
    : status('Demande envoyée','blue') : known.length ? button('renew','Demander un recyclage','','dark small') : link('devenir','Découvrir les formations');
  const pendingText = 'Vos échéances restent inchangées jusqu’à validation du recyclage par Vital Protect.';
  function paymentInfo(s){
    const b=s.myBooking;
    if(!payable(s)||(!b.payment&&(!mode||sessionStarted(s))))return '';
    const locked=!paymentAllowsCancellation(b)&&!sessionStarted(s);
    const tone=b.payment?.status==='paid'?'green':['review','failed'].includes(b.payment?.status)?'red':'blue';
    const action=resumePayment(b)?'Reprendre le paiement test':mode==='demo'?'Simuler le paiement':'Tester le paiement';
    return `<div class="d-payment">
      <div class="row">${status((mode==='demo'?'Simulation':'Paiement test')+' · '+paymentLabel(b),tone)}
        ${canCheckout(s,mode)?button('checkout',action,s.id,'dark small'):''}
        ${canSyncPayment(b,mode)?button('syncPayment','Vérifier le paiement',s.id):''}</div>
      ${mode==='unavailable'?'<p>Le paiement test est indisponible.</p>':!validAmount(b)?'<p>Ce tarif ne permet pas le paiement test par carte.</p>':''}
      ${locked?'<p>Ce paiement test bloque le désistement en ligne. '+link('contact','Contacter Vital Protect','text')+'</p>':''}
    </div>`;
  }
  function courseItem(s) {
    // Une nouvelle demande peut viser une date déjà abandonnée sur un ancien dossier.
    const b=s===wished&&s.myBooking?.status==='cancelled'?null:s.myBooking;
    const started=sessionStarted(s), ended=sessionEnded(s);
    const withdrawn=b?.status==='cancelled', cancelled=s.status==='cancelled';
    const label=cancelled?status('Session annulée','red'):withdrawn?status('Désistement enregistré'):
      !b?courseAvailable(s)?status('Date demandée','amber'):status('Date indisponible','red'):
        ended?status('Session terminée'):started?status('Session en cours','blue'):status('Inscription confirmée','green');
    const attendance=b&&!cancelled&&started&&(b.attendance||!withdrawn)?(b.attendance==='present'?status('Présence confirmée','green'):
      b.attendance==='absent'?status('Absence enregistrée','red'):status('Présence à confirmer','amber')):'';
    const modules=(b?.modules||pending?.modules||[]).map(id=>currentModule(id)?.short).filter(Boolean);
    const price=b?.price??sessionPrice(s,moduleIds);
    const changed=!b&&pending?.requestedPrice!=null&&price!==pending.requestedPrice;
    return `<article class="d-course" data-course="${h(s.id)}">
      <div class="d-stamp"><b>${h(s.date.slice(-2))}</b>${stageDate(s.date)}<small>${h(s.date.slice(0,4))}</small></div>
      <div class="d-course-body">
        <div class="row"><h3>${courseName(s)} · ${h(s.city)}</h3>${label}${attendance}</div>
        <p>${icon('clock')}${h(courseTime(s))}</p>
        <p>${icon('mapPin')}${h(coursePlace(s))}</p>
        <p><b>${money(price)}</b>${modules.length?' · '+h(modules.join(' · ')):''}</p>
        ${changed?`<p>Lors de votre demande, la session coûtait ${money(pending.requestedPrice)}.</p>`:''}
        ${!b&&courseAvailable(s)?'<p>Votre place sera réservée après confirmation de l’équipe.</p>':''}
        ${s.notes&&!ended&&!cancelled&&!withdrawn?`<details><summary>Informations pratiques</summary><p>${h(s.notes)}</p></details>`:''}
        ${paymentInfo(s)}
      </div>
      ${canWithdraw(s)?button('cancelBooking','Me désister',s.id):''}</article>`;
  }
  function courseList(){
    const mine=courses.filter(s=>s.myBooking||s===wished);
    const archived=s=>sessionEnded(s)||s.status==='cancelled'||(s!==wished&&s.myBooking?.status==='cancelled');
    const next=mine.filter(s=>!archived(s));
    const past=mine.filter(archived).reverse();
    const needDate=pending&&!reserved&&(related.length||pending.sessionId&&(!wished||!courseAvailable(wished)));
    const noDate=pending&&!reserved&&!pending.sessionId&&!related.length;
    const discovery=page==='accueil'&&known.length&&!pending&&!deadlines.length&&options.length;
    if(!mine.length&&!discovery&&(!pending||!courses.length&&!pending.sessionId))return '';
    const history=page==='accueil'&&past.length>1;
    return `<section class="card d-courses" aria-labelledby="d-courses-title">
      <h2 id="d-courses-title">${icon('calendar')} Mes formations Vital Protect</h2>
      ${next.map(courseItem).join('')}
      ${noDate?`<div class="d-course-next"><div><h3>Recyclage</h3><p>Votre demande est en cours de traitement. Aucune date n’a encore été fixée.</p></div>${status('Demande envoyée','blue')}</div>`:''}
      ${needDate?`<div class="d-course-next"><p>Votre demande de recyclage reste ouverte. Contactez Vital Protect pour convenir d’une nouvelle date.</p>${contactTeam}</div>`:''}
      ${discovery?`<div class="d-course-next"><div><h3>Prochain recyclage à ${h(options[0].city)}</h3>
        <p>${h(courseTime(options[0]))} · ${money(sessionPrice(options[0],moduleIds))}</p></div>${renewal}</div>`:''}
      ${history?`<details class="d-course-history"><summary>Sessions passées et annulées (${past.length})</summary>${past.map(courseItem).join('')}</details>`:past.map(courseItem).join('')}
      ${next.some(canWithdraw)?'<p class="d-course-help">Pour changer de date, '+link('contact','contactez Vital Protect','text')+'.</p>':''}
    </section>`;
  }
  function notice(){
    const n=owned.filter(s=>s.onHold===true&&s.status!=='cancelled'&&(upcoming(s)||s.status==='draft')).length;
    if(!suspended&&(!n||!['accueil','stages'].includes(page)))return '';
    const title=suspended?'Publications suspendues':n===1?'Publication suspendue pour un stage':`Publication suspendue pour ${n} stages`;
    const text=suspended?'Votre fiche et vos stages sont masqués. Les nouvelles inscriptions sont fermées.':
      n===1?'Le stage signalé dans « Mes stages » est masqué et fermé aux nouvelles inscriptions.':
        'Les stages signalés dans « Mes stages » sont masqués et fermés aux nouvelles inscriptions.';
    return `<aside class="d-setup d-hold" aria-labelledby="d-hold-title">
      <div><h2 id="d-hold-title">${title}</h2><p>${text} Vos brouillons et vos listes d’inscrits restent accessibles.</p></div>
      ${contactTeam}</aside>`;
  }
  function setup() {
    if(complete)return '';
    const fields=new Intl.ListFormat('fr').format(issues.map(label=>'« '+label+' »'));
    return `<aside class="d-setup" aria-labelledby="d-setup-title">
      <div><h2 id="d-setup-title">${page==='profil'?'Compléter mon profil':'Profil professionnel incomplet'}</h2>
      <p>Vérifiez ${issues.length>1?'les champs':'le champ'} ${h(fields)} avant de publier un stage.</p>
      <p>Vous pouvez déjà préparer vos stages en brouillon.</p></div>
      ${page==='profil'?'':link(profilePath,'Compléter mon profil '+icon('arrow'),'small')}</aside>`;
  }
  function reminders() {
    if(!deadlines.length)return '';
    return `<aside class="card d-deadlines" aria-labelledby="d-due-title">
      <div><h2 id="d-due-title">${icon('clock')} Échéances des habilitations</h2>
      <ul>${deadlines.map(d=>`<li><strong>${h(d.module.short)}</strong>
        ${status(d.label,d.tone)}</li>`).join('')}</ul></div>
      <div>${pending?`<p>${pendingText}</p>`
        :'<p>Un seul recyclage pour tous vos modules. Chaque habilitation doit couvrir la date du stage.</p>'}
        ${renewal}</div>
    </aside>`;
  }
  function block(s) {
    const m=currentModule(s.module), n=count(s.id);
    const isDraft=s.status==='draft', isFuture=upcoming(s), publicPage=!held(s)&&visibleStage(state,s);
    const label=isDraft?status('Brouillon'):s.status==='cancelled'?status('Annulé','red'):!isFuture?status('Terminé'):
      held(s)?'':
      !publicPage?status('Masqué · habilitation à vérifier','red'):
      s.status==='full'||remaining(state,s)<=0?status('Complet'):status('Publié','green');
    const holdBadge=held(s)&&s.status!=='cancelled'&&(isDraft||isFuture)?status('Publication suspendue','amber'):'';
    return `<article class="d-stage">
      <div class="d-stamp"><b>${h(s.date.slice(-2))}</b>${stageDate(s.date)}<small>${s.date.slice(0,4)}</small></div>
      <div class="d-stage-info"><div class="row"><h3>${h(s.city)} · ${h(m?.short)}</h3>${label}${holdBadge}</div>
      <p>${h(s.time.replace(':',' h '))} · ${m.duration} h · ${money(s.price)} par personne</p>
      <p>${isDraft?h(s.address):`${n} / ${s.capacity} inscrits`}</p></div>
      <div class="row d-tools">
      ${live(s)||roster(s.id).length?link(office+'inscriptions/'+s.id,icon('users')+'Inscrits'):''}
      ${isDraft || (live(s)&&isFuture) ? button('stage',icon('edit')+(isDraft?'Reprendre':'Modifier'),s.id):''}
      ${live(s)&&isFuture&&publicPage?button('share',icon('share')+'Partager',s.id):''}
      ${publicPage?link('stage/'+s.id,'Fiche '+icon('arrow')):''}
      </div></article>`;
  }
  function home() {
    const firstExpiry=active.map(m=>t.qualifications[m.id]).sort()[0];
    const stats=[[future.length,'Stages à venir',sessions],[future.reduce((n,s)=>n+count(s.id),0),'Inscriptions à venir',office+'inscriptions'],[active.length,'Habilitations valides',qualifications]];
    return `<div class="d-stats">${stats.map(([n,label,url])=>`<a href="#/${url}"><strong>${n}</strong><span>${label}</span>${icon('arrow')}</a>`).join('')}</div>
    ${reminders()}
    ${courseList()}
    <div class="d-columns"><div class="card">${heading('Prochains stages',link(sessions,'Tout voir'))}
    ${future.slice(0,3).map(block).join('') || empty(suspended?'Aucun stage à venir. Vous pouvez préparer un brouillon.':'Aucun stage publié à venir. Créez une date pour la proposer au réseau.')}
    ${drafts.length?link(sessions+'/brouillons',`${drafts.length} brouillon${drafts.length>1?'s':''} à reprendre`):''}</div>
    <aside class="card d-stack"><div class="eyebrow">Mon réseau</div><h2>Mon habilitation</h2>
      <p>${deadlines.length?'Consultez les dates de validité et les fiches pédagogiques de vos modules.':firstExpiry?'Prochaine échéance le '+dateFr(firstExpiry)+'.':'Aucune habilitation active pour le moment.'}</p>
      ${link(qualifications,'Modules et recyclage '+icon('arrow'))}
      <hr><h3>Ma fiche publique</h3><p>${suspended?'Votre fiche reste masquée pendant la suspension.':!complete?'Vérifiez vos coordonnées professionnelles avant de partager votre fiche.':listed?'Les visiteurs peuvent vous retrouver dans l’annuaire.':'Votre fiche n’apparaît pas dans l’annuaire.'}</p>
      ${complete?(listed?link('formateur/'+t.id,'Voir ma fiche'):link(profilePath,'Modifier mon profil')):''}
    </aside></div>`;
  }
  function stageList(){
    const filters = [['avenir','À venir',future],['brouillons','Brouillons',drafts],['archives','Passés et annulés',old]];
    const selected=filters.find(([key])=>key===route[2])||filters[0];
    return `<div class="card">${heading('Mes stages')}
      <nav class="d-tabs" aria-label="État des stages">${filters.map(([id,label,arr])=>`<a href="#/${sessions}/${id}" ${id===selected[0]?'aria-current="page"':''}>${label} (${arr.length})</a>`).join('')}</nav>
      ${selected[2].map(block).join('')||empty('Aucun stage dans cette catégorie.')}</div>
      ${suspended?'':info('Les participants s’inscrivent sur Vital Protect et vous règlent directement. Vous fixez votre tarif et vos modalités. Aucune commission n’est prélevée.')}`;
  }
  function attendees(){
    const choices=[...future,...old,...drafts.filter(s=>roster(s.id).length)];
    const s=choices.find(a=>a.id===route[2])||choices[0];
    if(!s)return `<div class="card">${heading('Inscriptions')}${empty(suspended?'Aucune inscription enregistrée.':'Publiez un stage pour recevoir vos premières inscriptions.')}${link(sessions+'/brouillons','Mes brouillons')}</div>`;
    const list=roster(s.id).sort((a,b)=>a.status.localeCompare(b.status)||a.name.localeCompare(b.name,'fr'));
    return `<div class="card d-attendees">${heading('Inscriptions',!held(s)&&visibleStage(state,s)?link('stage/'+s.id,'Voir la fiche '+icon('arrow')):'')}
      <label class="field">Choisir un stage<select id="d-session">${choices.map(a=>`<option value="${h(a.id)}" ${a.id===s.id?'selected':''}>${h([fileDate(a.date),a.time,a.city,currentModule(a.module).short,a.status==='cancelled'?'Annulé':held(a)?'Publication suspendue':''].filter(Boolean).join(' · '))}</option>`).join('')}</select></label>
      ${!suspended&&held(s)&&s.status!=='cancelled'?`<aside class="d-setup d-hold"><div><h3>Publication suspendue</h3><p>Ce stage est masqué et fermé aux nouvelles inscriptions. Votre liste d’inscrits est conservée.</p></div>${contactTeam}</aside>`:''}
      <p class="d-summary">${s.status==='cancelled'?'Stage annulé. Prévenez les participants directement.':`<b>${count(s.id)} / ${s.capacity}</b> inscrits · Règlement direct auprès de vous.`}</p>
      ${list.map(r=>`<div class="d-person"><div><h3>${h(r.name)}</h3>
      <div class="row"><a href="mailto:${h(encodeURIComponent(r.email).replace('%40','@'))}">${h(r.email)}</a>
      ${r.phone?`<a href="tel:${h(r.phone.replace(/[^\d+]/g,''))}">${h(r.phone)}</a>`:''}</div></div>
      ${r.status==='cancelled'?status('Désistement'):s.status==='cancelled'?status('Stage annulé','red'):!upcoming(s)?status('Inscription enregistrée'):button('remove','Désistement',r.id)}</div>`).join('') || empty('Aucune inscription pour cette date.')}
      </div>`;
  }
  function resources(){
    const m=active.find(item=>item.id===route[2]);
    if(m) return `<div class="row d-line">${link(qualifications,icon('back')+'Habilitations')}${button('print','Imprimer la fiche','','dark small')}</div>
      <article class="card d-print"><div class="eyebrow">Vital Protect &nbsp; / &nbsp; Fiche pédagogique</div>
      <h2>${h(m.name)}</h2><p>${h(m.audience)} · ${m.duration} h · ${h(t.name)}</p><p>${h(m.description)}</p>
      <h3>Objectifs du module</h3><ul>${m.objectives.map(o=>`<li>${h(o)}</li>`).join('')}</ul>
      <h3>Déroulé pédagogique</h3>
      ${['Comprendre','Voir','Pratiquer','Débriefer'].map((v,i)=>`<section><b>0${i+1} &nbsp; ${v}</b><p>${h(lessons[m.id][i])}</p></section>`).join('')}
      <p class="muted">Trame proposée pour préparer l’animation. Utilisez le référentiel validé du module pour le contenu détaillé.</p></article>`;
    return `${courseList()}<div class="d-columns"><div class="card">${heading('Mes habilitations')}
      ${MODULES.map(mod=>{const exp=t.qualifications?.[mod.id], ok=eligible(t,mod.id,date), due=exp&&deadline(exp,date);return `<article class="d-cert">
      ${due?status(due.label,due.tone):status('Non obtenue')}
      <h3>${h(mod.name)}</h3><p>${h(mod.audience)} · Stage de ${mod.duration} h</p>
      ${ok?link(qualifications+'/'+mod.id,'Fiche pédagogique '+icon('arrow')):!exp?link('devenir','Me former'):''}</article>`}).join('')}</div>
      <aside class="card d-stack"><div class="eyebrow">Recyclage obligatoire</div><h2>Tous les 2 ans</h2>
      <p>${selectedRenewal?'Tarif de la session':'Tarif de référence'} · <b>${money(renewalPrice)}</b></p>
      <p>Un seul recyclage pour l’ensemble de vos modules habilités. Votre habilitation doit couvrir la date du stage publié.</p>
      <p>La validation par Vital Protect renouvelle vos droits pour deux ans. L’affiliation et la publication des stages sont gratuites.</p>
      ${renewal}${pending?`<p>${pendingText}</p>`:''}</aside></div>`;
  }
  function profile(){
    return `<form class="card d-profile d-stack" id="d-profile">${heading('Mon profil',listed?link('formateur/'+t.id,'Voir ma fiche'): '')}
      <div class="row"><div id="d-photo">${av(t.photo,t.name)}</div>
      <label class="field">Photo du profil<input type="file" accept="image/jpeg,image/png,image/webp" id="d-file"></label>${button('clear','Retirer la photo')}</div>
      <div class="form-grid">${field('name','Nom public',t.name,'required maxlength="80"')}${field('email','E-mail professionnel',t.email,'type="email" required maxlength="160"')}
      ${field('phone','Téléphone professionnel',t.phone,'type="tel" maxlength="24"')}${field('city','Ville',t.city,'required maxlength="70"')}
      ${field('zip','Code postal',t.zip,'required pattern="[0-9]{5}" inputmode="numeric"')}
      <label class="field wide">Présentation<textarea name="bio" rows="4" maxlength="650">${h(t.bio)}</textarea></label>
      </div><details id="d-coords"><summary>Position sur la carte de France</summary>
      <p>Indiquez les coordonnées du centre de votre ville. Laissez les deux champs vides pour retirer la position manuelle.</p>
      <div class="form-grid">${field('lat','Latitude',t.lat,'type="number" step="any" min="-90" max="90" placeholder="44.56"')}${field('lng','Longitude',t.lng,'type="number" step="any" min="-180" max="180" placeholder="4.75"')}</div></details>
      <label class="d-check"><input name="visible" type="checkbox" ${t.visible?'checked':''}> Apparaître dans l’annuaire public${suspended?' après la levée de la suspension':''}</label>
      <p>${suspended?'Votre préférence est conservée. Modifier votre profil ne réactive pas la publication.':'Utilisez vos coordonnées professionnelles. Elles peuvent apparaître sur vos stages publiés même si votre profil est masqué.'}</p>
      ${errorBox}<button class="btn" type="submit">Enregistrer mon profil</button></form>`;
  }
  const content={accueil:home,stages:stageList,inscriptions:attendees,modules:resources,profil:profile};
  root.innerHTML=`<section class="wrap d-area"><div class="d-id">${av(t.photo,t.name)}<div><div class="eyebrow">Espace formateur</div><h1>${h(t.name||'Mon espace')}</h1></div>${creation}</div>
    <nav class="d-tabs d-main" aria-label="Espace formateur">${Object.entries(pages).map(([id,title])=>`<a href="#/espace${id==='accueil'?'':'/'+id}" ${page===id?'aria-current="page"':''}>${title}</a>`).join('')}</nav>
    ${notice()}${setup()}${content[page]()}</section>`;
  const area=root.querySelector('.d-area');
  const choose=area.querySelector('#d-session');
  if(choose) choose.onchange=()=>{location.hash='#/espace/inscriptions/'+choose.value;};
  area.addEventListener('click',e=>{
    const ctrl=e.target.closest('button[data-task]'); if(!ctrl)return;
    const {task,id}=ctrl.dataset;
    if(task==='stage') editStage(lookup(id));
    if(task==='share'&&lookup(id)&&!held(lookup(id))&&visibleStage(state,lookup(id))) share('#/stage/'+id,'Stage Vital Protect · '+lookup(id).city);
    if(task==='print') window.print();
    if(task==='remove'){
      const reg=state.registrations.find(r=>r.id===id);
      confirmAction('Enregistrer un désistement',`Retirer ${h(reg.name)} des inscriptions confirmées ? Prévenez la personne directement. Cette action ne déclenche aucun remboursement.`,{type:'cancelRegistration',id},'Désistement enregistré');
    }
    if(task==='renew') renew();
    if(task==='checkout'||task==='syncPayment'){
      const s=courses.find(s=>s.id===id);
      if(!s||!payable(s)||ctrl.disabled)return;
      if(task==='checkout'&&canCheckout(s,mode))confirmCheckout(s,ctrl);
      if(task==='syncPayment'&&canSyncPayment(s.myBooking,mode))paymentAction(s,ctrl);
    }
    if(task==='cancelBooking'){
      const s=courses.find(s=>s.id===id);
      if(!s||!canWithdraw(s)){toast('Cette inscription ne peut plus être annulée. Actualisez la page.');return;}
      confirmAction('Confirmer mon désistement',`Vous allez libérer votre place à ${h(s.city)} pour la session du ${dateFr(s.date)}. Contactez Vital Protect pour changer de date. Aucun courriel ni remboursement automatique ne sera déclenché.`,
        {type:'cancelBooking',sessionId:s.id,bookingId:s.myBooking.id},'Désistement enregistré');
    }
  });
  function confirmCheckout(s,ctrl){
    const demo=mode==='demo';
    const box=modal(demo?'Simuler le paiement':'Tester le paiement',`<form class="d-dialog" id="d-checkout">
      <p><b>${courseName(s)} à ${h(s.city)} · ${money(s.myBooking.price)}</b><br>${h(courseTime(s))}</p>
      <p>${demo?'Cette simulation reste dans la démonstration.':'Vous allez ouvrir Stripe en mode test. Utilisez uniquement une carte de test.'} Aucun débit réel.</p>
      <p>Un paiement en cours ou validé bloque le désistement en ligne.</p>${errorBox}
      <div class="row"><button type="button" class="btn secondary">Retour</button>
      <button type="submit" class="btn dark">${demo?'Confirmer la simulation':'Continuer vers Stripe'}</button></div></form>`);
    const form=box.querySelector('#d-checkout');
    form.querySelector('button').onclick=closeModal;
    form.onsubmit=e=>{e.preventDefault();if(!ctrl.disabled)paymentAction(s,ctrl,form);};
  }
  async function paymentAction(s,ctrl,form){
    const buttons=[...ctrl.closest('.d-course').querySelectorAll('button'),...(form?.querySelectorAll('button')||[])];
    buttons.forEach(b=>b.disabled=true);
    const err=form?.querySelector('.d-error');
    if(err)err.textContent='';
    try{
      const result=await run({type:form?'checkout':'syncPayment',sessionId:s.id,bookingId:s.myBooking.id});
      if(!ctrl.isConnected)return;
      if(form&&result?.url){
        if(mode!=='test')throw Error('La simulation ne permet pas la redirection.');
        if(form.isConnected&&form.closest('dialog')?.open){
          const destination=checkoutDestination(result.url);
          closeModal();
          location.assign(destination);
          return;
        }
      }
      if(form?.isConnected)closeModal();
      await render();
      if(!form)toast('Statut du paiement vérifié.');
    }catch(error){
      if(err?.isConnected&&form.closest('dialog')?.open)err.textContent=error.message;
      else toast(error.message);
    }finally{buttons.forEach(b=>b.disabled=false);}
  }
  async function save(form,action,msg,path){
    if(form.dataset.saving)return;
    form.dataset.saving='1';
    const err=form.querySelector('.d-error'); err.textContent='';
    const controls=form.querySelectorAll('button:not(:disabled)');controls.forEach(b=>b.disabled=true);
    try{
      await run(action);
      if(form.isConnected===false)return;
      if(form.closest('dialog'))closeModal();
      if(path&&location.hash!=='#/'+path)location.hash='#/'+path;
      else await render();
      toast(msg);
    }catch(error){err.textContent=error.message;err.scrollIntoView({block:'nearest'});}
    finally{delete form.dataset.saving;controls.forEach(b=>b.disabled=false);}
  }
  function confirmAction(title,text,action,msg,path){
    const box=modal(title,`<form class="d-dialog"><p>${text}</p>${errorBox}
      <div class="row"><button type="button" class="btn secondary">Retour</button><button type="submit" class="btn dark">Confirmer</button></div></form>`);
    const form=box.querySelector('.d-dialog');
    form.querySelector('button').onclick=()=>closeModal();
    form.onsubmit=e=>{e.preventDefault();save(form,action,msg,path);};
  }
  function renew(){
    if(pending||!known.length)return;
    if(issues.some(field=>!['ville','code postal'].includes(field))){
      const box=modal('Demander un recyclage',`<div class="d-dialog">
        <p>Complétez vos coordonnées professionnelles pour que Vital Protect puisse vous recontacter.</p>
        ${link(profilePath+'/recyclage','Compléter mon profil','')}</div>`);
      box.querySelector('a').onclick=closeModal;
      return;
    }
    const box=modal('Demander un recyclage',`<form class="d-dialog">
      <p>Un recyclage pour tous vos modules. Aucun paiement à cette étape.</p>
      <p><b>${known.map(m=>h(m.short)).join(' · ')}</b></p>
      ${options.length?`<label class="field">Date souhaitée (facultatif)<select name="sessionId" aria-describedby="d-renew-detail">
        <option value="">Sans préférence</option>
        ${options.map(s=>`<option value="${h(s.id)}">${h(fileDate(s.date))} · ${h(s.city)} · ${money(sessionPrice(s,moduleIds))}</option>`).join('')}
      </select></label>`:''}
      <p id="d-renew-detail" class="d-hint" aria-live="polite"></p>
      <p>Votre demande ne réserve aucune place. L’équipe de Vital Protect confirme les inscriptions après étude du dossier.</p>
      <p>Contact pour organiser la session &nbsp; ${h(t.email)}</p>
      <label class="field">Vos disponibilités et précisions<textarea name="message" rows="3" maxlength="500"></textarea></label>
      ${errorBox}<button type="submit" class="btn">Envoyer la demande</button></form>`);
    const form=box.querySelector('.d-dialog');
    const picker=form.elements.sessionId;
    function showDate(){
      const s=options.find(s=>s.id===picker?.value);
      form.querySelector('#d-renew-detail').innerHTML=s
        ? `<b>${money(sessionPrice(s,moduleIds))} · ${seats(s)}</b><br>${h(courseTime(s))}<br>${h(coursePlace(s))}`
        : `Tarif de référence de ${money(PRICES.renewal)}. Précisez vos disponibilités pour convenir d’une date avec l’équipe.`;
    }
    if(picker)picker.onchange=showDate;
    showDate();
    form.onsubmit=e=>{
      e.preventDefault();
      const {name,email,phone,city}=t;
      const choice=options.find(s=>s.id===picker?.value);
      save(form,{type:'request',request:{name,email,phone,city,type:'renewal',trainerId:t.id,modules:moduleIds,
        ...(choice?{sessionId:choice.id,expectedPrice:sessionPrice(choice,moduleIds)}:{}),message:form.elements.message.value.trim()||'Demande de recyclage du réseau.'}},'Demande de recyclage enregistrée');
    };
  }
  function editStage(s){
    const pinned=s&&count(s.id)>0, fixed=pinned?' readonly':'';
    const paused=held(s), locked=paused&&pinned;
    const initial=s?.module||active[0]?.id||known[0]?.id||MODULES[0].id;
    const addresses=[...new Set(owned.filter(a=>a.city===t.city&&a.zip===t.zip).map(a=>a.address))];
    const box=modal(s?'Modifier le stage':paused?'Créer un brouillon':'Créer un stage',`<form class="d-dialog">
      ${paused?`<aside class="d-hold"><strong>Publication suspendue</strong>
        <p>${locked?'Ce stage est masqué et fermé aux nouvelles inscriptions. Vos inscrits sont conservés. Vous pouvez les contacter depuis « Inscriptions ».':'Vous pouvez enregistrer ce stage en brouillon. Il restera invisible dans l’agenda.'}</p>
        ${contactTeam}</aside>`:pinned?info('Des participants sont inscrits. Seuls la capacité, les informations pratiques et le statut peuvent changer.'):''}
      <label class="field">Programme Vital Protect<select name="module" ${pinned?'disabled':''}>${MODULES.map(m=>`<option value="${m.id}" ${initial===m.id?'selected':''}>${h(m.short)} · ${h(m.audience)}</option>`).join('')}</select></label>
      <div id="d-program"></div><div class="form-grid">
      ${field('date','Date',s?.date,'type="date" required'+fixed)}
      ${field('time','Début',s?.time||'14:00','type="time" required'+fixed)}
      ${field('city','Ville',s?.city??t.city,'required maxlength="90"'+fixed)}
      ${field('zip','Code postal',s?.zip??t.zip,'required pattern="[0-9]{5}" inputmode="numeric"'+fixed)}
      ${field('address','Lieu et adresse',s?.address,'list="d-places" required maxlength="200" placeholder="Nom de la salle, rue et numéro"'+fixed,true)}
      <datalist id="d-places">${addresses.map(a=>`<option value="${h(a)}"></option>`).join('')}</datalist>
      ${field('price','Tarif par personne (€)',s?.price??30,'type="number" step="0.01" min="0" max="100000" required'+fixed)}
      ${field('capacity','Places au total',s?.capacity??12,`type="number" step="1" min="${pinned?count(s.id):1}" max="1000" required${locked?' readonly':''}`)}
      <label class="field wide">Informations pratiques<textarea name="notes" rows="2" maxlength="1200" ${locked?'readonly':''} placeholder="Tenue, accès, règlement auprès de vous…">${h(s?.notes)}</textarea></label>
      </div>
      <label class="d-check" ${paused?'hidden':''}><input type="checkbox" name="full" ${s?.status==='full'?'checked':''} ${paused?'disabled':''}> Afficher complet et fermer les inscriptions</label>
      <p class="muted">Vous encaissez directement le règlement. Aucune commission ni limitation du nombre de stages.</p>
      <p class="d-notice" id="d-valid" aria-live="polite"></p>${errorBox}
      <div class="d-actions row"><button type="submit" class="btn" value="publish">${s&&live(s)?'Enregistrer les modifications':'Publier le stage'}</button>
      ${!pinned?'<button type="submit" class="btn secondary" value="draft">Enregistrer en brouillon</button>':''}
      ${s&&live(s)?'<button type="button" class="d-danger">Annuler le stage</button>':''}</div></form>`);
    const form=box.querySelector('.d-dialog'), f=form.elements;
    if(paused)form.querySelector('.d-hold a').onclick=closeModal;
    function preview(){
      const m=currentModule(f.module.value), exp=t.qualifications?.[m.id];
      const day=f.date.value||date;
      form.querySelector('#d-program').innerHTML=info(`<b>${h(m.name)} · ${m.duration} h</b><br>${h(m.description)}`);
      const pass=eligible(t,m.id,day)&&(!f.date.value||!f.time.value||upcoming({date:day,time:f.time.value}));
      const hint=form.querySelector('#d-valid');
      hint.classList.toggle('d-warning',paused||!complete||!pass);
      hint.textContent=paused?'La publication est suspendue par Vital Protect.':
        !complete?'Complétez votre profil professionnel avant de publier.':
        !exp?'Habilitation à obtenir pour publier ce module.':
        exp<day?'Cette date dépasse votre habilitation. Demandez un recyclage dans « Mes habilitations ».':
        !pass?'Choisissez une date et une heure à venir.':'Habilitation valide jusqu’au '+fileDate(exp)+'.';
      if(!paused&&(!complete||!pass)&&!pinned)hint.textContent+=' Un brouillon reste possible.';
      form.querySelector('[value="publish"]').disabled=paused||!complete||!pass;
    }
    preview();
    for(const input of [f.date,f.time,f.module])input.addEventListener('input',preview);
    const cancel=form.querySelector('.d-danger');
    if(cancel)cancel.onclick=()=>{
      closeModal();
      confirmAction('Annuler le stage',`Vous allez annuler la date du ${dateFr(s.date)} à ${h(s.city)}. ${paused?'La publication est suspendue.':'Les réservations seront fermées et la fiche indiquera l’annulation.'} Prévenez les participants directement.`,{type:'stage',stage:{id:s.id,status:'cancelled'}},'Stage annulé',sessions+'/archives');
    };
    form.onsubmit=e=>{
      e.preventDefault();
      const status=e.submitter?.value==='draft'?'draft':f.full.checked?'full':'published';
      if(status!=='draft'&&(paused||!complete||form.querySelector('[value="publish"]').disabled)){
        preview();
        form.querySelector('#d-valid').scrollIntoView({block:'nearest'});
        return;
      }
      const stage={
        ...(s?{id:s.id}:{}),module:f.module.value,date:f.date.value,time:f.time.value,city:f.city.value.trim(),
        zip:f.zip.value.trim(),address:f.address.value.trim(),price:Number(f.price.value),
        capacity:Number(f.capacity.value),notes:f.notes.value.trim(),status
      };
      save(form,{type:'stage',stage},status==='draft'?'Brouillon enregistré':s&&live(s)?'Stage mis à jour':'Stage publié',status==='draft'?sessions+'/brouillons':sessions);
    };
  }
  if(page==='profil'){
    const form=area.querySelector('#d-profile'),f=form.elements;
    const photo=area.querySelector('#d-photo'),file=area.querySelector('#d-file'),err=area.querySelector('.d-error');
    let image=t.photo||'', pass=0;
    const clear=form.querySelector('[data-task="clear"]'),submit=form.querySelector('[type="submit"]');
    clear.onclick=()=>{
      pass++;image='';file.value='';photo.innerHTML=av('',f.name.value);submit.disabled=false;err.textContent='';
    };
    file.onchange=async()=>{
      const selected=file.files[0];if(!selected)return;
      const task=++pass;
      submit.disabled=true;
      err.textContent='';
      try{
        if(!['image/jpeg','image/webp','image/png'].includes(selected.type)||selected.size>10000000)throw new Error('Choisissez une photo JPG, PNG ou WebP de moins de 10 Mo.');
        const img=await createImageBitmap(selected);
        if(task!==pass){img.close();return;}
        const surface=document.createElement('canvas'),side=Math.min(img.width,img.height);
        surface.width=surface.height=Math.min(384,side);
        const ctx=surface.getContext('2d');
        ctx.fillStyle='white';ctx.fillRect(0,0,surface.width,surface.height);
        ctx.drawImage(img,(img.width-side)/2,(img.height-side)/2,side,side,0,0,surface.width,surface.height);
        img.close();
        let result;
        for (const q of [.86,.72,.56,.42]){const data=surface.toDataURL('image/jpeg',q);if(data.length<=120000){result=data;break;}}
        if(!result)throw new Error('Photo trop lourde après compression.');
        image=result;photo.innerHTML=av(image,'');
      }catch(error){if(task===pass){err.textContent=error instanceof DOMException?'Impossible de lire la photo sélectionnée.':error.message;file.value='';}}
      finally{if(task===pass)submit.disabled=false;}
    };
    form.onsubmit=e=>{
      e.preventDefault();
      if(submit.disabled)return;
      const data=Object.fromEntries(new FormData(form));
      if(Boolean(data.lat)!==Boolean(data.lng)){
        area.querySelector('#d-coords').open=true;err.textContent='Renseignez les deux coordonnées ou laissez les deux champs vides.';return;
      }
      const cityChanged=data.city.trim()!==t.city||data.zip.trim()!==t.zip;
      const stale=cityChanged&&data.lat&&data.lng&&Number(data.lat)===t.lat&&Number(data.lng)===t.lng;
      if(stale){
        area.querySelector('#d-coords').open=true;
        f.lat.value=f.lng.value='';
        err.textContent='La ville a changé. Indiquez sa nouvelle position ou validez de nouveau pour laisser les coordonnées vides.';return;
      }
      const profile={...data,photo:image,visible:f.visible.checked,lat:data.lat?Number(data.lat):null,lng:data.lng?Number(data.lng):null};
      const next=route[2]==='recyclage'?qualifications:!complete&&drafts.length?sessions+'/brouillons':null;
      save(form,{type:'profile',profile},'Profil mis à jour',next);
    };
  }
}
