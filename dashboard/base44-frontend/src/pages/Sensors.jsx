import { buildingScopeHeaders, useBuildingScope } from '@/hooks/useBuildingScope';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Activity, Cpu, LayoutDashboard, Plus, Radio, RefreshCw, SlidersHorizontal, Wifi } from 'lucide-react';
import PageHeader from '@/components/PageHeader';
import WorkspaceNavigation from '@/components/WorkspaceNavigation';
import StatCard from '@/components/StatCard';
import EmptyState from '@/components/EmptyState';
import ConfirmDialog from '@/components/ConfirmDialog';
import MetricTile from '@/components/sensors/MetricTile';
import RoomSeriesChart from '@/components/sensors/RoomSeriesChart';
import SensorTable from '@/components/sensors/SensorTable';
import SensorDialog from '@/components/sensors/SensorDialog';
import AlertList from '@/components/dashboard/AlertList';
import TrendChart from '@/components/dashboard/TrendChart';
import RuViewPanel from '@/components/sensors/RuViewPanel';
import { Button } from '@/components/ui/button';
import { SelectField } from '@/components/Field';
import { useToast } from '@/components/ui/use-toast';
import { base44, request } from '@/api/base44Client';
import useD21Data, { SERIES_HOURS } from '@/hooks/useD21Data';
import { useWorkspaceView } from '@/hooks/useWorkspaceView';
import { METRIC_KEYS, PLANT_METRIC_KEYS, metricKeysFor, metric as metricDef } from '@/lib/metrics';
import { readingsForRoom, roomSeries, seriesByHour } from '@/lib/roomMetrics';
import { useAppearance } from '@/lib/Appearance';

const VIEWS = [
  { value: 'uebersicht', label: 'Übersicht', icon: LayoutDashboard },
  { value: 'verlaeufe', label: 'Verläufe', icon: Activity },
  { value: 'sensoren', label: 'Sensorbestand', icon: Cpu },
];
const PRESENCE_VIEW = { value: 'praesenz', label: 'Präsenz', icon: Wifi };
const SENSOR_STATUS_OPTIONS = [
  { value: '', label: 'Alle Status' },
  { value: 'aktiv', label: 'Aktiv' },
  { value: 'problem', label: 'Inaktiv oder defekt' },
];

export default function Sensors() {
  const scope = useBuildingScope();
  const { value: appearance } = useAppearance();
  const buildings = scope.readable('sensors');
  const views = appearance.ruview_enabled && buildings.length ? [...VIEWS, PRESENCE_VIEW] : VIEWS;
  const [view, chooseView] = useWorkspaceView(views);
  const [params] = useSearchParams();
  const requestedStatus = params.get('sensorstatus');
  const status = SENSOR_STATUS_OPTIONS.some(option => option.value === requestedStatus) ? requestedStatus : '';
  const editableBuildings = buildings.filter(row => scope.can(row.id, 'sensors', 'edit'));
  const checkBuildings = buildings.filter(row => row.is_owner);
  const buildingIDs = buildings.map(row => row.id).join(',');
  const data = useD21Data('', { buildingIDs });
  const { toast } = useToast();
  const [roomFilter, setRoomFilter] = useState('all');
  const [metricChoice, setMetricChoice] = useState(null);
  const [sensorState, setSensorState] = useState({ open: false, sensor: null });
  const [confirmState, setConfirmState] = useState(null);
  const [busy, setBusy] = useState(false);
  const [running, setRunning] = useState(false);

  const metricKey = metricChoice || METRIC_KEYS.find(key => data.series.some(reading => reading.metric === key)) || 'temperature';
  const selectedRoom = data.rooms.find((r) => r.id === roomFilter) || null;
  const roomSensors = selectedRoom ? data.sensors.filter((s) => s.room_id === selectedRoom.id) : data.sensors;
  const visibleSensors = status
    ? roomSensors.filter(sensor => status === 'aktiv' ? sensor.status === 'aktiv' : sensor.status !== 'aktiv')
    : roomSensors;
  const readings = selectedRoom ? readingsForRoom(selectedRoom, data.sensors, data.latest, data.thresholds) : null;
  const points = view !== 'verlaeufe' ? [] : selectedRoom
    ? roomSeries(selectedRoom, data.sensors, data.series, metricKey)
    : seriesByHour(data.series, [metricKey]).map(row => ({ measured_at: row.t, value: row[metricKey] }));
  const roomAlerts = selectedRoom ? data.alerts.filter((a) => a.room_id === selectedRoom.id) : [];

  const activeSensors = data.sensors.filter((s) => s.status === 'aktiv').length;
  const faultySensors = data.sensors.filter((s) => s.status !== 'aktiv').length;
  const openAlerts = data.alerts.filter((a) => a.status === 'offen').length;
  const chartReadings = view === 'uebersicht' ? data.series.filter((reading) => reading.metric === 'temperature' || reading.metric === 'co2') : [];
  const chartEnd = Date.now();
  const warningLink = scope.readable('issues').length
    ? '/meldungen?ansicht=sensorwarnungen' + (scope.building ? '&building=' + scope.building.id : '')
    : undefined;

  function showSensors(nextStatus) {
    setRoomFilter('all');
    chooseView('sensoren', { sensorstatus: nextStatus });
  }

  const runCheck = async () => {
    setRunning(true);
    try {
      const payload = await request('/twin-functions/runThresholdCheck', {
        method: 'POST', body: { sinceHours: 4 }, headers: buildingScopeHeaders(checkBuildings),
      });
      toast({ title: 'Prüflauf abgeschlossen', description: payload.message || 'Prüflauf wurde ausgeführt.' });
      await data.reload();
    } catch (e) {
      toast({ title: 'Prüflauf fehlgeschlagen', description: e.message, variant: 'destructive' });
    } finally {
      setRunning(false);
    }
  };

  const requestDelete = (sensor) => {
    setConfirmState({
      title: `Sensor ${sensor.sensor_code} löschen?`,
      description: 'Der Sensor und seine Zuordnung werden entfernt. Bereits erfasste Messwerte bleiben erhalten.',
      action: async () => base44.entities.Sensor.delete(sensor.id),
      success: `Sensor ${sensor.sensor_code} gelöscht`,
    });
  };

  const runDelete = async () => {
    if (!confirmState) return;
    setBusy(true);
    try {
      await confirmState.action();
      toast({ title: 'Gelöscht', description: confirmState.success });
      setConfirmState(null);
      await data.reload();
    } catch (e) {
      toast({ title: 'Löschen fehlgeschlagen', description: e.message, variant: 'destructive' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        workspace
        title="Sensorik"
        description={scope.label}
      >
        <Button variant="outline" size="sm" onClick={data.reload} disabled={data.loading}>
          <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> Aktualisieren
        </Button>
        {checkBuildings.length > 0 && data.sensors.length > 0 && <Button variant="outline" size="sm" onClick={runCheck} disabled={running}>
          <SlidersHorizontal className="mr-1.5 h-3.5 w-3.5" /> {running ? 'Prüflauf läuft …' : 'Prüflauf starten'}
        </Button>}
        {editableBuildings.length > 0 && <Button size="sm" onClick={() => setSensorState({ open: true, sensor: null })}>
          <Plus className="mr-1.5 h-3.5 w-3.5" /> Sensor anlegen
        </Button>}
      </PageHeader>

      <WorkspaceNavigation label="Sensorik-Bereiche" items={views} value={view} onChange={chooseView} />
      {view === 'praesenz' && <RuViewPanel buildings={buildings} />}
      {view !== 'praesenz' && data.loading && <p role="status" className="surface p-5 text-sm text-muted-foreground">Sensordaten werden geladen …</p>}
      {view !== 'praesenz' && data.error && <p role="alert" className="surface p-5 text-sm text-destructive">{data.error}</p>}

      {view === 'uebersicht' && !data.loading && !data.error && <>
      <section className="workspace-metrics" aria-label="Sensorik-Kennzahlen">
        <StatCard label="Sensoren aktiv" value={activeSensors} hint={`von ${data.sensors.length} Sensoren`} icon={Cpu} tone="primary"
          onClick={() => showSensors('aktiv')} />
        <StatCard label="Inaktiv / defekt" value={faultySensors} hint="Sensoren mit Handlungsbedarf" icon={Radio} tone={faultySensors ? 'warn' : 'ok'}
          onClick={() => showSensors('problem')} />
        <StatCard label="Messwerte (24 h)" value={data.series.length.toLocaleString('de-DE')} hint={`${data.counts.demo.toLocaleString('de-DE')} Demo · ${data.counts.real.toLocaleString('de-DE')} echt`} icon={SlidersHorizontal}
          onClick={() => { setRoomFilter('all'); chooseView('verlaeufe'); }} />
        <StatCard label="Offene Meldungen" value={openAlerts} hint="regelbasiert erkannt" icon={SlidersHorizontal} tone={openAlerts ? 'warn' : 'ok'} to={warningLink} />
      </section>
      {chartReadings.length > 0 && <TrendChart
        data={seriesByHour(chartReadings)}
        start={new Date(chartEnd - SERIES_HOURS * 3600000).toISOString()}
        end={new Date(chartEnd).toISOString()}
        hours={SERIES_HOURS}
        demoShare={chartReadings.filter(reading => reading.source !== 'real').length / chartReadings.length}
        description="Stundenmittel der Temperatur- und CO₂-Sensoren in der Gebäudeauswahl."
      />}
      </>}

      {['verlaeufe', 'sensoren'].includes(view) && !data.loading && !data.error && data.sensors.length > 0 && <section className="surface p-4">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <SelectField
            label="Raum"
            aria-label="Raum"
            value={roomFilter}
            onChange={(e) => setRoomFilter(e.target.value)}
            options={[{ value: 'all', label: 'Alle Räume' }, ...data.rooms.map((r) => ({ value: r.id, label: `${r.room_code} ${r.name}` }))]}
          />
          {view === 'sensoren' && <SelectField
            label="Status"
            aria-label="Sensorstatus filtern"
            value={status}
            onChange={(event) => chooseView('sensoren', { sensorstatus: event.target.value })}
            options={SENSOR_STATUS_OPTIONS}
          />}
          {view === 'verlaeufe' && <div className="space-y-1.5 sm:col-span-2">
            <p className="text-xs font-medium text-foreground">Messgröße im Verlauf</p>
            <div className="flex flex-wrap gap-2">
              {[...METRIC_KEYS, ...PLANT_METRIC_KEYS.filter(key => data.series.some(reading => reading.metric === key))].map((key) => {
                const active = metricKey === key;
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setMetricChoice(key)}
                    className={
                      active
                        ? 'rounded-full bg-primary px-3.5 py-2 text-xs font-medium text-primary-foreground'
                        : 'rounded-full bg-slate-100 px-3.5 py-2 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-200'
                    }
                  >
                    {metricDef(key).label}
                  </button>
                );
              })}
            </div>
          </div>}
        </div>
      </section>}

      {view === 'verlaeufe' && !data.loading && !data.error && data.sensors.length > 0 && (
        <>
          {selectedRoom && <section className="grid gap-4 lg:grid-cols-3">
            {metricKeysFor(readings).map((key) => (
              <MetricTile key={key} metricKey={key} reading={readings[key]} threshold={data.thresholds[key]} points={roomSeries(selectedRoom, data.sensors, data.series, key)} />
            ))}
          </section>}

          <section className="surface overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-4">
              <div>
                <h3 className="text-sm font-semibold text-foreground">
                  Verlauf {metricDef(metricKey).label} · {selectedRoom ? `${selectedRoom.room_code} ${selectedRoom.name}` : 'Alle Räume'}
                </h3>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {selectedRoom ? 'Letzte 24 Stunden · Grenzwerte als gestrichelte Linien' : 'Stundenmittel der letzten 24 Stunden'} · {metricDef(metricKey).unit}
                </p>
              </div>
            </div>
            <div className="px-2 py-4 sm:px-4">
              <RoomSeriesChart points={points} metricKey={metricKey} thresholds={selectedRoom ? data.thresholds : undefined} />
            </div>
          </section>

          {roomAlerts.length ? (
            <AlertList alerts={roomAlerts} title={`Meldungen für ${selectedRoom.room_code}`} />
          ) : null}
        </>
      )}

      {view !== 'praesenz' && !data.loading && !data.error && !data.sensors.length && <EmptyState
        icon={Radio}
        title="Noch keine Sensoren angelegt"
        description="Messwerte werden über Sensoren erfasst, die einem Raum zugeordnet sind." />}
      {view === 'sensoren' && !data.loading && !data.error && data.sensors.length > 0 && <section className="surface overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-4">
          <h3 className="text-sm font-semibold text-foreground">
            {selectedRoom ? `Sensoren in ${selectedRoom.room_code} ${selectedRoom.name}` : 'Sensorbestand'} ({visibleSensors.length})
          </h3>
        </div>
        <SensorTable
          sensors={visibleSensors}
          rooms={data.rooms}
          latest={data.latest}
          onEdit={(sensor) => setSensorState({ open: true, sensor })}
          onDelete={requestDelete}
          canEdit={sensor => scope.can(sensor.building_id, 'sensors', 'edit')}
          emptyText="Für diese Auswahl gibt es keine Sensoren."
        />
      </section>}

      <SensorDialog
        open={sensorState.open}
        onOpenChange={(open) => setSensorState((s) => ({ ...s, open }))}
        sensor={sensorState.sensor}
        buildings={editableBuildings}
        rooms={data.rooms}
        onSaved={data.reload}
      />
      <ConfirmDialog
        open={Boolean(confirmState)}
        onOpenChange={(open) => !open && setConfirmState(null)}
        title={confirmState ? confirmState.title : ''}
        description={confirmState ? confirmState.description : ''}
        onConfirm={runDelete}
        busy={busy}
      />
    </div>
  );
}
