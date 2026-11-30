import { ROOM_HEAT_STOPS, roomHeatColor } from '../../ifc-viewer/room-heat-colors.js';

const RASTER_SIDE = 400;
const PALETTE_STEPS = 255;
const low = ROOM_HEAT_STOPS[0].value;
const span = ROOM_HEAT_STOPS.at(-1).value - low;
const colors = Array.from({ length: PALETTE_STEPS + 1 }, (_, step) => {
  const hex = roomHeatColor(low + span * step / PALETTE_STEPS);
  return [1, 3, 5].map(offset => parseInt(hex.slice(offset, offset + 2), 16));
});

export function roomHeatField(plan, current) {
  const sources = plan.rooms.filter(room => room.path && Number.isFinite(current[room.id]?.value));
  const [left, top, planWidth, planHeight] = plan.viewBox;
  if (!sources.length || !(planWidth > 0) || !(planHeight > 0)) return null;

  const resolution = RASTER_SIDE / Math.max(planWidth, planHeight);
  const width = Math.max(1, Math.round(planWidth * resolution));
  const height = Math.max(1, Math.round(planHeight * resolution));
  const scaleX = width / planWidth, scaleY = height / planHeight;
  const sum = new Float32Array(width * height);
  const weights = new Float32Array(sum.length);
  const strength = new Float32Array(sum.length);

  for (const room of sources) {
    // The IFC supplies a point inside the room. A device position within it is unknown.
    const [x, y] = room.label;
    const [minX, minY, maxX, maxY] = room.bounds;
    const centerX = (x - left) * scaleX, centerY = (y - top) * scaleY;
    const radiusX = Math.max(.5, x - minX, maxX - x) * 1.72 * scaleX;
    const radiusY = Math.max(.5, y - minY, maxY - y) * 1.72 * scaleY;
    const value = current[room.id].value;
    const firstX = Math.max(0, Math.floor(centerX - radiusX));
    const firstY = Math.max(0, Math.floor(centerY - radiusY));
    const lastX = Math.min(width - 1, Math.ceil(centerX + radiusX));
    const lastY = Math.min(height - 1, Math.ceil(centerY + radiusY));

    for (let row = firstY; row <= lastY; row++) {
      const dy = (row + .5 - centerY) / radiusY;
      for (let col = firstX; col <= lastX; col++) {
        const dx = (col + .5 - centerX) / radiusX;
        const distance = dx * dx + dy * dy;
        if (distance >= 1) continue;
        const influence = (1 - distance) ** 2;
        const weight = influence / (distance + .018);
        const index = row * width + col;
        sum[index] += value * weight;
        weights[index] += weight;
        strength[index] = Math.max(strength[index], influence);
      }
    }
  }

  const pixels = new Uint8ClampedArray(sum.length * 4);
  for (let index = 0; index < sum.length; index++) {
    if (!weights[index]) continue;
    const value = sum[index] / weights[index];
    const step = Math.max(0, Math.min(PALETTE_STEPS, Math.round((value - low) / span * PALETTE_STEPS)));
    pixels.set(colors[step], index * 4);
    pixels[index * 4 + 3] = 230 * Math.sqrt(strength[index]);
  }
  return { width, height, pixels, mask: sources.map(room => room.path).join(' '), scaleX, scaleY };
}

export function drawRoomHeatField(canvas, plan, current) {
  const context = canvas?.getContext('2d');
  if (!context) return;
  const field = roomHeatField(plan, current);
  if (!field) {
    context.clearRect(0, 0, canvas.width, canvas.height);
    return;
  }

  const { width, height, pixels, mask, scaleX, scaleY } = field;
  canvas.width = width;
  canvas.height = height;
  context.putImageData(new ImageData(pixels, width, height), 0, 0);
  // Only footprints with a current reading contribute a visible temperature field.
  context.save();
  context.globalCompositeOperation = 'destination-in';
  context.setTransform(scaleX, 0, 0, scaleY, -plan.viewBox[0] * scaleX, -plan.viewBox[1] * scaleY);
  context.fill(new Path2D(mask));
  context.restore();
}
