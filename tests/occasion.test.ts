import assert from 'node:assert/strict';
import {test} from 'node:test';
import {matchesOccasion,matchesOccasions,toggleOccasion} from '../lib/occasion';
import {getDemoPlaces} from '../lib/demo-places';
import {DEFAULT_AREA} from '../lib/places';
test('occasion filters match meaningful subsets of demo venues',()=>{
 const places=getDemoPlaces(DEFAULT_AREA);
 assert.equal(places.filter(p=>matchesOccasion(p,'all')).length,places.length);
 for(const occasion of ['date','friends','brunch','study','night'] as const){
  const count=places.filter(p=>matchesOccasion(p,occasion)).length;
  assert.ok(count>0&&count<places.length);
 }
 assert.ok(places.filter(p=>matchesOccasion(p,'study')).every(p=>p.category==='cafe'));
});

test('occasion chips combine with AND and reset independently',()=>{
 const p=getDemoPlaces(DEFAULT_AREA);
 const selected=toggleOccasion(toggleOccasion([],'date'),'night');
 assert.deepEqual(selected,['date','night']);
 const result=p.filter(x=>matchesOccasions(x,selected));
 assert.ok(result.length>0&&result.every(x=>matchesOccasion(x,'date')&&matchesOccasion(x,'night')));
 assert.deepEqual(toggleOccasion(selected,'date'),['night']);
 assert.deepEqual(toggleOccasion(selected,'all'),[]);
});
