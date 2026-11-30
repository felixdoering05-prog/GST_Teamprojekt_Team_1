import { Area, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import SourceBadge from '@/components/SourceBadge';

export default function TrendChart({
  data = [], start, end, hours = 14, demoShare = 0, description = 'Stundenmittel der ausgewählten Gebäude',
}) {
  const from=Date.parse(start), to=Date.parse(end);
  const timeLabel=value=>new Date(value).toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'});
  const hour=3600000;
  const buckets=new Map(data.map(row=>[Date.parse(row.t),row]));
  const plotted=[];
  if(Number.isFinite(from) && Number.isFinite(to)){
    for(let time=Math.floor(from/hour)*hour;time<=to;time+=hour){
      plotted.push({...buckets.get(time),time:Math.max(time,from)});
    }
  }
  const hasValues=plotted.some(row=>row.temperature!=null||row.co2!=null);
  return (
    <div className="surface overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-4">
        <div>
          <h3 className="text-sm font-semibold text-foreground">{`Verlauf der letzten ${hours} Stunden`}</h3>
          <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>
        </div>
        {hasValues && (demoShare>0 && demoShare<1 ? <span className="text-xs text-muted-foreground">Echt und Demo</span> : <SourceBadge source={demoShare===1?'demo':'real'}/>)}
      </div>
      <div className="h-[280px] w-full px-2 py-4 sm:px-4">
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
              <XAxis dataKey="time" type="number" domain={[from,to]} tickFormatter={timeLabel} tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={false} interval="preserveStartEnd" />
              <YAxis yAxisId="temp" domain={[15, 30]} tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={false} width={44} />
              <YAxis yAxisId="co2" orientation="right" domain={[300, 1700]} tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={false} width={52} />
              <Tooltip
                contentStyle={{ borderRadius: 12, border: '1px solid #e2e8f0', fontSize: 12, boxShadow: '0 12px 24px -16px rgba(15,23,42,0.35)' }}
                labelFormatter={timeLabel}
                formatter={(value, name) => [name === 'Temperatur' ? `${value} °C` : `${value} ppm`, name]}
              />
              <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
              <Area yAxisId="temp" type="monotone" dataKey="temperature" name="Temperatur" stroke="#63764f" strokeWidth={2} fill="url(#tempFill)" dot={{r:2}} />
              <Line yAxisId="co2" type="monotone" dataKey="co2" name="CO₂" stroke="#aa7d5d" strokeWidth={2} dot={{r:2}} />
            </ComposedChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}
