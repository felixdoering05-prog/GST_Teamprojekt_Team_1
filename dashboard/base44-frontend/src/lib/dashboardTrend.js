const HOUR = 3600000;
const MAX_HOURS = 168;

function metricValue(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export function dashboardTrend(data, start, end) {
  const from = Date.parse(start), to = Date.parse(end);
  if (!Array.isArray(data) || !Number.isFinite(from) || !Number.isFinite(to) || to<=from || to-from>MAX_HOURS*HOUR) return [];
  const firstHour = Math.floor(from/HOUR)*HOUR;
  const buckets = new Map();
  for (const row of data) {
    if (!row || typeof row.t !== 'string') continue;
    const time = Math.floor(Date.parse(row.t)/HOUR)*HOUR;
    if (time>=firstHour && time<=to) buckets.set(time,{
      temperature:metricValue(row.temperature),co2:metricValue(row.co2)
    });
  }
  const points = [];
  for (let hour=firstHour;hour<=to;hour+=HOUR) {
    points.push({time:Math.max(hour,from),temperature:null,co2:null,...buckets.get(hour)});
  }
  return points;
}
