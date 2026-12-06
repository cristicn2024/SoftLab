import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { api } from '../services/api';
import { useSesionActiva } from '../compartido/sesionContext';
import { P } from '../compartido/layout/menu';

type Study = { id: number; code: string; name: string; price: string; status: boolean; department: string; sampleType: string; genderRestriction?: string; containerType?: string | null; sampleVolume?: number | string | null; sampleVolumeUnit?: string | null; fastingHours?: number | null; preparationInstructions?: string | null; medicationWarnings?: string | null; additionalInstructions?: string | null };
type Profile = Study & { tests: { test: Study; testId: number }[] };
type Audit = { id: number; userName: string; createdAt: string; before: unknown; after: unknown };

export default function CatalogoPage({ kind }: { kind: 'studies' | 'profiles' }) {
  const [catalog, setCatalog] = useState<{ studies: Study[]; profiles: Profile[] }>({ studies: [], profiles: [] });
  const [error, setError] = useState('');
  const [audits, setAudits] = useState<Audit[]>([]);
  const [showAudit, setShowAudit] = useState(false);
  const verBitacora = (useLocation().state as { verBitacora?: boolean } | null)?.verBitacora === true;
  const sesion = useSesionActiva()
  const admin = sesion.permisos.includes(P.catalogo);
  const message = (e: unknown) => {
    const body = (e as { response?: { data?: { message?: string; error?: string | { mensaje?: string } } } }).response?.data;
    return body?.message ?? (typeof body?.error === 'string' ? body.error : body?.error?.mensaje) ?? 'No se pudo completar la operación';
  };
  useEffect(() => {
    let active = true;
    setShowAudit(false); setError('');
    if (verBitacora && kind === 'studies') api.get('/catalogo/bitacora').then(r => { if (active) { setAudits(r.data); setShowAudit(true); } }).catch(e => { if (active) setError(message(e)); });
    api.get('/catalogo').then(r => { if (active) setCatalog(r.data); }).catch(e => { if (active) setError(message(e)); });
    return () => { active = false; };
  }, [kind, verBitacora]);
  return <main className="sl-pagina">
    <h1>{kind === 'studies' ? 'Estudios' : 'Perfiles'}</h1>
    {admin && <>{kind === 'studies' ? <Link to="/catalogo/estudios/nuevo">Crear estudio</Link> : <Link to="/catalogo/perfiles/nuevo">Crear perfil</Link>}{' '}
      <button onClick={async () => { try { setAudits((await api.get('/catalogo/bitacora')).data); setShowAudit(true); } catch (e) { setError(message(e)); } }}>Ver bitácora</button>{' '}
      {kind === 'studies' && <Link to="/catalogo/estudios/externos">Estudios externos</Link>}</>}
    {error && <p role="alert">{error}</p>}
    <table style={{ width: '100%', marginTop: 24, textAlign: 'left' }}><thead><tr><th>Clave</th><th>Nombre</th><th>Detalle</th><th>Estatus</th><th>Acciones</th></tr></thead>
      <tbody>{catalog[kind].map(item => <tr key={item.id}><td>{item.code}</td><td>{item.name}</td>
        <td>{'tests' in item ? <>{item.tests.map(t => t.test.name).join(', ')}{item.tests.some(t => !t.test.status) && <p role="alert">Incluye estudios inactivos</p>}</> : <>{item.department} · {item.sampleType} · {item.genderRestriction === 'F' ? 'Femenino' : item.genderRestriction === 'M' ? 'Masculino' : 'Ambos'}</>}</td>
        <td>{item.status ? 'Activo' : 'Inactivo'}</td><td>{admin && <Link to={`/catalogo/${'tests' in item ? 'perfiles' : 'estudios'}/${item.id}/editar`}>Editar / desactivar</Link>}</td></tr>)}</tbody>
    </table>
    {catalog[kind].length === 0 && <p>Aún no hay registros.</p>}
    {showAudit && <section><h2>Bitácora de cambios</h2>{audits.map(a => <details key={a.id}><summary>{new Date(a.createdAt).toLocaleString()} · {a.userName}</summary><h3>Valor anterior</h3><pre>{JSON.stringify(a.before, null, 2)}</pre><h3>Valor nuevo</h3><pre>{JSON.stringify(a.after, null, 2)}</pre></details>)}</section>}
  </main>;
}

