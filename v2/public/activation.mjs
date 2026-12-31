import {icon} from './ui.mjs'

const outcomes = {
  confirm: ['mail', 'Confirmez votre adresse e-mail',
    'Consultez votre boîte de réception et ouvrez le message de confirmation. Cliquez sur le lien reçu, puis revenez ici pour vous connecter à votre espace formateur.',
    'Si le message tarde à arriver, vérifiez vos courriers indésirables.'],
  ready: ['check', 'Votre compte est créé',
    'Connectez-vous avec l’adresse de votre candidature et le mot de passe que vous venez de choisir.'],
  existing: ['user', 'Votre compte existe déjà',
    'Votre mot de passe habituel reste inchangé. Utilisez-le pour vous connecter.',
    'Si vous devez encore confirmer votre adresse, ouvrez le lien du message de confirmation avant de vous connecter.'],
  invalid: ['link', 'Lien d’invitation incomplet',
    'Ouvrez à nouveau le lien reçu de Vital Protect. Si vous ne pouvez pas accéder au formulaire, demandez une nouvelle invitation à l’équipe.']
}

function result(root, state){
  const [symbol, title, copy, hint] = outcomes[state]
  root.innerHTML=`<section class="wrap section"><div class="card stack vp-activate">
    <span class="vp-act-icon">${icon(symbol)}</span>
    <h1 tabindex="-1">${title}</h1>
    <p>${copy}</p>
    ${hint?`<p class="notice">${hint}</p>`:''}
    ${state==='invalid'?'<a class="btn" href="#/contact">Contacter Vital Protect</a>':''}
    <a class="btn${state==='invalid'?' secondary':''}" href="#/espace">Se connecter ${icon('arrow')}</a>
  </div></section>`
  root.querySelector('h1').focus()
}

export function activation(root,{run,token}){
  if(typeof token!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(token))return result(root,'invalid')
  root.innerHTML=`<section class="wrap section"><div class="card stack vp-activate">
    <div class="eyebrow">Espace formateur</div>
    <h1>Créer mon compte</h1>
    <p>Utilisez l’adresse indiquée dans votre candidature. Un e-mail de confirmation peut vous être envoyé.</p>
    <form class="stack" method="post" novalidate>
      <label class="field">Adresse e-mail de candidature
        <input type="email" name="email" required autocomplete="username" inputmode="email" autocapitalize="none" spellcheck="false">
      </label>
      <label class="field">Mot de passe
        <input type="password" name="password" required minlength="12" autocomplete="new-password" aria-describedby="vp-act-rule">
        <small id="vp-act-rule">12 caractères minimum et 72 octets maximum.</small>
      </label>
      <label class="field">Confirmer le mot de passe
        <input type="password" name="confirm" required minlength="12" autocomplete="new-password">
      </label>
      <p class="err" role="alert" id="vp-act-error"></p>
      <button type="submit" class="btn">Créer mon compte ${icon('arrow')}</button>
    </form>
    <p class="vp-act-return">Vous avez déjà un compte&nbsp;? <a href="#/espace">Se connecter</a></p>
  </div></section>`
  const form=root.querySelector('form')
  const {email,password,confirm}=form.elements
  const error=form.querySelector('.err'),button=form.querySelector('button')
  const initialLabel=button.innerHTML
  function resetError(){
    error.textContent=''
    for(const input of [email,password,confirm]){
      input.removeAttribute('aria-invalid')
      input.removeAttribute('aria-errormessage')
    }
  }
  function invalid(input,message){
    error.textContent=message
    input.setAttribute('aria-invalid','true')
    input.setAttribute('aria-errormessage',error.id)
    input.focus()
  }
  form.oninput=resetError
  form.onsubmit=async event=>{
    event.preventDefault()
    if(button.disabled)return
    resetError()
    const address=email.value.trim()
    if(!address||!email.validity.valid)return invalid(email,'Indiquez une adresse e-mail valide.')
    if(Array.from(password.value).length<12)return invalid(password,'Choisissez un mot de passe de 12 caractères minimum.')
    if(new TextEncoder().encode(password.value).length>72)return invalid(password,'Votre mot de passe dépasse 72 octets. Raccourcissez-le en conservant au moins 12 caractères.')
    if(password.value!==confirm.value)return invalid(confirm,'Les deux mots de passe doivent être identiques.')
    button.disabled=true
    button.textContent='Création en cours…'
    form.setAttribute('aria-busy','true')
    for(const input of [email,password,confirm])input.readOnly=true
    const fallback='Impossible de confirmer la création du compte. Réessayez ou contactez Vital Protect.'
    try{
      const response=await run({type:'activate',token,email:address,password:password.value})
      if(!root.contains(form))return
      if(!['confirm','ready','existing'].includes(response?.activation))throw new Error(fallback)
      form.reset()
      result(root,response.activation)
    }catch(err){
      if(!root.contains(form))return
      const msg=err?.message
      error.textContent=typeof msg==='string'&&msg&&![token,password.value,address].some(value=>msg.includes(value))?msg:fallback
      password.value=confirm.value=''
      for(const input of [email,password,confirm])input.readOnly=false
      button.disabled=false
      button.innerHTML=initialLabel
      form.removeAttribute('aria-busy')
      error.scrollIntoView({block:'nearest'})
    }
  }
}
