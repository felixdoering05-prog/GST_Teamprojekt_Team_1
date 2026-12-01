import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Box, Grid2X2, Layers, Maximize, Minus, Plus, RefreshCw, Snowflake, Sun, Thermometer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { floorLevel, matchHeatRooms, roomNumber } from '@/lib/roomHeat';
import { drawRoomHeatField } from '@/lib/roomHeatField';
import { readingStatus } from '@/lib/roomAlerts';
import { ROOM_HEAT_STOPS, ROOM_NO_DATA, roomLabelInk } from '../../../ifc-viewer/room-heat-colors.js';
import IFCModelFrame from './IFCModelFrame';
import RoomHeatInspector from './RoomHeatInspector';

const EMPTY_MODEL = { floors: null, floorId: null, plan: null, roomId: null, error: '' };
const degrees = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const displayTemperature = value => Number.isFinite(value) ? `${degrees.format(value)} °C` : '—';
const low = ROOM_HEAT_STOPS[0].value;
const high = ROOM_HEAT_STOPS.at(-1).value;
const scalePosition = value => (value - low) / (high - low) * 100;
const gradient = `linear-gradient(to right, ${ROOM_HEAT_STOPS.map(({ color, value }) => `${color} ${scalePosition(value)}%`).join(', ')})`;

function FloorMetrics({ rooms, current, readingsReady, selectedID, onSelect }) {
  const sorted = rooms.filter(room => current[room.id]).sort((a, b) => current[a.id].value - current[b.id].value);
  const count = sorted.length;
  const mean = count ? sorted.reduce((sum, room) => sum + current[room.id].value, 0) / count : null;
  const extremes = [
    { label: 'Kühlster Raum', room: sorted[0], Icon: Snowflake, tone: 'cool' },
    { label: 'Wärmster Raum', room: sorted.at(-1), Icon: Sun, tone: 'warm' },
  ];

  return <section className="heatmap-metrics" aria-label="Messwerte im Geschoss">
    <div className="surface heatmap-metric">
      <div className="heatmap-metric-label"><Layers aria-hidden="true" />Räume mit Messwert</div>
      <p className="heatmap-metric-value tabular">{readingsReady && rooms.length ? `${count} / ${rooms.length}` : '—'}</p>
      <div className="heatmap-meter" aria-hidden="true"><span style={{ width: `${rooms.length ? count / rooms.length * 100 : 0}%` }} /></div>
    </div>
    <div className="surface heatmap-metric">
      <div className="heatmap-metric-label"><Thermometer aria-hidden="true" />Ø Raumtemperatur</div>
      <p className="heatmap-metric-value tabular">{displayTemperature(mean)}</p>
      <p className="heatmap-metric-note">Aktuelle Messwerte</p>
    </div>
    {extremes.map(({ label, room, Icon, tone }) => (
      <button key={label} type="button" className="surface heatmap-metric heatmap-metric-button" data-tone={tone}
        disabled={!room} aria-pressed={Boolean(room && selectedID === room.id)} onClick={() => onSelect(room.id)}>
        <span className="heatmap-metric-label"><Icon aria-hidden="true" />{label}</span>
        <span className="heatmap-metric-value tabular">{displayTemperature(room && current[room.id].value)}</span>
        {room && <span className="heatmap-metric-note truncate" title={room.label}>{room.label}</span>}
      </button>
    ))}
  </section>;
}

function FloorPlan({ plan, floorName, rooms, current, selectedID, onSelect }) {
  const [zoom, setZoom] = useState(1);
  const fieldCanvas = useRef(null);
  const labelLayer = useRef(null);
  const [left, top, width, height] = plan.viewBox;
  useEffect(() => { drawRoomHeatField(fieldCanvas.current, plan, current); }, [plan, current]);

  useLayoutEffect(() => {
    const layer = labelLayer.current;
    const labels = [...layer.children].sort((a, b) => Number(b.dataset.priority) - Number(a.dataset.priority));
    if (!labels.length) return;

    function placeLabels() {
      if (!layer.clientWidth) return;
      const bounds = labels.map(label => label.getBoundingClientRect());
      const placed = [];
      labels.forEach((label, index) => {
        const box = bounds[index];
        const overlaps = placed.some(other => box.left < other.right + 2 && box.right + 2 > other.left
          && box.top < other.bottom + 2 && box.bottom + 2 > other.top);
        label.style.visibility = overlaps ? 'hidden' : '';
        if (!overlaps) placed.push(box);
      });
    }

    placeLabels();
    const observer = new ResizeObserver(placeLabels);
    observer.observe(layer);
    labels.forEach(label => observer.observe(label));
    return () => observer.disconnect();
  }, [plan, rooms, current, selectedID]);

  return <div className="heatmap-plan">
    <div className="heatmap-plan-scroll" role="region" aria-label="Grundriss verschieben" tabIndex={zoom > 1 ? 0 : undefined}>
      <div className="heatmap-plan-drawing" style={{ width: `${zoom * 100}%`, maxWidth: `${zoom * 26 * width / height}rem`, aspectRatio: width / height }}>
        <canvas ref={fieldCanvas} className="heatmap-plan-field" aria-hidden="true" />
        <svg viewBox={plan.viewBox.join(' ')} role="group" aria-label={`Grundriss ${floorName} mit Raumtemperaturen`}>
          <path d={plan.walls} className="heatmap-wall" fill="none" vectorEffect="non-scaling-stroke" aria-hidden="true" />
          {plan.details && <path d={plan.details} className="heatmap-plan-detail" fill="none" vectorEffect="non-scaling-stroke" aria-hidden="true" />}
          {plan.rooms.map(room => {
            const label = rooms[room.id]?.label || room.number || `IFC-Raum ${room.id}`;
            const value = current[room.id]?.value;
            const measured = Number.isFinite(value);
            return <g key={room.id} role="button" tabIndex={0} aria-pressed={selectedID === room.id}
              aria-label={`${label} · ${measured ? displayTemperature(value) : 'Kein aktueller Messwert'}`}
              onClick={() => onSelect(room.id)} onKeyDown={event => {
                if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onSelect(room.id); }
              }} className="heatmap-room-shape">
              <path d={room.path} className="heatmap-room-hit" data-measured={measured} pointerEvents="all" />
              <path d={room.outline} fill="none" className="heatmap-room-outline" vectorEffect="non-scaling-stroke" pointerEvents="none" />
            </g>;
          })}
        </svg>
        <div ref={labelLayer} className="heatmap-plan-labels" aria-hidden="true">
          {plan.rooms.map(({ id, label: [x, y] }) => {
            const code = rooms[id]?.planLabel;
            const value = current[id]?.value;
            const measured = Number.isFinite(value);
            if (!code && !measured) return null;
            const selected = id === selectedID;
            return <div key={id} className="heatmap-room-label" data-selected={selected}
              data-ink={measured ? roomLabelInk(value) : undefined} data-priority={selected ? 2 : Number(measured)}
              style={{ left: `${(x - left) / width * 100}%`, top: `${(y - top) / height * 100}%` }}>
              {code && <span>{code}</span>}
              {measured && <span className="heatmap-room-value">{degrees.format(value)}°</span>}
            </div>;
          })}
        </div>
      </div>
    </div>
    <div className="heatmap-zoom" role="group" aria-label="Grundriss zoomen">
      <Button type="button" variant="ghost" size="icon" aria-label="Verkleinern" disabled={zoom === 1} onClick={() => setZoom(value => value - .25)}>
        <Minus aria-hidden="true" />
      </Button>
      <Button type="button" variant="ghost" size="icon" aria-label="Zoom zurücksetzen" title="Zoom zurücksetzen" onClick={() => setZoom(1)}>
        <Maximize aria-hidden="true" />
      </Button>
      <Button type="button" variant="ghost" size="icon" aria-label="Vergrößern" disabled={zoom === 2} onClick={() => setZoom(value => value + .25)}>
        <Plus aria-hidden="true" />
      </Button>
    </div>
  </div>;
}

export default function RoomHeatMap({ building, document, measurements }) {
  const [model, setModel] = useState(EMPTY_MODEL);
  const [modelRevision, setModelRevision] = useState(0);
  const [view, setView] = useState('plan');
  const { campus } = document;
  const floor = model.floors?.find(item => item.id === model.floorId);
  const plan = model.plan?.floorId === model.floorId ? model.plan.plan : null;
  const evidence = measurements.isEnabled && !measurements.isError ? measurements.data : null;
  const matches = useMemo(() => matchHeatRooms(floor, evidence, campus), [floor, evidence, campus]);
  const rooms = useMemo(() => (floor?.rooms ?? []).map(space => {
    const mapped = matches[space.id];
    const code = roomNumber(space.number, floor.name, campus) || mapped?.room_code?.trim() || '';
    const name = mapped?.name?.trim() || space.number?.trim();
    const label = code && !mapped?.name ? code : [...new Set([code, name].filter(Boolean))].join(' · ');
    return { id: space.id, mapped, label: label || `IFC-Raum ${space.id}`, planLabel: code.length <= 12 ? code : '' };
  }), [floor, matches, campus]);
  const byID = useMemo(() => Object.fromEntries(rooms.map(room => [room.id, room])), [rooms]);
  const current = useMemo(() => Object.fromEntries(rooms.flatMap(({ id, mapped }) =>
    readingStatus(mapped?.reading) === 'current' ? [[id, mapped.reading]] : [])), [rooms, measurements.dataUpdatedAt]);
  const selected = byID[model.roomId];
  const roomHeat = useMemo(() => floor ? {
    floorId: floor.id, roomId: model.roomId, roomLabel: selected?.label,
    values: Object.fromEntries(Object.entries(current).map(([id, reading]) => [id, reading.value])),
  } : null, [floor, model.roomId, selected, current]);

  const receive = useCallback(event => {
    setModel(state => {
      switch (event.type) {
        case 'd21-room-heat-floors': {
          const defaultFloor = event.floors.find(item => floorLevel(item.name) === 0) || event.floors[0];
          return { ...EMPTY_MODEL, floors: event.floors, floorId: defaultFloor?.id ?? null };
        }
        case 'd21-room-heat-plan':
          return state.floorId === event.floorId ? { ...state, plan: event } : state;
        case 'd21-room-heat-selected':
          return state.floorId === event.floorId ? { ...state, roomId: event.roomId } : state;
        case 'd21-room-heat-error':
          return { ...state, error: event.message };
        default:
          return state;
      }
    });
  }, []);

  const selectRoom = id => setModel(state => ({ ...state, roomId: state.roomId === id ? null : id }));
  const showModel = view === 'model';
  const retryModel = () => {
    setModel(EMPTY_MODEL);
    setModelRevision(value => value + 1);
  };

  return <>
    <FloorMetrics rooms={rooms} current={current} readingsReady={Boolean(evidence)} selectedID={model.roomId} onSelect={selectRoom} />
    <div className="heatmap-workspace">
      <section id="heat-floor-plan" className="surface heatmap-map-card" aria-labelledby="heat-floor-heading">
        <header className="heatmap-map-header">
          <div className="min-w-0">
            <h3 id="heat-floor-heading" className="font-heading text-lg font-semibold">Geschossansicht</h3>
            <p className="text-xs text-muted-foreground">{building.name}{floor && ` · ${floor.name}`}</p>
          </div>
          <div className="heatmap-floor-select">
            <label htmlFor="heat-floor">Geschoss</label>
            <select className="titan-select text-sm" id="heat-floor" value={model.floorId ?? ''} disabled={!model.floors?.length || Boolean(model.error)}
              onChange={event => setModel(state => ({ ...state, floorId: Number(event.target.value), roomId: null, plan: null }))}>
              {!model.floors?.length && <option value="">{model.error ? 'Modell nicht verfügbar' : model.floors ? 'Keine Geschosse im IFC' : 'Geschosse werden geladen …'}</option>}
              {model.floors?.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </div>
          <div className="heatmap-switch heatmap-map-switch" role="group" aria-label="Darstellung des Geschosses">
            <button type="button" aria-pressed={!showModel} onClick={() => setView('plan')}>
              <Grid2X2 aria-hidden="true" />Grundriss
            </button>
            <button type="button" aria-pressed={showModel} onClick={() => setView('model')}>
              <Box aria-hidden="true" />3D-Schnitt
            </button>
          </div>
        </header>
        <div className="heatmap-stage">
          {/* This frame also supplies the 2D room geometry. Keep it mounted and sized during view changes. */}
          <div className={!showModel ? 'heatmap-hidden-model' : undefined} aria-hidden={!showModel}>
            <IFCModelFrame key={modelRevision} document={document} roomHeat={roomHeat} onRoomHeatMessage={receive} />
          </div>
          <div hidden={showModel}>
            {plan && !model.error
              ? <FloorPlan key={floor.id} plan={plan} floorName={floor.name} rooms={byID} current={current} selectedID={model.roomId} onSelect={selectRoom} />
              : <div role="status" className="heatmap-plan-empty">
                  {model.error ? 'Der Grundriss konnte nicht geladen werden.' : model.plan || model.floors?.length === 0 ? 'Für dieses Modell ist kein Grundriss verfügbar.' : 'Grundriss wird aus dem IFC erstellt …'}
                </div>}
          </div>
        </div>
        {model.error && <div className="border-t border-border px-4 py-3">
          <Button size="sm" variant="outline" onClick={retryModel}>3D-Modell erneut öffnen</Button>
        </div>}
        <footer className="heatmap-map-footer">
          <div className="min-w-0">
            <h4 className="text-xs font-semibold">Raumtemperatur · °C</h4>
            <div className="mt-2 h-2 rounded-full" style={{ background: gradient }} />
            <div className="relative mt-1.5 h-4 text-[11px] tabular-nums text-muted-foreground">
              {ROOM_HEAT_STOPS.map(({ value }) => <span key={value} className="absolute" style={{ left: `${scalePosition(value)}%`, transform: `translateX(-${scalePosition(value)}%)` }}>{value === low ? '≤' : value === high ? '≥' : ''}{value}°</span>)}
            </div>
          </div>
          <span className="inline-flex items-center gap-2 text-xs text-muted-foreground">
            <span className="heatmap-unmeasured-swatch" style={showModel ? { background: ROOM_NO_DATA } : undefined} />Kein aktueller Messwert
          </span>
          {measurements.isEnabled && <Button variant="outline" size="sm" className="gap-2" onClick={() => measurements.refetch()}
            disabled={measurements.isFetching}><RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />Messwerte aktualisieren</Button>}
          {measurements.isLoading && <p role="status" className="text-xs text-muted-foreground">Raumtemperaturen werden geladen …</p>}
          {!measurements.isEnabled && <p className="text-xs text-muted-foreground">Für dieses Konto sind keine Messwerte freigegeben.</p>}
          {measurements.error && <p role="alert" className="text-xs text-destructive">{measurements.error.message}</p>}
          {plan && !showModel && Object.keys(current).length > 0 && <p className="heatmap-field-note">Interpoliertes Farbfeld aus Raumwerten</p>}
        </footer>
      </section>
      <RoomHeatInspector key={floor?.id ?? 'loading'} buildingID={building.id} floor={floor} rooms={rooms}
        current={current} selected={selected} onSelect={selectRoom} />
    </div>
  </>;
}
