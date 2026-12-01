import { useCallback, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { request } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { SelectField } from '@/components/Field';
import { assetURL } from '@/lib/operations';
import IFCModelFrame from './IFCModelFrame';

const pickOptions = [
  { value: 'auto', label: 'Automatisch' },
  { value: 'element', label: 'Bauteile' },
  { value: 'room', label: 'Räume' },
];

export default function BimAssetModel({ model, focusAsset, linkAsset, planMode }) {
  const building = model.buildingID;
  const client = useQueryClient();
  const navigate = useNavigate();
  const [pickMode, setPickMode] = useState(linkAsset ? 'element' : 'auto');
  const [selected, setSelected] = useState(null);
  const [missing, setMissing] = useState(false);
  const [failure, setFailure] = useState('');
  const [saving, setSaving] = useState(false);
  const assetsKey = ['technical-assets', building];
  const assets = useQuery({
    queryKey: assetsKey, queryFn: () => request(`/buildings/${building}/assets`),
    enabled: Boolean(focusAsset || linkAsset), retry: false,
  });
  const items = assets.data?.items ?? [];
  const editing = items.find(asset => String(asset.id) === linkAsset);
  const reference = items.find(asset => String(asset.id) === focusAsset)?.ifc_reference;
  const focus = reference?.model_id === String(model.id) ? reference : null;
  const canLink = editing && assets.data?.can_edit;

  const receive = useCallback(event => {
    if (event.type === 'd21-bim-object-selection') {
      setSelected(event.object ?? null);
      setFailure('');
    } else if (event.type === 'd21-bim-object-focus-result') {
      setMissing(!event.found);
    }
  }, []);

  async function save() {
    if (!selected || !canLink || saving) return;
    setFailure('');
    setSaving(true);
    try {
      await request(`/buildings/${building}/assets/${editing.id}/ifc-reference`, {
        method: 'PUT', body: { revision: editing.revision, reference: { ...selected, model_id: String(model.id) } },
      });
      await client.invalidateQueries({ queryKey: assetsKey });
      navigate(assetURL(building, editing.id));
    } catch (error) { setFailure(error.message); }
    finally { setSaving(false); }
  }

  return <>
    {!planMode && <div className="flex flex-wrap items-end gap-3 border-b px-4 py-3 sm:px-5">
      <SelectField label="Objektauswahl" aria-label="Objektauswahl" options={pickOptions} value={pickMode} onChange={event => setPickMode(event.target.value)} />
      {canLink && <>
        <p className="min-w-0 flex-1 break-words pb-2 text-sm" aria-live="polite">
          {selected ? selected.label : `Wähle ein IFC-Objekt für „${editing.name}“.`}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={save} disabled={!selected || saving}>Verknüpfung speichern</Button>
          <Button size="sm" variant="ghost" asChild><Link to={assetURL(building, editing.id)}>Abbrechen</Link></Button>
        </div>
      </>}
      {assets.isError && <p role="alert" className="w-full text-sm text-destructive">{assets.error.message}</p>}
      {linkAsset && assets.isSuccess && !canLink && <p role="alert" className="w-full text-sm text-destructive">Diese Anlage kann hier nicht verknüpft werden.</p>}
      {failure && <p role="alert" className="w-full text-sm text-destructive">{failure}</p>}
      {(missing || (focusAsset && assets.isSuccess && !focus)) && <p role="status" className="w-full text-sm text-warning">
        Das verknüpfte IFC-Objekt ist in diesem Modell nicht verfügbar.
      </p>}
    </div>}
    <IFCModelFrame document={model} presentation="bim" planMode={planMode} objectFocus={focus} objectPickMode={pickMode} onObjectEvent={receive} />
  </>;
}
