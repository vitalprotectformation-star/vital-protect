import {today,addYears} from './model.mjs'
function after(days){
 const d=new Date(today()+'T12:00Z');d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10)
}
export function seed(){
 const places=[
 ['Camille Martin','Montélimar','26200',44.558,4.751,'J’accompagne les adultes qui découvrent la sécurité personnelle. Mes ateliers privilégient les situations du quotidien et le travail à deux.'],
 ['Noé Renaud','Lyon','69003',45.76,4.85,'Je travaille avec des associations et des collectifs de quartier autour de la distance et de la communication.'],
 ['Lou Garcia','Bordeaux','33000',44.84,-0.58,'J’interviens en entreprise, auprès des équipes d’accueil et des professionnels en contact avec le public.'],
 ['Sami Perrin','Paris','75012',48.84,2.38,'J’anime des ateliers en petits groupes pour apprendre à observer son environnement et à exprimer ses limites.'],
 ['Léna Roy','Rennes','35000',48.11,-1.68,'Je propose des stages grand public avec des mises en situation accessibles aux débutants.'],
 ['Nils Bernard','Toulouse','31000',43.60,1.44,'Je forme les équipes de terrain à gérer les interactions tendues et à passer le relais.'],
 ['Clara Moreau','Lille','59000',50.63,3.06,'Mes stages associent travail d’observation et exercices guidés en binôme.'],
 ['Julien Garnier','Strasbourg','67000',48.58,7.75,'J’accompagne les adultes et les professionnels dans l’apprentissage de la prévention.']
 ]
 const trainers=places.map(([name,city,zip,lat,lng,bio],i)=>({id:'vp'+i,name,city,zip,lat,lng,bio,visible:true,phone:'',photo:'',email:'formateur'+i+'@example.invalid',qualifications:[['m1','m2','pro'],['m1','m2'],['pro'],['m1','m2'],['m1'],['pro'],['m2'],['m1','pro']][i].reduce((q,m)=>({...q,[m]:i===0&&m==='pro'?after(65):addYears(today(),2)}),{})}))
 const stages=[[0,'m1',12,30,'14:00'],[1,'m2',10,35,'09:30'],[2,'pro',15,55,'09:00'],[3,'m1',12,40,'14:00'],[4,'m1',10,30,'10:00'],[5,'pro',12,45,'14:30'],[6,'m2',14,35,'09:00'],[7,'m1',10,40,'15:00'],[0,'m2',12,30,'14:00']].map(([n,module,capacity,price,time],i)=>{
  let tr=trainers[n];return {id:'date'+i,trainerId:tr.id,module,city:tr.city,zip:tr.zip,address:'Espace de formation · Salle '+(i+1),date:after(7+i*5),time,price,capacity,notes:'Prévoyez une tenue confortable et une bouteille d’eau. Accueil quinze minutes avant le début du stage.',status:'published'}
 })
 const registrations=['Alex Millet','Lou Bertin','Marc Rivière'].map((name,i)=>({name,id:'ex'+i,stageId:'date0',email:'test'+i+'@example.invalid',phone:'',status:'confirmed',createdAt:new Date().toISOString()}))
 return {trainers,stages,registrations,requests:[]}
}
