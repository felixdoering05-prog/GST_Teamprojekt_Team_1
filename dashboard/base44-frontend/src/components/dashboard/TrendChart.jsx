import { Area, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { TREND_RANGES, averagingLabel, dashboardTrend } from '@/lib/dashboardTrend';
import SourceBadge from '@/components/SourceBadge';

export default function TrendChart({
  data = [], start, end, hours = 14, demoShare = 0, description, range, onRangeChange, stepHours = 1, busy = false,
}) {
  const span=Date.parse(end)-Date.parse(start);
  const days=Number.isFinite(span)&&span>36*3600000;
  // Kurze Zeiträume: Uhrzeit; ab anderthalb Tagen: Datum, im Tooltip zusätzlich die Uhrzeit (außer bei Tagesmitteln).
  const timeLabel=value=>days?new Date(Number(value)).toLocaleDateString('de-DE',{day:'2-digit',month:'2-digit'})
    :new Date(Number(value)).toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'});
  const tooltipLabel=value=>new Date(Number(value)).toLocaleString('de-DE',stepHours>=24?{day:'2-digit',month:'2-digit',year:'numeric'}
    :{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
  const plotted=dashboardTrend(data,start,end,stepHours);
  const selected=TREND_RANGES.find(item=>item.value===range);
  const title=selected?.title||`Verlauf der letzten ${hours} Stunden`;
  const text=description||`${averagingLabel(stepHours)} der ausgewählten Gebäude`;
  const dots=plotted.length<=48?{r:2}:false;
  // Ab anderthalb Tagen höchstens ein Achsenwert je Kalendertag, sonst stünde dasselbe Datum mehrfach da.
  const dayTicks=days?plotted.filter((row,i)=>i===0||new Date(row.time).toDateString()!==new Date(plotted[i-1].time).toDateString()).map(row=>row.time):undefined;
  const hasValues=plotted.some(row=>row.temperature!=null||row.co2!=null);
  return (
    <div className="surface overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-4">
        <div>
          <h3 className="text-sm font-semibold text-foreground">{title}</h3>
          <p className="mt-0.5 text-xs text-muted-foreground">{text}</p>
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          {onRangeChange && <div role="group" aria-label="Zeitraum des Verlaufs" className="grid w-full grid-cols-5 rounded-full border border-border bg-background/60 p-0.5 sm:inline-flex sm:w-auto">
            {TREND_RANGES.map(item => <button key={item.value} type="button" aria-pressed={range===item.value} disabled={busy}
              onClick={() => range!==item.value && onRangeChange(item.value)}
              className={`min-h-8 whitespace-nowrap rounded-full px-1.5 text-xs sm:px-3 font-medium transition-colors disabled:cursor-wait ${range===item.value?'bg-primary text-primary-foreground':'text-muted-foreground hover:text-foreground'}`}>{item.label}</button>)}
          </div>}
          {hasValues && (demoShare>0 && demoShare<1 ? <span className="text-xs text-muted-foreground">Echt und Demo</span> : <SourceBadge source={demoShare===1?'demo':'real'}/>)}
        </div>
      </div>
      <div className={`h-[280px] w-full px-2 py-4 transition-opacity sm:px-4 ${busy?'opacity-50':''}`} aria-busy={busy}>
        {!hasValues ? (
          <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
            Noch keine Messwerte im Betrachtungszeitraum.
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={plotted} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
              <defs>
                <linearGradient id="tempFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#6f835d" stopOpacity={0.26} />
                  <stop offset="100%" stopColor="#6f835d" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#d0cec4" vertical={false} />
              <XAxis dataKey="time" type="category" ticks={dayTicks} tickFormatter={timeLabel} tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={false} interval="preserveStartEnd" />
              <YAxis yAxisId="temp" domain={[15, 30]} tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={false} width={44} />
              <YAxis yAxisId="co2" orientation="right" domain={[300, 1700]} tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={false} width={52} />
              <Tooltip
                contentStyle={{ borderRadius: 12, border: '1px solid #e2e8f0', fontSize: 12, boxShadow: '0 12px 24px -16px rgba(15,23,42,0.35)' }}
                labelFormatter={tooltipLabel}
                formatter={(value, name) => [name === 'Temperatur' ? `${value} °C` : `${value} ppm`, name]}
              />
              <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
              <Area connectNulls={false} yAxisId="temp" type="monotone" dataKey="temperature" name="Temperatur" stroke="#63764f" strokeWidth={2} fill="url(#tempFill)" dot={dots} />
              <Line connectNulls={false} yAxisId="co2" type="monotone" dataKey="co2" name="CO₂" stroke="#aa7d5d" strokeWidth={2} dot={dots} />
            </ComposedChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}
