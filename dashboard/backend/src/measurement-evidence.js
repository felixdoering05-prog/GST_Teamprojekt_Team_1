// Deterministic evidence shared by the chat tool and the reviewed analysis.
const {METRIC_META,evaluateValue}=require('./twin/thresholdRules');
const round=(value,digits=3)=>Number(value.toFixed(digits));
function trend(points){
 if(points.length<3)return null;
 const sorted=[...points].sort((a,b)=>Date.parse(a.measured_at)-Date.parse(b.measured_at));
 const t0=Date.parse(sorted[0].measured_at),xs=sorted.map(p=>(Date.parse(p.measured_at)-t0)/3600000),ys=sorted.map(p=>p.value);
 if(!xs.every(Number.isFinite)||!ys.every(Number.isFinite))return null;
 const n=xs.length,mx=xs.reduce((a,b)=>a+b,0)/n,my=ys.reduce((a,b)=>a+b,0)/n;
 const sxx=xs.reduce((a,x)=>a+(x-mx)**2,0);if(!(sxx>0))return null;
 const slope=xs.reduce((a,x,i)=>a+(x-mx)*(ys[i]-my),0)/sxx,span=xs.at(-1),change=slope*span;
 return {per_hour:round(slope),change_over_window:round(change,2),direction:Math.abs(change)<Math.max(Math.abs(my)*0.02,0.1)?'stabil':change>0?'steigend':'fallend',window_hours:round(span,1)};
}
function stats(points,metric,thresholds){
 const values=points.map(p=>p.value),last=points.at(-1),counts={warning:0,critical:0};
 for(const point of points){const level=evaluateValue(metric,point.value,{[metric]:thresholds})?.level;if(level in counts)counts[level]++;}
 const gaps=points.slice(1).map((p,i)=>(Date.parse(p.measured_at)-Date.parse(points[i].measured_at))/60000);
 return {count:points.length,min:Math.min(...values),max:Math.max(...values),mean:round(values.reduce((a,b)=>a+b,0)/values.length),first_at:points[0].measured_at,last_at:last.measured_at,last:{value:last.value,at:last.measured_at},threshold_breaches:counts,
  largest_gap_minutes:gaps.length?round(Math.max(...gaps),1):null};
}
function measurementEvidence(snapshot,{now=Date.now()}={}){
 return Object.keys(METRIC_META).map(metric=>{
  const all=snapshot.measurements.filter(p=>p.metric===metric);
  const points=all.filter(p=>p.quality==='ok'&&Number.isFinite(p.value)&&Number.isFinite(Date.parse(p.measured_at))&&Date.parse(p.measured_at)<=now+300000).sort((a,b)=>Date.parse(a.measured_at)-Date.parse(b.measured_at));
  const thresholds=snapshot.thresholds[metric]||null,groups=new Map();
  for(const p of points){const key=p.sensor_id||null;const group=groups.get(key)||[];group.push(p);groups.set(key,group);}
  const common={metric,label:METRIC_META[metric].label,unit:METRIC_META[metric].unit,count:points.length,excluded_count:all.length-points.length,thresholds,threshold_basis:'Projektkonfiguration, keine Normprüfung'};
  if(!points.length)return {...common,sensor_count:0,trend:null,per_sensor:[]};
  const perSensor=[...groups].filter(([id])=>id).map(([sensor_id,rows])=>({sensor_id,...stats(rows,metric,thresholds),trend:trend(rows)})).sort((a,b)=>b.threshold_breaches.critical-a.threshold_breaches.critical||b.threshold_breaches.warning-a.threshold_breaches.warning||b.last_at.localeCompare(a.last_at)||a.sensor_id.localeCompare(b.sensor_id));
  return {...common,...stats(points,metric,thresholds),sensor_count:perSensor.length,
   trend:groups.size===1&&groups.keys().next().value?trend(points):null,
   trend_basis:groups.size===1?'Einzelner Sensor im erfassten Ausschnitt':'Kein gemeinsamer Trend: mehrere oder unbekannte Sensoren',
   per_sensor:perSensor.slice(0,20),sensors_omitted:Math.max(0,perSensor.length-20),
   sampling_note:'Sensorliste priorisiert kritische und warnende Messpunkte, danach Aktualität. Anzahlen beziehen sich auf Messpunkte, nicht auf Dauer oder Raumbelegung. Abstände und Ausschnitt können unregelmäßig sein; keine Prognose.'};
 });
}
module.exports={measurementEvidence,trend};
