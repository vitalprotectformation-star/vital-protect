import {cpSync,readFileSync,writeFileSync} from 'node:fs'
import {isPilot,configuration} from './server/supabase.mjs'
const env=process.env
if(env.VERCEL_ENV==='production') throw Error('La publication en production nécessite une version validée distincte.')
if(env.VERCEL_ENV==='preview'&&env.VERCEL_GIT_COMMIT_REF==='v2-reseau-independant'&&!isPilot(env))throw Error('Pilote non configuré. Vérifier le projet et les paramètres de la branche.')
cpSync('v2/public','dist',{recursive:true})
const db=readFileSync('dist/db.mjs','utf8')
if(!db.includes('export const demo=true'))throw Error('Mode par défaut inattendu')
if(isPilot(env)){
 configuration(env,env.VERCEL_URL)
 writeFileSync('dist/db.mjs',db.replace('export const demo=true','export const demo=false'))
 console.log('Pilote connecté Vital Protect')
}

