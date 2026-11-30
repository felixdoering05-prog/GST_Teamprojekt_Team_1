import {useEffect,useState} from 'react';
import {Activity,HardDrive,KeyRound,LayoutDashboard,RefreshCw,Users} from 'lucide-react';
import {request} from '@/api/base44Client';
import PageHeader from '@/components/PageHeader';
import WorkspaceNavigation from '@/components/WorkspaceNavigation';
import { useWorkspaceView } from '@/hooks/useWorkspaceView';
import {Button} from '@/components/ui/button';
const number=v=>Number(v||0).toLocaleString('de-DE');
const bytes=v=>v==null?'Nicht verfügbar':new Intl.NumberFormat('de-DE',{style:'unit',unit:Number(v)>=1073741824?'gigabyte':'megabyte',maximumFractionDigits:1}).format(Number(v)/(Number(v)>=1073741824?1073741824:1048576));
const stamp=v=>v?new Date(v).toLocaleString('de-DE'):'Noch keine Daten';
function Card({label,value,detail}){return <article className="surface p-5"><p className="text-sm text-muted-foreground">{label}</p><p className="my-2 text-2xl font-semibold">{value}</p>{detail&&<p className="text-xs text-muted-foreground">{detail}</p>}</article>;}
function Capacity({label,used,total,detail}){const percent=total?Math.max(0,Math.min(100,100*used/total)):0;return <article className="surface p-5"><h2 className="font-semibold">{label}</h2><p className="my-2 text-2xl font-semibold">{total?`${percent.toFixed(1)} %`:'Noch keine Messung'}</p><div role="progressbar" aria-label={label} aria-valuenow={Math.round(percent)} aria-valuemin={0} aria-valuemax={100} className="h-2 overflow-hidden rounded bg-slate-100"><div className={percent>85?'h-full bg-amber-500':'h-full bg-cyan-600'} style={{width:`${percent}%`}}/></div><p className="mt-3 text-xs text-muted-foreground">{detail}</p></article>;}
const VIEWS = [
 { value: 'uebersicht', label: 'Übersicht', icon: LayoutDashboard },
 { value: 'nutzung', label: 'KI und API', icon: Activity },
 { value: 'konten', label: 'Konten', icon: Users },
 { value: 'zugang', label: 'Serverzugänge', icon: KeyRound },
];

export default function Admin(){
 const [view, chooseView] = useWorkspaceView(VIEWS);
 const [data,setData]=useState(null),[users,setUsers]=useState(null),[offset,setOffset]=useState(0),[problem,setProblem]=useState(''),[busy,setBusy]=useState(false),[denied,setDenied]=useState(false);
 useEffect(()=>{
  let active=true,inFlight=false;
  async function load(){if(inFlight)return;inFlight=true;if(active)setBusy(true);
   try{const [overview,list]=await Promise.all([request('/admin/overview'),request(`/admin/users?limit=50&offset=${offset}`)]);if(active){setData(overview);setUsers(list);setProblem('');setDenied(false);}}
   catch(e){if(active){setProblem(e.message);if(e.status===403){setDenied(true);setData(null);setUsers(null);}}}
   finally{inFlight=false;if(active)setBusy(false);}
  }
  load();const timer=setInterval(()=>{if(!document.hidden)load();},30000);const refresh=()=>load();window.addEventListener('d21-admin-refresh',refresh);
  return ()=>{active=false;clearInterval(timer);window.removeEventListener('d21-admin-refresh',refresh);};
 },[offset]);
 const host=data?.host;
 return <div className="space-y-6">
 <PageHeader workspace title="Serververwaltung" description="Nur für die Projektadministration">
   <Button variant="outline" disabled={busy||denied} onClick={()=>window.dispatchEvent(new Event('d21-admin-refresh'))}><RefreshCw className={busy?'h-4 w-4 animate-spin':'h-4 w-4'}/>Aktualisieren</Button>
 </PageHeader>
 {!denied && <WorkspaceNavigation label="Verwaltungsbereiche" items={VIEWS} value={view} onChange={chooseView} />}
 {problem&&<p role="alert" className="rounded-xl bg-red-50 p-4 text-red-900">{problem}{data?' Angezeigt wird der letzte erfolgreich geladene Stand.':''}</p>}
 {!data&&!problem&&<p role="status">Serverdaten werden geladen …</p>}
 {data&&<>
 <p className="text-xs text-muted-foreground">Portal aktualisiert: {stamp(data.generated_at)} · Automatische Aktualisierung alle 30 Sekunden bei geöffneter Seite.</p>
 {view === 'uebersicht' && <section aria-label="Serverkapazität" className="space-y-3"><h2 className="flex items-center gap-2 text-lg font-semibold"><HardDrive className="h-5 w-5"/>Serverkapazität</h2>
 {(data.host_error||data.host_stale)&&<p role="status" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{data.host_error||'Die Host-Messung ist älter als zwei Minuten. Werte sind möglicherweise veraltet.'}</p>}
 <div className="grid gap-4 md:grid-cols-3"><Capacity label="CPU" used={host?.cpu_percent||0} total={host?.cpu_percent==null?0:100} detail={`${host?.cpu_cores||'–'} CPU-Kerne · Messung: ${stamp(host?.collected_at)}`}/><Capacity label="Arbeitsspeicher" used={host?.memory?.used} total={host?.memory?.total} detail={host?`${bytes(host.memory?.used)} von ${bytes(host.memory?.total)} · verfügbar ${bytes(host.memory?.available)}`:'Host-Messung fehlt'}/><Capacity label="Server-Festplatte" used={host?.disk?.used} total={host?.disk?.total} detail={host?`${bytes(host.disk?.used)} von ${bytes(host.disk?.total)} · verfügbar ${bytes(host.disk?.available)}`:'Host-Messung fehlt'}/></div>
 <p className="text-xs text-muted-foreground">Host-Werte des Servers, keine Schätzung aus dem API-Container. Laufzeit: {host?`${number(Math.floor(host.uptime_seconds/86400))} Tage`:'–'}.</p></section>}
 {view === 'nutzung' && <section className="space-y-3"><h2 className="flex items-center gap-2 text-lg font-semibold"><Activity className="h-5 w-5"/>KI und API-Nutzung</h2><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><Card label="KI-Anfragen · rollierende 24 h" value={`${number(data.ai.requests)} / ${number(data.ai.limits.project_24h)}`} detail={`${number(data.ai.successful)} erfolgreich · ${number(data.ai.failed)} fehlgeschlagen · ${number(data.ai.processing)} in Bearbeitung`}/><Card label="Anfragen am Limit" value={number(data.ai.limited)} detail="Vom App-Cache erfasste abgewiesene Anbieteranfragen / 24 h"/><Card label="HTTP-API-Anfragen" value={number(data.http.requests)} detail={`${number(data.http.errors)} mit Status 4xx/5xx · stündliches 24-h-Fenster`}/><Card label="Mittlere API-Antwortzeit" value={`${Number(data.http.average_ms||0).toFixed(0)} ms`} detail="Nur seit Beginn der neuen Erfassung"/></div>
 <div className="surface space-y-2 p-5 text-sm"><p><strong>Konfigurierter Anbieter:</strong> {data.ai.provider} · {data.ai.model}</p><p>Konfiguration eingeschaltet: {data.ai.enabled?'Ja':'Nein'} · Schlüsseldatei vorhanden: {data.ai.key_configured?'Ja':'Nein'}</p><p><strong>App-Limits:</strong> {data.ai.limits.account_24h} je Konto / 24 h, {data.ai.limits.project_24h} projektweit / 24 h, {data.ai.limits.account_minute} je Konto / Minute, {data.ai.limits.concurrent} gleichzeitig.</p><p className="text-muted-foreground">{data.ai.note}</p><p className="text-muted-foreground">{data.ai.provider_limits}</p><p className="text-muted-foreground">HTTP-Erfassung ab {stamp(data.http.since)}. {data.http.note}</p></div>
 {data.http.series.length>0&&<details className="surface p-5"><summary className="cursor-pointer font-semibold">HTTP-Verlauf nach Stunden</summary><div className="mt-3 max-h-64 overflow-auto"><table className="w-full text-left text-sm"><thead><tr><th>Stunde</th><th>Anfragen</th><th>4xx/5xx</th></tr></thead><tbody>{data.http.series.map(row=><tr key={row.hour}><td className="py-2">{stamp(row.hour)}</td><td>{number(row.requests)}</td><td>{number(row.errors)}</td></tr>)}</tbody></table></div></details>}
 </section>}
 {view === 'uebersicht' && <section className="space-y-3"><h2 className="text-lg font-semibold">Dienste und Speicher</h2><div className="grid gap-4 sm:grid-cols-3"><Card label="Gebäude / Dateien" value={`${number(data.counts.buildings)} / ${number(data.counts.files)}`} detail={`Hochgeladene Dateien: ${bytes(data.counts.file_bytes)}`}/><Card label="PostgreSQL-Datenbank" value={bytes(data.counts.database_bytes)} detail="Dateiablage ist Teil der Datenbank; Werte nicht addieren."/><Card label="Aktive App-Sitzungen" value={number(data.counts.sessions)} detail="Noch nicht abgelaufen, nicht gleichbedeutend mit gerade online."/></div>
 <div className="surface overflow-x-auto p-5"><table className="w-full text-left text-sm"><thead><tr><th>Dienst</th><th>Zustand</th><th>CPU</th><th>Arbeitsspeicher</th></tr></thead><tbody>{(host?.containers||[]).map(row=><tr key={row.name} className="border-t"><td className="py-3 pr-4">{row.name}</td><td className="pr-4">{row.status||row.state}</td><td className="pr-4">{row.cpu||'–'}</td><td>{row.memory||'–'}</td></tr>)}</tbody></table>{(!host||host.container_error)&&<p className="mt-3 text-sm text-muted-foreground">{host?.container_error||'Dienstdaten noch nicht verfügbar.'}</p>}</div></section>}
 {view === 'konten' && <section className="space-y-3"><h2 className="flex items-center gap-2 text-lg font-semibold"><Users className="h-5 w-5"/>Registrierte App-Konten ({users?.total||0})</h2><div className="surface overflow-x-auto p-5"><table className="w-full text-left text-sm"><thead><tr><th className="pr-5">Konto / E-Mail</th><th className="pr-5">Registriert</th><th className="pr-5">Sitzungen</th><th className="pr-5">Gebäude / Dateien</th><th>KI / 24 h</th></tr></thead><tbody>{users?.users.map(u=><tr key={u.id} className="border-t"><td className="py-3 pr-5"><p className="font-semibold">{u.name}{u.admin?' · Administrator':''}</p><p className="text-muted-foreground">{u.email}</p></td><td className="pr-5">{stamp(u.created_at)}</td><td className="pr-5">{number(u.active_sessions)}</td><td className="pr-5">{number(u.buildings)} / {bytes(u.file_bytes)}</td><td>{number(u.ai_requests)} / {data.ai.limits.account_24h}</td></tr>)}</tbody></table></div><div className="flex items-center gap-3"><Button variant="outline" disabled={offset===0||busy} onClick={()=>setOffset(Math.max(0,offset-50))}>Zurück</Button><span className="text-xs">{users?.total?`${offset+1}–${Math.min(offset+50,users.total)} von ${users.total}`:'Keine Konten'}</span><Button variant="outline" disabled={!users||offset+50>=users.total||busy} onClick={()=>setOffset(offset+50)}>Weiter</Button></div></section>}
 {view === 'zugang' && <section className="space-y-3"><h2 className="text-lg font-semibold">Serverzugänge per SSH / SFTP</h2><p className="text-sm text-muted-foreground">Nur öffentliche Schlüsselfingerabdrücke und hinterlegte Bezeichnungen. Ein Schlüsselkommentar ist kein verifizierter Personenname. App-Konten und Serverzugänge sind getrennt.</p>{(host?.ssh_access||[]).map(access=><article className="surface space-y-2 p-5" key={access.user}><h3 className="font-semibold">{access.user} · {access.root?'Root-Zugang':access.access}</h3>{access.keys.map((key,i)=><div key={i} className="break-all text-xs"><p>{key.label} · {key.type}</p><code>{key.fingerprint}</code></div>)}</article>)}</section>}
 </>}
 </div>;
}
