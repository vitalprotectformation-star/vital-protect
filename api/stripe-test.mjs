// Réservé aux notifications Stripe signées du pilote privé.
import {configuration,HttpError,supabase} from '../v2/server/supabase.mjs'
import {testConfig,receiveEvent} from '../v2/server/stripe.mjs'

export const config={api:{bodyParser:false}}
export default async function webhook(req,res){
 res.setHeader('Cache-Control','private, no-store')
 res.setHeader('Content-Type','application/json; charset=utf-8')
 try{
  if(req.method!=='POST')throw new HttpError(405,'Méthode refusée.')
  const context=configuration(process.env,req.headers.host)
  const settings=testConfig(context,process.env)
  if(!settings)throw new HttpError(404,'Indisponible.')
  const parts=[]
  let size=0
  for await(const chunk of req){
   size+=Buffer.byteLength(chunk)
   if(size>1048576)throw new HttpError(413,'Corps trop grand.')
   parts.push(Buffer.from(chunk))
  }
  await receiveEvent(supabase(context),settings,Buffer.concat(parts),req.headers['stripe-signature'])
  res.statusCode=200;res.end('{"received":true}')
 }catch(error){
  res.statusCode=error instanceof HttpError?error.status:503
  res.end('{"received":false}')
 }
}
