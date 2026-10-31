// Compass names for views from the site's north.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { compassOf, sideName, elevationCaption, hasNorth } from '../../src/compass.js';

const site = (north = 0) => ({ site: { lat: 44.9, lon: -123.0, north } });

test('without a site, views keep Front/Back/Left/Right', () => {
  assert.equal(hasNorth({}), false);
  assert.equal(sideName({}, 'front'), null);
});

test('north up the green axis: Front is the south side', () => {
  const s = site(0);
  assert.deepEqual(['front', 'back', 'left', 'right'].map((v) => sideName(s, v)), ['South', 'North', 'West', 'East']);
  assert.equal(sideName(s, 'top'), null);
});

test('a rotated north renames the sides', () => {
  assert.equal(sideName(site(90), 'front'), 'West');
  assert.equal(sideName(site(-90), 'front'), 'East');
  assert.equal(sideName(site(30), 'front'), 'Southwest');
  assert.equal(sideName(site(15), 'front'), 'South');
});

test('a level camera gets an elevation caption; a steep one does not', () => {
  const pose = (dir) => { const c = new THREE.PerspectiveCamera(); c.up.set(0, 0, 1); c.position.set(0, 0, 0); c.lookAt(new THREE.Vector3(...dir)); return { q: c.quaternion.toArray() }; };
  assert.equal(elevationCaption(site(0), pose([0, 1, 0])), 'South elevation'); // looking north from the south side
  assert.equal(elevationCaption(site(0), pose([-1, 0, 0.1])), 'East elevation');
  assert.equal(elevationCaption(site(0), pose([0, 1, -1])), null);
  assert.equal(elevationCaption({}, pose([0, 1, 0])), null);
});
