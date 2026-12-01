import { Box3, DoubleSide, EdgesGeometry, Group, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial, Vector3 } from 'three';
import { bimStoreys, mountBimStoreys, storeyLabel, storeySlice } from './bim-storeys.js';
import { makeFloorPlan, readRoomFootprints, roomOverlayGeometry } from './room-floor-geometry.js';
import { ROOM_NO_DATA, roomHeatColor } from './room-heat-colors.js';

export function mountRoomHeatView({ api, modelID, scene, root, spatial, storeys, elementTypes, renderer, campus, fullBounds, motion, fit, render }) {
  const roomsByFloor = readRoomFootprints(api, modelID, spatial, root.matrixWorld);
  const roomBases = new Map([...roomsByFloor].map(([id, rooms]) => [id, rooms.map(room => room.base)]));
  const geometryIDs = new Set(storeys.map(floor => floor.id));
  const roomOnlyStoreys = spatial.storeys.filter(floor => roomBases.has(floor.id) && !geometryIDs.has(floor.id))
    .map(floor => ({ ...floor, base: Math.min(...roomBases.get(floor.id)), top: Infinity }));
  const floors = bimStoreys([...storeys, ...roomOnlyStoreys], roomBases, campus, { modelStoreys: spatial.storeys })
    .map(floor => ({ ...floor, rooms: roomsByFloor.get(floor.id) ?? [] }));
  const boundsByMesh = new Map(root.children.map(mesh => [mesh, new Box3().setFromObject(mesh)]));
  const floorView = mountBimStoreys({ root, floors, renderer, fullBounds, boundsByMesh, render, motion });
  const overlays = new Group();
  scene.add(overlays);
  const material = new MeshBasicMaterial({ color: ROOM_NO_DATA, side: DoubleSide, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -1 });
  const selectionMaterial = new LineBasicMaterial({ color: '#172c40', toneMapped: false });
  const selection = new LineSegments(undefined, selectionMaterial);
  selection.visible = false;
  selection.position.y = .008;
  scene.add(selection);
  const readout = document.createElement('div');
  readout.id = 'room-heat-readout';
  readout.setAttribute('role', 'status');
  readout.hidden = true;
  document.body.append(readout);
  const cachedPlans = new Map();
  const send = (type, data) => window.parent.postMessage({ type, ...data }, location.origin);
  let activeFloor, activeRoom;

  function clearOverlays() {
    for (const mesh of [...overlays.children]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
      overlays.remove(mesh);
    }
  }

  function showFloor(floor) {
    activeFloor = floor;
    clearOverlays();
    selection.visible = false;
    floorView.setView(floor, false);
    for (const room of floor.rooms) {
      const overlay = new Mesh(roomOverlayGeometry(room), material.clone());
      overlay.userData.roomID = room.id;
      overlays.add(overlay);
    }
    if (!cachedPlans.has(floor.id)) {
      const storey = { ...floor, cut: storeySlice(floors, floor).top };
      cachedPlans.set(floor.id, makeFloorPlan(storey, root.children, boundsByMesh, elementTypes));
    }
    fitFloor(false);
    send('d21-room-heat-plan', { floorId: floor.id, plan: cachedPlans.get(floor.id) });
  }

  function fitFloor(top) {
    if (!activeFloor) return fit(top);
    const plan = cachedPlans.get(activeFloor.id);
    if (!plan) return fit(top, floorView.bounds());
    const [x, z, width, depth] = plan.viewBox;
    const slice = storeySlice(floors, activeFloor);
    fit(top, new Box3(new Vector3(x, slice.bottom, z), new Vector3(x + width, slice.top, z + depth)));
  }

  function receive(event) {
    if (event.source !== window.parent || event.origin !== location.origin || event.data?.type !== 'd21-room-heat-state') return;
    const { floorId, roomId, values, roomLabel } = event.data;
    const floor = floors.find(item => item.id === floorId);
    if (!floor) return;
    const changedFloor = activeFloor !== floor;
    if (changedFloor) showFloor(floor);
    const selectedMesh = overlays.children.find(mesh => mesh.userData.roomID === roomId);
    for (const mesh of overlays.children) {
      mesh.material.color.set(roomHeatColor(values?.[mesh.userData.roomID]));
    }
    if (changedFloor || activeRoom !== roomId) {
      selection.geometry.dispose();
      if (selectedMesh) selection.geometry = new EdgesGeometry(selectedMesh.geometry);
      selection.visible = Boolean(selectedMesh);
      activeRoom = roomId;
    }
    const value = values?.[roomId];
    readout.hidden = !selectedMesh;
    readout.textContent = selectedMesh ? `Raum ${roomLabel} · ${Number.isFinite(value) ? value.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' °C' : 'Kein Messwert'}` : '';
    render();
  }

  window.addEventListener('message', receive);
  send('d21-room-heat-floors', {
    floors: floors.map(floor => ({
      id: floor.id, name: storeyLabel(floor), rooms: floor.rooms.map(({ id, number, globalIds }) => ({ id, number, globalIds })),
    })),
  });
  return {
    fit: fitFloor,
    pick(ray) {
      const room = ray.intersectObjects(overlays.children, false)[0]?.object.userData.roomID;
      if (room === undefined || !activeFloor) return;
      send('d21-room-heat-selected', { floorId: activeFloor.id, roomId: room === activeRoom ? null : room });
    },
    dispose() {
      window.removeEventListener('message', receive);
      clearOverlays();
      material.dispose();
      selection.geometry.dispose();
      selectionMaterial.dispose();
      scene.remove(selection);
      readout.remove();
      scene.remove(overlays);
    },
  };
}
