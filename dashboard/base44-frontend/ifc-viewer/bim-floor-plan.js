import { isRoofStorey, storeySlice } from './bim-storeys.js';
import { makeFloorPlan, readRoomFootprints } from './room-floor-geometry.js';

const svgElement = (tag, attributes) => {
  const element = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  return element;
};

export function mountBimFloorPlan({ api, modelID, spatial, root, floors, boundsByMesh, elementTypes }) {
  const panel = document.querySelector('#bim-plan');
  const scroll = document.querySelector('#bim-plan-scroll');
  const drawing = document.querySelector('#bim-plan-drawing');
  const status = document.querySelector('#bim-plan-status');
  const controls = document.querySelector('#bim-plan-controls');
  const zoomIn = document.querySelector('#plan-zoom-in');
  const zoomOut = document.querySelector('#plan-zoom-out');
  const zoomReset = document.querySelector('#plan-zoom-reset');
  const plans = new Map();
  let roomFootprints;
  let zoom = 1;

  function setZoom(value) {
    const centerX = (scroll.scrollLeft + scroll.clientWidth / 2) / Math.max(1, scroll.scrollWidth);
    const centerY = (scroll.scrollTop + scroll.clientHeight / 2) / Math.max(1, scroll.scrollHeight);
    zoom = value;
    drawing.style.width = drawing.style.height = (zoom * 100) + '%';
    scroll.scrollLeft = centerX * scroll.scrollWidth - scroll.clientWidth / 2;
    scroll.scrollTop = centerY * scroll.scrollHeight - scroll.clientHeight / 2;
    zoomOut.disabled = zoom <= 1;
    zoomIn.disabled = zoom >= 3;
    zoomReset.disabled = zoom === 1;
  }

  function planFor(floor) {
    if (!plans.has(floor.id)) {
      root.updateMatrixWorld(true);
      roomFootprints ??= readRoomFootprints(api, modelID, spatial, root.matrixWorld);
      const storey = { ...floor, cut: storeySlice(floors, floor).top, rooms: roomFootprints.get(floor.id) || [] };
      const projection = isRoofStorey(floor);
      const plan = makeFloorPlan(storey, root.children, boundsByMesh, elementTypes, { projection });
      plans.set(floor.id, plan ?? makeFloorPlan(storey, root.children, boundsByMesh, elementTypes, { projection: true }));
    }
    return plans.get(floor.id);
  }

  zoomIn.onclick = () => setZoom(Math.min(3, zoom + .25));
  zoomOut.onclick = () => setZoom(Math.max(1, zoom - .25));
  zoomReset.onclick = () => setZoom(1);

  return {
    show(floor, name) {
      panel.hidden = false;
      drawing.replaceChildren();
      let plan;
      let message = 'Für dieses Modell ist kein Grundriss verfügbar.';
      try {
        plan = floor && planFor(floor);
      } catch {
        message = 'Der Grundriss konnte nicht geladen werden.';
      }

      status.textContent = plan ? '' : message;
      status.hidden = Boolean(plan);
      scroll.hidden = controls.hidden = !plan;
      if (!plan) return;

      drawing.setAttribute('viewBox', plan.viewBox.join(' '));
      drawing.setAttribute('aria-label', '2D-Grundriss ' + name);
      for (const room of plan.rooms) drawing.append(svgElement('path', { d: room.path, class: 'bim-plan-room' }));
      drawing.append(svgElement('path', { d: plan.details, class: 'bim-plan-detail' }));
      drawing.append(svgElement('path', { d: plan.walls, class: 'bim-plan-wall' }));
      for (const room of plan.rooms) {
        const [left, top, right, bottom] = room.bounds;
        if (right - left < 1.5 || bottom - top < 1.4) continue;
        const [x, y] = room.label;
        const label = svgElement('text', { x, y, class: 'bim-plan-label' });
        label.textContent = room.number;
        drawing.append(label);
      }
      setZoom(1);
    },
    hide() { panel.hidden = true; },
  };
}
