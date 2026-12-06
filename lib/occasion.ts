import type {GooglePlace} from './google-places';
export type Occasion='all'|'date'|'friends'|'solo'|'brunch'|'study'|'night'|'relax'|'work';
export const OCCASIONS:{id:Occasion;label:string}[]=[
 {id:'all',label:'Όλες'}, {id:'date',label:'Ραντεβού'}, {id:'friends',label:'Παρέα'},
 {id:'solo',label:'Μόνος/η'}, {id:'brunch',label:'Brunch'}, {id:'study',label:'Διάβασμα'}, {id:'night',label:'Βραδινή έξοδος'}, {id:'relax',label:'Χαλάρωση'}, {id:'work',label:'Δουλειά'}
];
/** Match the selected occasion against the demo venue's explicit signals. */
export function matchesOccasion(p:GooglePlace,o:Occasion):boolean{
 const tags:string[]=p.tasteTags??[];
 const any=(...xs:string[])=>xs.some(x=>tags.includes(x));
 switch(o){
  case 'all':return true;
  case 'date':return any('romantic','intimate','elegant','low-light');
  case 'friends':return p.goodForGroups===true||any('groups','social');
  case 'solo':return any('quiet','specialty','minimal','casual','cozy');
  case 'relax':return any('cozy','quiet','garden','casual');
  case 'work':return p.category==='cafe'&&any('quiet','specialty','minimal');
  case 'brunch':return p.servesBrunch===true||any('brunch');
  case 'study':return p.category==='cafe'&&any('quiet','specialty','minimal');
  case 'night':return p.category==='bar'||any('nightlife','live-music');
 }
}

/** All active occasions must match; an empty selection means no occasion restriction. */
export function matchesOccasions(p:GooglePlace,selected:readonly Occasion[]):boolean{return selected.every(o=>matchesOccasion(p,o));}
export function toggleOccasion(selected:Occasion[],next:Occasion):Occasion[]{return next==='all'?[]:selected.includes(next)?selected.filter(o=>o!==next):[...selected.filter(o=>o!=='all'),next];}

export const ACTIVITY_OPTIONS:Occasion[]=['night','study','work','relax','brunch'];
export const COMPANY_OPTIONS:Occasion[]=['date','friends','solo'];
/** A group represents alternatives; different groups must all match. */
export function matchesDiscoverOccasions(p:GooglePlace,selected:readonly Occasion[]):boolean{
 const groups=[ACTIVITY_OPTIONS,COMPANY_OPTIONS];
 return groups.every(group=>{const active=selected.filter(o=>group.includes(o));return !active.length||active.some(o=>matchesOccasion(p,o));});
}
