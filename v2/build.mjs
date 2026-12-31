import {cpSync,readFileSync} from 'node:fs'
if(process.env.VERCEL_ENV==='production') throw Error('Démo isolée. La publication en production nécessite une version validée distincte.')
cpSync('v2/public','dist',{recursive:true})
if(!readFileSync('dist/db.mjs','utf8').includes('export const demo=true'))throw Error('Mode test requis')

