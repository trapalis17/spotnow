import assert from 'node:assert/strict';
import {test} from 'node:test';
import {matchesOccasion} from '../lib/occasion';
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
