import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight, Search } from 'lucide-react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { request } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { RoomDetailsLink, RoomReading } from './RoomModelPreview';
import { roomHeatColor } from '../../../ifc-viewer/room-heat-colors.js';

const shortTime = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit' });
const shortDate = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', day: '2-digit', month: '2-digit' });
const fullTime = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', dateStyle: 'medium', timeStyle: 'short' });
const temperature = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const axisTemperature = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2 });
const tick = { fontSize: 10, fill: 'hsl(var(--muted-foreground))' };

function historyRows(data) {
  const step = data.step_seconds * 1000;
  const now = Date.parse(data.generated_at);
  const first = Math.floor((now - data.hours * 3600000) / step) * step;
  const last = Math.floor(now / step) * step;
  // Explicit empty buckets keep the chart from drawing a line through missing data.
  const values = new Map(data.series.temperature.map(({ time, avg }) => [Date.parse(time), avg]));
  return Array.from({ length: Math.round((last - first) / step) + 1 }, (_, index) => {
    const time = first + index * step;
    return { time, temperature: values.get(time) ?? null };
  });
}

function RoomTemperatureHistory({ buildingID, roomID, hours, setHours }) {
  const history = useQuery({
    queryKey: ['heat-room-history', buildingID, roomID, hours],
    queryFn: () => request(`/buildings/${buildingID}/telemetry/history?` + new URLSearchParams({ hours, room: roomID })),
    refetchInterval: 60000,
    retry: false,
  });
  const rows = history.isSuccess && history.data.series.temperature?.length ? historyRows(history.data) : [];

  return <section className="heatmap-inspector-history" aria-labelledby="heat-room-history">
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
      <h4 id="heat-room-history" className="text-sm font-semibold">Temperaturverlauf</h4>
      <div className="heatmap-switch heatmap-time-switch" role="group" aria-label="Zeitraum für den Temperaturverlauf">
        <button type="button" aria-pressed={hours === 24} onClick={() => setHours(24)}>24 Stunden</button>
        <button type="button" aria-pressed={hours === 168} onClick={() => setHours(168)}>7 Tage</button>
      </div>
    </div>
    {history.isPending ? <p role="status" className="text-xs text-muted-foreground">Temperaturverlauf wird geladen …</p>
      : history.isError ? <div role="alert" className="space-y-2 text-xs text-muted-foreground">
        <p>Der Temperaturverlauf konnte nicht geladen werden.</p>
        <Button type="button" size="sm" variant="outline" onClick={() => history.refetch()}>Erneut laden</Button>
      </div>
      : rows.length ? <>
        <p className="text-[11px] text-muted-foreground">{hours === 24 ? 'Stundenmittel · °C' : 'Vierstundenmittel · °C'}</p>
        <div className="heatmap-history-chart" role="region" aria-label="Temperaturverlauf in Grad Celsius">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={rows} accessibilityLayer margin={{ top: 10, right: 12, bottom: 0, left: 0 }}>
              <CartesianGrid stroke="hsl(var(--border) / .55)" vertical={false} />
              <XAxis dataKey="time" tickFormatter={value => (hours === 24 ? shortTime : shortDate).format(value)}
                tick={tick} minTickGap={18} tickLine={false} axisLine={false} />
              <YAxis width={39} domain={['auto', 'auto']} tickFormatter={value => axisTemperature.format(value)} tick={tick} tickLine={false} axisLine={false} />
              <Tooltip labelFormatter={value => fullTime.format(value)} formatter={value => [`${temperature.format(value)} °C`, 'Temperatur']}
                contentStyle={{ background: 'hsl(var(--popover))', color: 'hsl(var(--foreground))', border: '1px solid hsl(var(--border))', borderRadius: 12, fontSize: 12 }} />
              <Line dataKey="temperature" name="Temperatur" type="linear" stroke="var(--heatmap-ink)" strokeWidth={2}
                dot={{ r: 2 }} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </> : <p className="text-xs text-muted-foreground">Für diesen Zeitraum liegen keine Messwerte vor.</p>}
  </section>;
}

export default function RoomHeatInspector({ buildingID, floor, rooms, current, selected, onSelect }) {
  const [search, setSearch] = useState('');
  const [hours, setHours] = useState(24);
  const term = search.trim().toLocaleLowerCase('de');
  const filtered = rooms.filter(room => room.label.toLocaleLowerCase('de').includes(term))
    .sort((a, b) => a.label.localeCompare(b.label, 'de', { numeric: true }));

  return <aside className="surface heatmap-inspector" aria-labelledby="heat-room-heading">
    <div className="heatmap-inspector-heading">
      <h3 id="heat-room-heading" className="font-heading text-lg font-semibold">Räume im Geschoss</h3>
      {floor && <p className="text-xs text-muted-foreground">{floor.name}</p>}
    </div>
    {selected && <div className="heatmap-room-detail">
      <div role="status" className="space-y-1">
        <h4 className="break-words font-heading text-base font-semibold">{selected.label}</h4>
        <p className="text-xs leading-relaxed text-muted-foreground"><RoomReading reading={selected.mapped?.reading} /></p>
      </div>
      <RoomDetailsLink buildingID={buildingID} room={selected.mapped} />
    </div>}
    {rooms.length > 0 ? <>
      <label className="heatmap-search">
        <Search aria-hidden="true" />
        <input type="search" aria-label="Raum suchen" placeholder="Raum suchen" value={search} onChange={event => setSearch(event.target.value)} />
      </label>
      {filtered.length ? <ul className="heatmap-room-list">
        {filtered.map(room => {
          const value = current[room.id]?.value;
          return <li key={room.id}>
            <button type="button" aria-pressed={selected?.id === room.id} onClick={() => onSelect(room.id)} className="heatmap-room-button">
              <span className="heatmap-room-swatch" style={{ background: roomHeatColor(value) }} aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate text-sm font-medium" title={room.label}>{room.label}</span>
              <span className="tabular shrink-0 text-xs">{Number.isFinite(value) ? `${temperature.format(value)} °C` : <><span aria-hidden="true">—</span><span className="sr-only">Kein aktueller Messwert</span></>}</span>
              <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            </button>
          </li>;
        })}
      </ul> : <p role="status" className="px-4 pb-4 text-sm text-muted-foreground">Keine passenden Räume gefunden.</p>}
    </> : <p className="px-4 pb-4 text-sm text-muted-foreground">{floor ? 'Für dieses Geschoss enthält das IFC keine darstellbaren Raumflächen.' : 'Wähle ein Geschoss, um Räume anzusehen.'}</p>}
    {selected?.mapped?.id && <RoomTemperatureHistory buildingID={buildingID} roomID={selected.mapped.id} hours={hours} setHours={setHours} />}
  </aside>;
}
