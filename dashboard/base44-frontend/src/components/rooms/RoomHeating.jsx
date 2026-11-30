import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ChevronDown, Thermometer } from 'lucide-react';
import { request } from '@/api/base44Client';
import { useBuildingScope } from '@/hooks/useBuildingScope';
import { formatNumber, formatValue } from '@/lib/metrics';
import { roomDetailLink, roomDisplayName } from '@/lib/roomLocation';

function useHeating(buildingID) {
  const scope = useBuildingScope();
  const enabled = Boolean(scope?.can(buildingID, 'structure') && scope.can(buildingID, 'sensors'));
  const query = useQuery({
    queryKey: ['room-heating', scope?.team?.id, String(buildingID)],
    queryFn: () => request(`/buildings/${buildingID}/telemetry/heating`),
    enabled,
    refetchInterval: 60_000,
    retry: false,
  });
  return enabled && query.isSuccess ? query.data.rooms : [];
}

function Temperatures({ heating }) {
  return (
    <dl className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
      <div>
        <dt className="text-xs text-muted-foreground">Solltemperatur</dt>
        <dd className="tabular font-semibold">{formatValue('temperature', heating.target_c)}</dd>
      </div>
      <div>
        <dt className="text-xs text-muted-foreground">Isttemperatur</dt>
        <dd className="tabular font-semibold">{formatValue('temperature', heating.actual_c)}</dd>
      </div>
    </dl>
  );
}

export function RoomHeatingOverview({ buildingID }) {
  const rooms = useHeating(buildingID).filter(room => room.heating.check_balancing)
    .sort((a, b) => b.heating.difference_c - a.heating.difference_c);
  if (!rooms.length) return null;

  return (
    <details className="surface group p-5">
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2 font-semibold">
        <Thermometer className="h-4 w-4 text-amber-600 dark:text-amber-300" aria-hidden="true" />
        <span>Hydraulischen Abgleich prüfen</span>
        <span className="ml-auto flex items-center gap-2 text-sm font-normal text-muted-foreground">
          {rooms.length} {rooms.length === 1 ? 'Raum' : 'Räume'}
          <ChevronDown className="h-4 w-4 group-open:rotate-180" aria-hidden="true" />
        </span>
      </summary>
      <ul className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {rooms.map(room => (
          <li key={room.id}>
            <Link to={roomDetailLink(buildingID, room.id)} className="block h-full space-y-2 rounded-xl border border-border p-3 hover:border-primary">
              <span className="block break-words text-sm font-semibold text-primary">{roomDisplayName(room) || 'Raum ohne Namen'}</span>
              <Temperatures heating={room.heating} />
            </Link>
          </li>
        ))}
      </ul>
    </details>
  );
}

export default function RoomHeating({ buildingID, roomID }) {
  const heating = useHeating(buildingID).find(room => room.id === roomID)?.heating;
  if (!heating) return null;
  const measuredAt = new Date(heating.measured_at);

  return (
    <section className="surface space-y-3 p-5">
      <h4 className="flex items-center gap-2 font-heading text-sm font-semibold">
        <Thermometer className="h-4 w-4 text-primary" aria-hidden="true" /> Heizungsbewertung
      </h4>
      <Temperatures heating={heating} />
      {heating.check_balancing && (
        <div className="space-y-1 rounded-xl bg-amber-500/10 p-3 text-sm">
          <p className="font-semibold text-amber-800 dark:text-amber-200">Hydraulischen Abgleich prüfen</p>
          <p><strong className="tabular">{formatNumber('temperature', heating.difference_c)}</strong> °C unter Soll</p>
          <p>Seit mindestens zwei Stunden bleibt die Temperatur unter Soll und steigt kaum. Lass den hydraulischen Abgleich durch einen Fachbetrieb prüfen.</p>
        </div>
      )}
      <p className="text-xs text-muted-foreground">
        <span>Vilisto · Messung am Thermostat</span> · <time dateTime={heating.measured_at}>{measuredAt.toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}</time>
      </p>
    </section>
  );
}
