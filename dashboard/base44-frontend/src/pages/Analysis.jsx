import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Activity, BrainCircuit, LayoutDashboard, RefreshCw, ShieldAlert, ShieldCheck, SlidersHorizontal, Sparkles } from 'lucide-react';
import PageHeader from '@/components/PageHeader';
import WorkspaceNavigation from '@/components/WorkspaceNavigation';
import StatCard from '@/components/StatCard';
import EmptyState from '@/components/EmptyState';
import FindingCard from '@/components/analysis/FindingCard';
import AssetTrends from '@/components/analysis/AssetTrends';
import { Button } from '@/components/ui/button';
import { SelectField } from '@/components/Field';
import { useToast } from '@/components/ui/use-toast';
import useD21Data from '@/hooks/useD21Data';
import { useWorkspaceView } from '@/hooks/useWorkspaceView';
import { buildingScopeHeaders, useBuildingScope } from '@/hooks/useBuildingScope';
import { request } from '@/api/base44Client';
import { analyseRoom, analysisSummary } from '@/lib/analysis';

const VIEWS = [
  { value: 'uebersicht', label: 'Übersicht', icon: LayoutDashboard },
  { value: 'auffaelligkeiten', label: 'Auffälligkeiten', icon: ShieldAlert },
];
const ASSETS_VIEW = { value: 'anlagen', label: 'Anlagentrends', icon: Activity };
const FINDING_FILTERS = [
  { value: '', label: 'Alle Ausprägungen' },
  { value: 'critical', label: 'Nur kritisch' },
  { value: 'warning', label: 'Nur Warnungen' },
  { value: 'trend', label: 'Nur Trends' },
];
const isTrend = (finding) => ['steigend', 'fallend'].includes(finding.trend.direction);

export default function Analysis() {
  const scope = useBuildingScope();
  const buildings = scope.readable('analysis');
  const trendBuildings = buildings.filter(building => scope.can(building.id, 'maintenance'));
  const views = trendBuildings.length ? [...VIEWS, ASSETS_VIEW] : VIEWS;
  const [view, chooseView] = useWorkspaceView(views);
  return <div className="space-y-5">
    <PageHeader workspace title="KI-Analyse" description={scope.label} />
    <WorkspaceNavigation label="Analysebereiche" items={views} value={view} onChange={chooseView} />
    {view === 'anlagen' && <AssetTrends buildings={trendBuildings} />}
    <div hidden={view === 'anlagen'}><RoomAnalysis buildings={buildings} view={view} chooseView={chooseView} /></div>
  </div>;
}

function RoomAnalysis({ buildings, view, chooseView }) {
  const editableBuildings = buildings.filter(building => building.is_owner);
  const data = useD21Data('', { buildingIDs: buildings.map(building => building.id).join(',') });
  const { toast } = useToast();
  const [params] = useSearchParams();
  const requestedFilter = params.get('auspraegung');
  const filter = FINDING_FILTERS.some(option => option.value === requestedFilter) ? requestedFilter : '';
  const [onlyIssues, setOnlyIssues] = useState(true);
  const [running, setRunning] = useState(false);

  const results = data.rooms.map((room) =>
    analyseRoom({
      room,
      roomSensors: data.sensors.filter((s) => s.room_id === room.id),
      series: data.series,
      thresholds: data.thresholds,
    }),
  );

  const summary = analysisSummary(results);
  const floorLabel = (room) => (data.floors.find((f) => f.id === room.floor_id) || {}).name || '';

  const allFindings = results.flatMap(result => result.findings.map(finding => ({ ...finding, room: result.room })));
  const findings = allFindings
    .filter((finding) => (onlyIssues ? finding.level !== 'ok' || finding.trend.direction !== 'stabil' : true))
    .filter((finding) => !filter || (filter === 'trend' ? isTrend(finding) : finding.level === filter))
    .sort((a, b) => {
      const order = { critical: 0, warning: 1, ok: 2, unknown: 3 };
      return (order[a.level] ?? 4) - (order[b.level] ?? 4);
    });

  const roomCount = (level) => new Set(allFindings.filter(finding => finding.level === level).map(finding => finding.room.id)).size;
  const critical = roomCount('critical');
  const warning = roomCount('warning');
  const trendCount = allFindings.filter(isTrend).length;
  const showFindings = (auspraegung) => chooseView('auffaelligkeiten', { auspraegung });

  const runCheck = async () => {
    setRunning(true);
    try {
      const payload = await request('/twin-functions/runThresholdCheck', {
        method: 'POST', body: { sinceHours: 4 }, headers: buildingScopeHeaders(editableBuildings),
      });
      toast({ title: 'Prüflauf abgeschlossen', description: payload.message || 'Prüflauf wurde ausgeführt.' });
      await data.reload();
    } catch (e) {
      toast({ title: 'Prüflauf fehlgeschlagen', description: e.message, variant: 'destructive' });
    } finally {
      setRunning(false);
    }
  };

  if (data.loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-slate-200 border-t-primary" />
      </div>
    );
  }

  if (!data.rooms.length || !data.series.length) {
    return (
      <div>
        <EmptyState
          icon={BrainCircuit}
          title="Keine Messwerte für die Auswertung"
          description="Für eine Auswertung werden Räume, Sensoren und Messwerte im Betrachtungszeitraum benötigt. Erzeugen Sie den Demo-Datensatz oder importieren Sie Messwerte unter „Daten & Einstellungen“."
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Raum- und Sensoranalyse"
        description="Auffälligkeiten, Trends und mögliche Ursachen aus den hinterlegten Messwerten."
      >
        <Button variant="outline" size="sm" onClick={data.reload}>
          <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> Neu berechnen
        </Button>
        {editableBuildings.length > 0 && <Button size="sm" onClick={runCheck} disabled={running}>
          <SlidersHorizontal className="mr-1.5 h-3.5 w-3.5" /> {running ? 'Prüflauf läuft …' : 'Meldungen erzeugen'}
        </Button>}
      </PageHeader>

      {view === 'uebersicht' && <>
      <div className="surface flex flex-wrap items-start gap-4 border-l-4 border-l-cyan-500 p-5">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-cyan-50 text-cyan-700">
          <Sparkles className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="font-heading text-sm font-semibold text-foreground">Regelbasierte Messwertauswertung</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Die Ergebnisse entstehen ausschließlich aus den hinterlegten Grenzwerten und einer Verlaufsanalyse der Messreihen
            (lineare Trendberechnung).
          </p>
        </div>
      </div>

      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Kritische Auffälligkeiten" value={critical} hint="Räume mit kritischem Messwert" icon={ShieldCheck} tone={critical ? 'crit' : 'ok'}
          onClick={() => showFindings('critical')} />
        <StatCard label="Warnungen" value={warning} hint="Räume mit Warnwert" icon={ShieldCheck} tone={warning ? 'warn' : 'ok'}
          onClick={() => showFindings('warning')} />
        <StatCard label="Trends" value={trendCount} hint="Messgrößen mit steigendem oder fallendem Verlauf" icon={RefreshCw}
          onClick={() => showFindings('trend')} />
        <StatCard label="Messwerte im Zeitraum" value={data.series.length.toLocaleString('de-DE')} hint="letzte 24 Stunden (Stundenwerte)" icon={SlidersHorizontal} />
      </section>
      {summary.causes.length > 0 && (
        <section className="surface p-5">
          <h3 className="font-heading text-sm font-semibold text-foreground">Häufigste mögliche Ursachen im Gebäude</h3>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {summary.causes.map((cause) => (
              <li key={cause} className="flex gap-2 text-xs text-muted-foreground">
                <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-cyan-500" />
                {cause}
              </li>
            ))}
          </ul>
        </section>
      )}
      </>}

      {view === 'auffaelligkeiten' && <>
      <section className="surface p-4">
        <div className="grid gap-4 sm:grid-cols-3">
          <SelectField
            label="Ausprägung"
            aria-label="Ausprägung"
            value={filter}
            onChange={(e) => showFindings(e.target.value)}
            options={FINDING_FILTERS}
          />
          <div className="space-y-1.5 sm:col-span-2">
            <p className="text-xs font-medium text-foreground">Umfang</p>
            <button
              type="button"
              onClick={() => setOnlyIssues((v) => !v)}
              className={
                onlyIssues
                  ? 'rounded-full bg-primary px-3.5 py-2 text-xs font-medium text-primary-foreground'
                  : 'rounded-full bg-slate-100 px-3.5 py-2 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-200'
              }
            >
              {onlyIssues ? 'Nur Auffälligkeiten und Trends' : 'Alle Messgrößen anzeigen'}
            </button>
          </div>
        </div>
      </section>

      <section className="space-y-4">
        <h3 className="font-heading text-lg font-semibold text-foreground">Auffälligkeiten ({findings.length})</h3>
        {findings.length === 0 ? (
          <EmptyState
            compact
            icon={ShieldCheck}
            title="Keine Auffälligkeiten gefunden"
            description={filter ? 'Für diese Ausprägung gibt es keine Ergebnisse.' : 'Für den gewählten Umfang gibt es keine Ergebnisse.'}
          />
        ) : (
          <div className="grid gap-4 xl:grid-cols-2">
            {findings.map((finding) => (
              <FindingCard
                key={`${finding.room.id}-${finding.metric}`}
                finding={finding}
                room={finding.room}
                floorLabel={floorLabel(finding.room)}
              />
            ))}
          </div>
        )}
      </section>
      </>}
    </div>
  );
}
