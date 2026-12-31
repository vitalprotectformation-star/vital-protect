export const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
export const dateFr=d=>d?new Date(d+'T12:00:00Z').toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'Europe/Paris'}):'—'
export const money=n=>new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR',minimumFractionDigits:0,maximumFractionDigits:2}).format(n)
const paths={arrow:'M3 12h17m-7-7 7 7-7 7',plus:'M4 12h16M12 4v16',mail:'M2 5h20v14H2zM3 6l9 7 9-7',phone:'M6 3H3c-1 10 8 19 18 18v-5l-5-2-2 2c-2-1-5-4-6-6l2-2-2-5z',calendar:'M3 5h18v16H3zM7 3v4m10-4v4M3 10h18M7 14h2m4 0h3m-9 3h2',users:'M15 20v-2a6 5 0 00-12 0v2M12.5 7a3.5 3.5 0 11-7 0 3.5 3.5 0 017 0M16 4a3.5 3.5 0 010 7m1 3q5 1 4 6',mapPin:'M12 22S4 14 4 9a8 8 0 1116 0c0 5-8 13-8 13ZM15 9a3 3 0 11-6 0 3 3 0 016 0',chevron:'m9 6 6 6-6 6',check:'m4 12 5 5L20 6',close:'M5 5l14 14m0-14L5 19',clock:'M21 12a9 9 0 11-18 0 9 9 0 0118 0M12 7v5l4 2',share:'M12 16V2m-5 5 5-5 5 5M5 10H3v11h18V10h-2',edit:'M4 16 17 3l4 4L8 20l-5 1zM14 6l4 4',trash:'M3 6h18M9 5V3h6v2M5 7l1 14h12l1-14m-9 3v7m4-7v7',download:'M12 3v13m-5-5 5 5 5-5M4 16v5h16v-5',search:'M17 10a7 7 0 11-14 0 7 7 0 0114 0m-2 5 6 6',user:'M16 7a4 4 0 11-8 0 4 4 0 018 0M4 21a8 7 0 0116 0',menu:'M3 5h18M3 12h18M3 19h18',link:'M9 15l6-6m-5-1 4-4a4 4 0 016 6l-4 4M8 10l-4 4a4 4 0 006 6l4-4',back:'M21 12H3m7-7-7 7 7 7',shield:'m12 2 9 4v5c0 5-4 9-9 11-5-2-9-6-9-11V6Z M8 12l3 3 5-6',down:'m6 9 6 6 6-6'}
export const icon=n=>`<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[n]||paths.arrow}"/></svg>`
let timer
export function toast(msg){const el=document.querySelector('#toast');el.textContent=msg;el.hidden=false;clearTimeout(timer);timer=setTimeout(()=>el.hidden=true,5000)}
export function closeModal(){document.querySelector('#pop')?.close()}
export function modal(title,html){
 const d=document.querySelector('#pop')
 d.innerHTML=`<div class="top-pop"><h2 id="modal-title">${esc(title)}</h2><button class="x" type="button" aria-label="Fermer">${icon('close')}</button></div>${html}`
 d.querySelector('.x').onclick=closeModal;d.onclick=e=>{if(e.target===d&&e.clientX!==0){let b=d.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)closeModal()}}
 if(!d.open)d.showModal()
 d.scrollTop=0;return d
}
export async function share(hash,title){
 const url=new URL(hash,location.href).href
 try{
  if(location.protocol==='file:')throw Error()
  if(navigator.share){await navigator.share({title,url});return}
  await navigator.clipboard.writeText(url);toast('Lien copié.');return
 }catch(e){if(e.name==='AbortError')return}
 const dlg=modal('Partager le lien',`<label class="field">${esc(title)}<input value="${esc(url)}" readonly></label>`);dlg.querySelector('input').select()
}
