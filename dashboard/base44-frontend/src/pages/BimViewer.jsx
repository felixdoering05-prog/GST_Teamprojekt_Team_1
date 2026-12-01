import { ArrowUpRight, Boxes, FileBox, Grid2X2, RefreshCw } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import IFCModelFrame from '@/components/bim/IFCModelFrame';
import BimAssetModel from '@/components/bim/BimAssetModel';
import BuildingSectionSelect from '@/components/rooms/BuildingSectionSelect';
import { useBuildingSelection } from '@/hooks/useBuildingSelection';
import { useBuildingScope } from '@/hooks/useBuildingScope';
import { useBuildingModels } from '@/hooks/useBuildingModels';
import { useWorkspaceView } from '@/hooks/useWorkspaceView';
import WorkspaceNavigation from '@/components/WorkspaceNavigation';
import PageHeader from '@/components/PageHeader';
import StatCard from '@/components/StatCard';

const EXAMPLE = { id: 'example', name: 'Beispielgebäude', example: true };
const VIEWS = [
  { value: 'ansicht', label: '3D-Ansicht', icon: Boxes },
  { value: 'plaene', label: '2D-Pläne', icon: Grid2X2 },
  { value: 'modelle', label: 'Modelle', icon: FileBox },
];

export default function BimViewer() {
  const scope = useBuildingScope();
  const selection = useBuildingSelection('bim');
  const [params, setParams] = useSearchParams();
  const [view, chooseView] = useWorkspaceView(VIEWS);
  const planMode = view === 'plaene';
  const { models, loading, error, refresh } = useBuildingModels(scope.readable('bim'));
  const demo = scope.value === 'all' && !selection.building ? [EXAMPLE] : [];
  const choices = [...models, ...demo];
  const requested = params.get('model');
  const model = choices.find(item => String(item.id) === requested) || (!requested && selection.building ? models[0] : null);

  function chooseModel(id) {
    const next = choices.find(item => String(item.id) === id);
    if (!next) return;
    if (next.buildingID && String(next.buildingID) !== String(scope.building?.id)) {
      const search = new URLSearchParams({ model: id });
      if (planMode) search.set('reiter', 'plaene');
      scope.chooseBuilding(next.buildingID, { search });
    } else {
      setParams(current => {
        const search = new URLSearchParams(current);
        search.set('model', id);
        search.delete('asset');
        search.delete('linkAsset');
        if (!planMode) search.delete('reiter');
        return search;
      }, { preventScrollReset: true });
    }
  }

  return <div className="space-y-5">
    <PageHeader workspace title="BIM-Viewer" description={scope.label}>
      <Button variant="outline" size="sm" asChild><Link to="/gebaeude?section=models">Modelle verwalten<ArrowUpRight className="ml-2 h-3.5 w-3.5" /></Link></Button>
    </PageHeader>
    <BuildingSectionSelect selection={selection} />
    <WorkspaceNavigation label="BIM-Bereiche" items={VIEWS} value={view} onChange={chooseView} />
    {view === 'modelle' && <>
      {!loading && !error && <section className="workspace-metrics" aria-label="Modellbestand">
        <StatCard label="IFC-Modelle" value={models.length} icon={FileBox} />
        <StatCard label="Gebäude mit IFC-Modell" value={new Set(models.map((item) => item.buildingID)).size} icon={Boxes} />
      </section>}
      <section className="surface space-y-3 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-heading font-semibold">Verfügbare Modelle</h3>
          <Button variant="outline" size="sm" onClick={refresh} disabled={loading}><RefreshCw className="h-4 w-4" /> Aktualisieren</Button>
        </div>
        {loading && <p role="status" className="text-sm text-muted-foreground">Modelle werden geladen …</p>}
        {error && <p role="alert" className="text-sm text-destructive">{error.message}</p>}
        {!loading && !error && choices.length === 0 && <p className="text-sm text-muted-foreground">Für diese Gebäudeauswahl ist kein Modell hinterlegt.</p>}
        <ul className="divide-y divide-border">
          {choices.map((item) => <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
            <div className="min-w-0">
              <p className="break-words text-sm font-medium">{item.name}</p>
              <p className="text-xs text-muted-foreground">{item.buildingName || (item.example ? 'Beispielmodell' : 'IFC-Modell')}</p>
            </div>
            <Button size="sm" variant="outline" onClick={() => chooseModel(String(item.id))} aria-label={item.name + ' in 3D öffnen'}>In 3D öffnen</Button>
          </li>)}
        </ul>
      </section>
    </>}
    {view !== 'modelle' && <section className="glass-card surface overflow-hidden" aria-label={planMode ? '2D-Grundrisse' : 'Modellarbeitsfläche'}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3 sm:px-5">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-3">
          <label htmlFor="ifc-model" className="text-xs font-semibold text-muted-foreground">Modell</label>
          <select id="ifc-model" className="min-h-11 min-w-0 max-w-full flex-1 rounded-xl border border-border bg-background px-3 py-2 text-sm sm:max-w-sm"
            value={model?.id ?? ''} onChange={event => chooseModel(event.target.value)} disabled={!choices.length}>
            {!model && <option value="">{loading ? 'Modelle werden geladen …' : 'Modell auswählen …'}</option>}
            {choices.map(item => <option key={item.id} value={item.id}>{item.buildingName ? item.buildingName + ' · ' : ''}{item.name}</option>)}
          </select>
        </div>
        <Button variant="ghost" size="sm" onClick={refresh} disabled={loading} aria-label="Modellliste aktualisieren"><RefreshCw className={loading ? 'h-4 w-4 animate-spin' : 'h-4 w-4'} /></Button>
      </div>
      {error && <p role="alert" className="px-4 py-3 text-sm text-destructive">{error.message}</p>}
      {model ? model.buildingID && scope.can(model.buildingID, 'maintenance')
        ? <BimAssetModel key={[model.id, params.get('asset'), params.get('linkAsset')].join('/')} model={model}
          focusAsset={params.get('asset')} linkAsset={params.get('linkAsset')} planMode={planMode} />
        : <IFCModelFrame key={model.id} document={model} presentation="bim" planMode={planMode} />
        : <p role="status" className="p-6 text-sm text-muted-foreground">{loading ? 'Modellliste wird geladen …'
          : selection.building && !models.length && !error ? 'Für dieses Gebäude ist kein Modell hinterlegt.'
            : requested ? 'Dieses Modell ist in der aktuellen Gebäudeauswahl nicht verfügbar.' : 'Wähle ein Gebäude oder ein Modell aus.'}</p>}
    </section>}
  </div>;
}
