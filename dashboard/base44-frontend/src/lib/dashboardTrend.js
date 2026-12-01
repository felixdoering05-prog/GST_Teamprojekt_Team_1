const HOUR = 3600000;
const MAX_POINTS = 2000;

/** Wählbare Zeiträume des Raumklima-Verlaufs (Server: Measurement/dashboard, Feld range). */
export const TREND_RANGES = [
  { value: '12h', label: '12 Std', title: 'Verlauf der letzten 12 Stunden' },
  { value: '24h', label: '24 Std', title: 'Verlauf der letzten 24 Stunden' },
  { value: '7d', label: '7 Tage', title: 'Verlauf der letzten 7 Tage' },
  { value: '30d', label: '30 Tage', title: 'Verlauf der letzten 30 Tage' },
  { value: 'max', label: 'Max', title: 'Gesamter Verlauf' },
];
export const DEFAULT_TREND_RANGE = '24h';
export const isTrendRange = value => TREND_RANGES.some(range => range.value === value);

/** Beschreibung der Mittelung je Punkt, z. B. „Stundenmittel“. */
export function averagingLabel(stepHours = 1) {
  if (stepHours >= 24) return 'Tagesmittel';
  if (stepHours <= 1) return 'Stundenmittel';
  return `Mittel je ${stepHours} Stunden`;
}

function metricValue(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/**
 * Lückenlose Zeitachse von start bis end in Schritten von stepHours; fehlende Abschnitte bleiben null,
 * damit das Diagramm Lücken zeigt statt Werte zu verbinden.
 */
export function dashboardTrend(data, start, end, stepHours = 1) {
  const from = Date.parse(start), to = Date.parse(end), step = Number(stepHours) * HOUR;
  if (!Array.isArray(data) || !Number.isFinite(from) || !Number.isFinite(to) || to<=from
    || !Number.isFinite(step) || step<HOUR || (to-from)/step>MAX_POINTS) return [];
  const first = Math.floor(from/step)*step;
  const buckets = new Map();
  for (const row of data) {
    if (!row || typeof row.t !== 'string') continue;
    const time = Math.floor(Date.parse(row.t)/step)*step;
    if (time>=first && time<=to) buckets.set(time,{
      temperature:metricValue(row.temperature),co2:metricValue(row.co2)
    });
  }
  const points = [];
  for (let time=first;time<=to;time+=step) {
    points.push({time:Math.max(time,from),temperature:null,co2:null,...buckets.get(time)});
  }
  return points;
}
