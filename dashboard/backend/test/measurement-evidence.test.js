const {test}=require('node:test');
const assert=require('node:assert/strict');
const {measurementEvidence}=require('../src/measurement-evidence');
const {DEFAULT_THRESHOLDS}=require('../src/twin/thresholdRules');
const now=Date.parse('2026-12-01T12:00:00Z');
const point=(sensor_id,hour,value,extra={})=>({sensor_id,metric:'temperature',value,quality:'ok',measured_at:`2026-12-01T${String(hour).padStart(2,'0')}:00:00Z`,...extra});
const evidence=measurements=>measurementEvidence({measurements,thresholds:DEFAULT_THRESHOLDS},{now})[0];
test('changing sensor mix cannot masquerade as a rising building temperature',()=>{
 const result=evidence([point('cold',6,18),point('cold',7,18),point('cold',8,18),point('warm',9,27),point('warm',10,27),point('warm',11,27)]);
 assert.equal(result.trend,null);assert.equal(result.sensor_count,2);
 assert.deepEqual(result.per_sensor.map(s=>s.trend.direction),['stabil','stabil']);
 assert.equal(result.threshold_breaches.warning,6);assert.equal(result.threshold_breaches.critical,0);
});
test('single-sensor chronological trend, gaps and critical counts are calculated by server',()=>{
 const result=evidence([point('a',11,29),point('a',7,25),point('a',9,27)]);
 assert.equal(result.trend.per_hour,1);assert.equal(result.first_at,'2026-12-01T07:00:00Z');
 assert.equal(result.last.value,29);assert.equal(result.largest_gap_minutes,120);
 assert.deepEqual(result.threshold_breaches,{warning:1,critical:1});
});
test('bad quality, invalid numbers and future timestamps do not influence findings',()=>{
 const result=evidence([point('a',10,21),point('a',11,99,{quality:'verdaechtig'}),point('a',13,99),point('a',9,NaN),point('a',9,100,{measured_at:'not a date'})]);
 assert.equal(result.count,1);assert.equal(result.excluded_count,4);assert.equal(result.mean,21);assert.equal(result.trend,null);
});
test('missing values and unknown sensor identity do not imply a trend or zero temperature',()=>{
 const empty=evidence([]);assert.equal(empty.count,0);assert.equal(empty.mean,undefined);assert.equal(empty.trend,null);
 assert.equal(evidence([point(null,8,20),point(null,9,21),point(null,10,22)]).trend,null);
});
test('per-sensor evidence is bounded and explicitly reports omitted sensors',()=>{
 const result=evidence(Array.from({length:25},(_,i)=>point(String(i),10,20)));
 assert.equal(result.sensor_count,25);assert.equal(result.per_sensor.length,20);assert.equal(result.sensors_omitted,5);
});
