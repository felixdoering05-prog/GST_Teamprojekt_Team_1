import test from 'node:test';
import assert from 'node:assert/strict';
import { averagingLabel, dashboardTrend, isTrendRange } from './dashboardTrend.js';

test('async or malformed responses leave the chart in its empty state',()=>{
  const start='2026-11-30T06:25:00Z',end='2026-11-30T20:25:00Z';
  for(const rows of [undefined,null,{},'[]']) assert.deepEqual(dashboardTrend(rows,start,end),[]);
  assert.deepEqual(dashboardTrend([],undefined,undefined),[]);
  assert.deepEqual(dashboardTrend([],end,start),[]);
});

test('the 14-hour window keeps gaps and only accepts finite readings',()=>{
  const start='2026-11-30T06:25:00Z',end='2026-11-30T20:25:00Z';
  const points=dashboardTrend([
    null,{t:'invalid',co2:444},
    {t:'2026-11-30T06:00:00Z',temperature:22},
    {t:'2026-11-30T19:00:00Z',temperature:Infinity,co2:650},
    {t:'2026-11-30T20:00:00Z',temperature:21},
  ],start,end);
  assert.equal(points.length,15);
  assert.deepEqual(points[0],{time:Date.parse(start),temperature:22,co2:null});
  assert.equal(points[1].temperature,null);
  assert.deepEqual(points.at(-2),{time:Date.parse('2026-11-30T19:00:00Z'),temperature:null,co2:650});
  assert.equal(points.at(-1).temperature,21);
});

test('longer ranges use coarser buckets and the 2000-point guard',()=>{
  const start='2026-11-01T00:00:00Z',end='2026-12-01T00:00:00Z';
  const points=dashboardTrend([{t:'2026-11-15T06:00:00Z',temperature:20},{t:'2026-11-15T09:00:00Z',co2:500}],start,end,6);
  assert.equal(points.length,121);
  const bucket=points.find(p=>p.time===Date.parse('2026-11-15T06:00:00Z'));
  assert.deepEqual(bucket,{time:Date.parse('2026-11-15T06:00:00Z'),temperature:null,co2:500});
  assert.equal(dashboardTrend([],'2020-01-01T00:00:00Z',end,1).length,0);
  assert.equal(dashboardTrend([],'2022-01-01T00:00:00Z',end,24).length,1796);
  assert.equal(dashboardTrend([],start,end,0).length,0);
  assert.equal(averagingLabel(1),'Stundenmittel');assert.equal(averagingLabel(6),'Mittel je 6 Stunden');assert.equal(averagingLabel(24),'Tagesmittel');
  assert.ok(isTrendRange('7d'));assert.ok(!isTrendRange('14h'));
});
