import { Files, UploadCloud } from 'lucide-react';
import PageHeader from '@/components/PageHeader';
import WorkspaceNavigation from '@/components/WorkspaceNavigation';
import BuildingSectionSelect from '@/components/rooms/BuildingSectionSelect';
import BuildingFiles from '@/components/rooms/BuildingFiles';
import { useBuildingSelection } from '@/hooks/useBuildingSelection';
import { useBuildingScope } from '@/hooks/useBuildingScope';
import { useWorkspaceView } from '@/hooks/useWorkspaceView';

const REGISTER = { value: 'register', label: 'Dokumentenregister', icon: Files };
const UPLOAD = { value: 'upload', label: 'Hochladen', icon: UploadCloud };

export default function Documents() {
  const selection = useBuildingSelection('documents');
  const scope = useBuildingScope();
  const canUpload = selection.building && scope.can(selection.building.id, 'documents', 'edit');
  const views = canUpload ? [REGISTER, UPLOAD] : [REGISTER];
  const [view, chooseView] = useWorkspaceView(views);
  return <div className="space-y-5">
    <PageHeader workspace title="Dokumente" description={scope.label} />
    <BuildingSectionSelect selection={selection} />
    {selection.building && <>
      {canUpload && <WorkspaceNavigation label="Dokumentenbereiche" items={views} value={view} onChange={chooseView} />}
      <BuildingFiles key={selection.building.id} building={selection.building} mode="registry" workspaceView={view} />
    </>}
  </div>;
}
