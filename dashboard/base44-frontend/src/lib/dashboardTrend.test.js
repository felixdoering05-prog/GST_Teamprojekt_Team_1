import test from 'node:test';
import assert from 'node:assert/strict';
import { dashboardTrend } from './dashboardTrend.js';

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
