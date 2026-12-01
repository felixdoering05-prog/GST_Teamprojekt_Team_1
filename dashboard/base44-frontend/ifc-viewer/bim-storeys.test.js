import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Box3, BoxGeometry, Group, Mesh, MeshBasicMaterial, Vector3 } from 'three';
import { bimStoreys, mountBimStoreys, storeySlice } from './bim-storeys.js';
import { makeFloorPlan } from './room-floor-geometry.js';

test('campus storeys use the room floor datum and exclude IFC reference levels', () => {
  const storeys = [
    { id: 1, name: 'KG', base: -3, top: -.25 },
    { id: 2, name: 'UK BP EG', base: -.25, top: 0 },
    { id: 3, name: 'EG', base: -.3, top: 3.6 },
    { id: 4, name: '1. OG', base: 3.4, top: 6.9 },
  ];
  const roomBases = new Map([[1, [-2.5]], [3, [.12, 0, 0]], [4, [3.6]]]);
  const floors = bimStoreys(storeys, roomBases, true);
  assert.deepEqual(floors.map(({ id, base }) => [id, base]), [[1, -2.5], [3, 0], [4, 3.6]]);
  assert.deepEqual(storeySlice(floors, floors[1]), { bottom: -.36, top: 1.55 });
  assert.deepEqual(bimStoreys(storeys, roomBases, false).map(floor => floor.id), [1, 3, 4]);
  assert.equal(bimStoreys(storeys, roomBases, false, { includeReferenceLevels: true }).length, 4);
});

test('the D21 floor selector lists the building floors and the roof in both model modes', () => {
  const storeys = [
    ['KG', -2.5], ['Flur Hof', -1.46], ['Flur Straßenseite', -1.1], ['UK BP EG', -.27],
    ['EG', 0], ['UK BP Treppenhaus 1 OG', 3.62], ['1.OG', 3.81], ['Sanitär 1.OG', 5.31],
    ['2. OG', 7.58], ['Treppenebene 2 3 OG', 9.98], ['3. OG', 11.45], ['Bedachung', 11.55],
    ['Attika', 11.75], ['UK DeckeTreppenhaus 3.OG', 14.36], ['OK Treppenhaus 3. OG', 14.62],
    ['Dach', 14.79], ['Aufzugsüberfahrt', 15.2],
  ].map(([name, elevation], id) => ({ id, name, elevation, base: elevation - .12, top: elevation + .5 }));
  const roomBases = new Map([
    [0, [-2.5]], [4, [0]], [6, [3.81]], [8, [7.58]], [10, [11.45]],
  ]);
  for (const campus of [false, true]) {
    const names = bimStoreys(storeys, roomBases, campus).map(floor => floor.name);
    assert.deepEqual(names, ['KG', 'EG', '1.OG', '2. OG', '3. OG', 'Dach']);
  }
});

test('IFC roof elevations can cap the menu even when the roof has no floor geometry', () => {
  const storeys = [
    { id: 1, name: 'Lower mezzanine', elevation: 3, base: 2.8, top: 6 },
    { id: 2, name: 'Mechanical level', elevation: 11, base: 8, top: 12 },
  ];
  assert.deepEqual(bimStoreys(storeys, new Map(), false).map(floor => floor.id), [1, 2]);
  const roof = { id: 3, name: 'A-90', longName: 'Roof Level', elevation: 10 };
  assert.deepEqual(bimStoreys(storeys, new Map(), false, { modelStoreys: [...storeys, roof] }).map(floor => floor.id), [1]);
});

test('the roof also caps storeys when only geometry supplies their heights', () => {
  const floors = [
    { id: 1, name: 'Dachgeschoss', base: 8, top: 10.1 },
    { id: 2, name: 'Dach', base: 10, top: 10.4 },
    { id: 3, name: 'Upper service level', base: 11, top: 11.4 },
  ];
  assert.deepEqual(bimStoreys(floors, new Map(), false).map(floor => floor.id), [1, 2]);
});

test('a roof without rooms still has a plan of its own geometry', () => {
  const floor = { id: 2, name: 'A-90', longName: 'Roof Level', base: 6, cut: 7, rooms: [] };
  const geometry = new BoxGeometry(10, .2, 8);
  const material = new MeshBasicMaterial();
  const roof = new Mesh(geometry, material);
  roof.userData.storey = floor.id;
  roof.position.y = 6;
  const upper = new Mesh(geometry, material);
  upper.userData.storey = 3;
  upper.position.set(15, 7, 0);
  for (const mesh of [roof, upper]) mesh.updateMatrixWorld(true);

  const plan = makeFloorPlan(floor, [roof, upper], new Map(), new Map());
  assert.deepEqual(plan.viewBox, [-6, -5, 12, 10]);
  assert.ok(plan.details.length > 0);
  assert.deepEqual(plan.rooms, []);
  geometry.dispose(); material.dispose();
});

test('a storey cut hides the other levels while preserving local and shared element visibility', () => {
  const floors = [{ id: 1, base: 0, top: 3 }, { id: 2, base: 3, top: 6 }, { id: 3, base: 6, top: 9 }];
  const root = new Group(), roomEffects = new Group();
  const geometry = new BoxGeometry(2, 2, 2), material = new MeshBasicMaterial();
  const meshes = floors.map(floor => {
    const mesh = new Mesh(geometry, material);
    mesh.position.y = floor.base + 1;
    mesh.userData = { storey: floor.id, basePosition: mesh.position.clone() };
    root.add(mesh);
    return mesh;
  });
  meshes[0].scale.y = 1.9;
  meshes[0].visible = false;
  const renderer = { clippingPlanes: [], shadowMap: {} };
  const view = mountBimStoreys({
    root, roomEffects, floors, renderer, fullBounds: new Box3().setFromObject(root),
    boundsByMesh: new Map(), render() {}, motion: { matches: true },
  });
  view.setView(floors[1], false);
  assert.deepEqual(meshes.map(mesh => mesh.layers.isEnabled(0)), [false, true, false]);
  assert.equal(view.canPick({ object: meshes[1], point: new Vector3(0, 4, 0) }), true);
  assert.equal(view.canPick({ object: meshes[1], point: new Vector3(0, 5, 0) }), false);
  assert.equal(view.canPick({ object: meshes[2], point: new Vector3(0, 4, 0) }), false);
  view.setView(floors[1], true);
  assert.equal(meshes[0].position.y, 1);
  assert.ok(meshes[1].position.y > 7);
  assert.equal(meshes[2].position.y, 7);
  assert.equal(renderer.clippingPlanes.length, 0);
  view.setView(null, true);
  assert.ok(meshes[2].position.y > 7);
  assert.equal(renderer.clippingPlanes.length, 0);
  view.setView(null, false);
  assert.deepEqual(meshes.map(mesh => mesh.layers.isEnabled(0)), [true, true, true]);
  assert.equal(meshes[2].position.y, 7);
  assert.equal(meshes[0].visible, false);
  geometry.dispose(); material.dispose();
});
