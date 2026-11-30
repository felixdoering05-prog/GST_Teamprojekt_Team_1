import { useQuery } from '@tanstack/react-query';
import { request } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import FloorSection from './FloorSection';

export default function SharedBuildingStructure({ buildingId }) {
  const structure = useQuery({
    queryKey: ['building-structure', buildingId, 'room-cards'],
    queryFn: () => request(`/buildings/${buildingId}/structure?details=1`),
    refetchOnWindowFocus: true,
  });
  if(structure.isPending)return <p role="status">Gebäudestruktur wird geladen …</p>;
  if(structure.isError)return <div className="flex flex-wrap items-center gap-3">
    <p role="alert" className="text-sm text-destructive">{structure.error.message}</p>
    <Button size="sm" variant="outline" onClick={()=>structure.refetch()}>Erneut versuchen</Button>
  </div>;
  const {floors,rooms}=structure.data;
  const ordered=[...floors].sort((a,b)=>(a.level??0)-(b.level??0)||a.name.localeCompare(b.name,'de'));
  const floorIDs=new Set(floors.map(floor=>floor.id));
  return <div className="space-y-4">{[...ordered,null].map(floor=><FloorSection key={floor?.id??'unassigned'} floor={floor}
    rooms={rooms.filter(room=>floor?room.floor_id===floor.id:!floorIDs.has(room.floor_id))}/>)}</div>;
}
