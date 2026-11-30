import { ChevronDown, GripVertical, Layers, Pencil, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import StatusChip from '@/components/StatusChip';
import { formatValue, metric } from '@/lib/metrics';
import { readingsForRoom, statusFromReadings } from '@/lib/roomMetrics';

export default function FloorSection({
  floor, floors, rooms, sensors = [], latest = {}, thresholds,
  onEditFloor, onDeleteFloor, onAddRoom, onEditRoom, onDeleteRoom,
  draggedRoom, onDragRoom, onMoveRoom, moving,
}) {
  const roomList = [...rooms].sort((a,b)=>String(a.room_code).localeCompare(String(b.room_code),'de',{numeric:true}) || a.name.localeCompare(b.name,'de'));
  const target = floor?.id ?? null;
  const canDrop = !!onMoveRoom && !!draggedRoom && (draggedRoom.floor_id ?? null) !== target && !moving;

  return <section className={`surface space-y-4 p-4 sm:p-5 ${canDrop?'outline outline-1 outline-primary/50':''}`}
    onDragOver={event=>{if(canDrop){event.preventDefault();event.dataTransfer.dropEffect='move';}}}
    onDrop={event=>{if(canDrop){event.preventDefault();onMoveRoom(draggedRoom,target);}}}>
    <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-3">
      <div className="flex items-center gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"><Layers className="h-5 w-5" aria-hidden="true"/></span>
        <div><h3 className="font-heading font-semibold">{floor?.name ?? 'Nicht zugewiesen'}</h3>
          <p className="text-xs text-muted-foreground">{floor?.level != null && `Ebene ${floor.level} · `}{roomList.length} {roomList.length===1?'Raum':'Räume'}</p></div>
      </div>
      <div className="flex flex-wrap gap-1">
        {onAddRoom && <Button size="sm" variant="outline" onClick={onAddRoom}><Plus className="h-4 w-4"/>Raum</Button>}
        {floor && onEditFloor && <Button size="icon" variant="ghost" onClick={onEditFloor} title="Geschoss bearbeiten" aria-label={floor.name+' bearbeiten'}><Pencil className="h-4 w-4"/></Button>}
        {floor && onDeleteFloor && <Button size="icon" variant="ghost" onClick={onDeleteFloor} title="Geschoss löschen" aria-label={floor.name+' löschen'}><Trash2 className="h-4 w-4 text-destructive"/></Button>}
      </div>
    </div>
    {roomList.length ? <div className="grid items-start gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {roomList.map(room=>{
        const roomSensors = sensors.filter(sensor=>sensor.room_id===room.id);
        const readings = readingsForRoom(room,roomSensors,latest,thresholds);
        return <details key={room.id} className="group min-w-0 rounded-xl border bg-card">
          <summary className="flex cursor-pointer list-none items-start gap-2 rounded-xl p-3 focus-visible:outline-primary">
            {onDragRoom && <span draggable={!moving} aria-hidden="true" title="Raum in ein anderes Geschoss ziehen" className="shrink-0 cursor-grab py-0.5 text-muted-foreground"
              onDragStart={event=>{event.dataTransfer.setData('text/plain',String(room.id));event.dataTransfer.effectAllowed='move';onDragRoom(room);}}
              onDragEnd={()=>onDragRoom(null)}><GripVertical className="h-4 w-4"/></span>}
            <span className="min-w-0 flex-1"><span className="block break-words text-sm font-semibold">{room.name}</span><span className="block break-words text-xs text-muted-foreground">{room.room_code}</span></span>
            <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground group-open:rotate-180" aria-hidden="true"/>
          </summary>
          <div className="space-y-3 border-t p-3 text-sm">
            {roomSensors.length>0 && <StatusChip level={statusFromReadings(readings)} size="xs"/>}
            <dl className="grid grid-cols-2 gap-2 break-words text-xs">
              {[
                ['Nutzung',room.usage],['Fläche',room.area_m2!=null?`${room.area_m2} m²`:null],
                ['Max. Personen',room.occupants_max],['Revit-ID',room.revit_room_id],
                ...Object.entries(readings).filter(([,reading])=>reading.value!=null).map(([key,reading])=>[metric(key).label,formatValue(key,reading.value)]),
              ].filter(([,value])=>value!=null && value!=='').map(([label,value])=><div key={label}><dt className="text-muted-foreground">{label}</dt><dd className="font-medium">{value}</dd></div>)}
            </dl>
            {roomSensors.length>0 && <p className="break-words text-xs text-muted-foreground">Sensoren · {roomSensors.map(sensor=>sensor.sensor_code).join(', ')}</p>}
            {room.notes && <p className="whitespace-pre-wrap break-words text-xs">{room.notes}</p>}
            {onMoveRoom && <label className="grid gap-1 text-xs font-medium">Geschoss
              <select className="titan-select" disabled={moving} value={room.floor_id ?? ''} onChange={event=>onMoveRoom(room,event.target.value||null)}>
                <option value="">Nicht zugewiesen</option>{floors.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </label>}
            {(onEditRoom||onDeleteRoom) && <div className="flex flex-wrap gap-1">
              {onEditRoom && <Button size="sm" variant="outline" onClick={()=>onEditRoom(room)}><Pencil className="h-3.5 w-3.5"/>Bearbeiten</Button>}
              {onDeleteRoom && <Button size="icon" variant="ghost" onClick={()=>onDeleteRoom(room)} aria-label={room.name+' löschen'}><Trash2 className="h-4 w-4 text-destructive"/></Button>}
            </div>}
          </div>
        </details>;
      })}
    </div> : <p className="py-4 text-sm text-muted-foreground">Hier sind keine Räume zugewiesen.</p>}
  </section>;
}
