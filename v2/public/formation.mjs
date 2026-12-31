import {MODULES, PRICES} from './model.mjs'
import {icon, money} from './ui.mjs'
import {titles} from './vitrine.mjs'

const parcours = [
  ['Proposez votre candidature', 'Sélectionnez les modules qui correspondent à votre public et présentez votre projet. L’équipe Vital Protect étudie votre demande et vous propose des dates de formation.'],
  ['Apprenez à encadrer un groupe', 'Exercez-vous à présenter une situation, à montrer un geste et à corriger un binôme. Vous vous appuyez sur le déroulé et les objectifs de chaque module.'],
  ['Faites valider chaque module', 'Vital Protect évalue votre maîtrise du programme et votre façon de le transmettre. Chaque module réussi donne lieu à une habilitation interne valable deux ans.'],
  ['Ouvrez les inscriptions', 'Depuis votre espace, publiez une date, un lieu, un tarif et un nombre de places. Retrouvez vos supports pédagogiques et suivez la liste des inscrits.']
]

const questions = [
  ['Combien de temps dure la formation de formateur ?', 'Les trois heures correspondent au stage que vous animerez. L’équipe vous précise la durée et les dates de votre propre formation lors de l’étude de votre demande.'],
  ['Que puis-je adapter pendant un stage ?', 'Vous conservez les objectifs, la durée et le programme du module Vital Protect. Vous adaptez le rythme et les exercices aux participants.'],
  ['Comment fonctionnent les inscriptions et les paiements ?', 'Vos stages apparaissent dans l’agenda national. Les participants y réservent leur place et vous règlent directement. Vous fixez le prix et conservez l’intégralité du règlement.'],
  ['Comment renouveler mes habilitations ?', `Demandez votre recyclage dans votre espace formateur. Une seule journée de recyclage obligatoire à ${money(PRICES.renewal)} couvre tous vos modules. Après validation, vos habilitations sont renouvelées pour deux ans.`],
  ['Que se passe-t-il si une habilitation arrive à échéance ?', 'Vous pouvez conserver vos brouillons. Pour publier un stage, votre habilitation doit être valide à la date prévue. Une fois le recyclage validé, vous pouvez reprendre vos brouillons.']
]

const moduleOption = m => `
  <label class="ft-choice">
    <img src="images/${m.image}" alt="" loading="lazy" width="160" height="140">
    <span class="ft-desc">
      <span class="ft-meta">${m.short} <span>·</span> ${m.audience}</span>
      <strong>${titles[m.id]}</strong>
      <span>${m.description}</span>
    </span>
    <input type="checkbox" name="mod" value="${m.id}" aria-label="${m.short} · ${titles[m.id]}">
  </label>`

export function trainerPage() {
  return `<div class="ft">
    <section class="ft-hero">
      <img class="ft-photo" src="images/vital-protect-slide-5.webp" alt="Un formateur Vital Protect accompagne deux participants dans un exercice de mise à distance." fetchpriority="high">
      <div class="wrap"><div class="ft-copy">
        <div class="ft-tag">Formation de formateurs</div>
        <h1>Devenez formateur <span>Vital Protect</span></h1>
        <p>Apprenez à animer des stages de self-défense de trois heures. Vous suivez un programme commun et restez libre de choisir vos dates, vos lieux et vos tarifs.</p>
        <div class="ft-go"><a href="#/devenir/formules" class="btn">Choisir mes modules ${icon('down')}</a><span>À partir de ${money(PRICES.training[1])}</span></div>
      </div></div>
    </section>
    <section class="ft-facts" aria-label="Conditions du réseau">
      <div class="wrap">
        <div><strong>0 %</strong><h2>de commission</h2><p>Vos participants vous règlent directement.</p></div>
        <div><strong>0 €</strong><h2>de cotisation annuelle</h2><p>Votre profil et la publication de vos stages sont inclus.</p></div>
        <div><strong>${money(PRICES.renewal)}</strong><h2>tous les deux ans</h2><p>Une journée de recyclage obligatoire pour tous vos modules.</p></div>
      </div>
    </section>

    <section id="formules" class="wrap ft-section">
      <div class="ft-tag">Formation initiale</div>
      <h2>Quels modules souhaitez-vous enseigner&nbsp;?</h2>
      <p class="ft-intro">Choisissez un ou plusieurs programmes de stage. Chaque stage dure trois heures. Votre formation de formateur suit un calendrier distinct.</p>
      <form id="training">
        <div class="ft-options" role="group" aria-label="Modules à enseigner">${MODULES.map(moduleOption).join('')}</div>
        <div class="ft-price">
          <h3>Tarifs de la formation</h3>
          <dl>${MODULES.map((m,i)=>`<div><dt>${i+1} module${i?'s':''}</dt><dd>${money(PRICES.training[i+1])}</dd></div>`).join('')}</dl>
          <div class="ft-total">
            <strong id="fee" aria-live="polite" aria-atomic="true">Choisissez au moins un module</strong>
            <button type="submit" class="btn" disabled>Déposer ma candidature ${icon('arrow')}</button>
            <small>Aucun paiement à cette étape.</small>
          </div>
        </div>
      </form>
    </section>

    <section class="ft-road">
      <div class="wrap ft-section">
        <img src="images/photo-test-reseau-formateur.jpg" alt="Échange entre membres du réseau Vital Protect." loading="lazy">
        <div>
          <div class="ft-tag">Votre parcours</div>
          <h2>De la candidature au premier stage</h2>
          <ol>${parcours.map(([title,copy],i)=>`<li><span aria-hidden="true">0${i+1}</span><div><h3>${title}</h3><p>${copy}</p></div></li>`).join('')}</ol>
        </div>
      </div>
    </section>

    <section class="wrap ft-section ft-faq">
      <div>
        <div class="ft-tag">En pratique</div>
        <h2>Questions fréquentes</h2>
        <a href="#/contact">Contacter l’équipe ${icon('arrow')}</a>
      </div>
      <div>${questions.map(([q,a])=>`<details><summary>${q}${icon('down')}</summary><p>${a}</p></details>`).join('')}</div>
    </section>
  </div>`
}
