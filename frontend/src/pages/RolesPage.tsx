import { useCallback, useEffect, useState } from 'react';
import { SESION } from '../compartido/sesion';
import {
  actualizarRol,
  crearRol,
  listarAuditoria,
  listarPermisos,
  listarRoles,
  type AuditoriaRol,
  type ModuloPermisos,
  type Rol,
} from '../services/roles';
import './RolesPage.css';

const ROLES_ADMINISTRADOR = ['admin', 'Administrador', 'Administradora'];

function mensajeDeError(error: unknown): string {
  const cuerpo = (
    error as {
      response?: {
        data?: {
          error?: string | { mensaje?: string | string[] };
          message?: string | string[];
        };
      };
    }
  ).response?.data;

  const detalle = cuerpo?.error;
  if (typeof detalle === 'string') return detalle;
  const mensaje = detalle !== undefined && typeof detalle === 'object' ? detalle.mensaje : undefined;
  if (Array.isArray(mensaje)) return mensaje.join('. ');
  if (typeof mensaje === 'string') return mensaje;
  if (Array.isArray(cuerpo?.message)) return cuerpo.message.join('. ');
  if (typeof cuerpo?.message === 'string') return cuerpo.message;
  return 'No se pudo completar la operación';
}

function fechaCorta(valor: string): string {
  const fecha = new Date(valor);
  if (Number.isNaN(fecha.getTime())) return valor;
  return fecha.toLocaleString();
}


/** Igual que el backend: sin acentos, sin mayúsculas y con espacios simples. */
function normalizarNombre(valor: string): string {
  return valor.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

function textoAplicacion(usuarios: number): string {
  if (usuarios === 1) return 'Al guardar, el cambio se aplica de inmediato al usuario con este rol.';
  return `Al guardar, el cambio se aplica de inmediato a los ${usuarios} usuarios con este rol.`;
}

export default function RolesPage() {
  const esAdministrador = ROLES_ADMINISTRADOR.includes(SESION.rol);
  const [roles, setRoles] = useState<Rol[]>([]);
  const [catalogo, setCatalogo] = useState<ModuloPermisos[]>([]);
  const [auditoria, setAuditoria] = useState<AuditoriaRol[]>([]);
  const [verAuditoria, setVerAuditoria] = useState(false);
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [formAbierto, setFormAbierto] = useState(false);
  const [edicion, setEdicion] = useState<number | null>(null);
  const [nombre, setNombre] = useState('');
  const [permisos, setPermisos] = useState<string[]>([]);

  const cargar = useCallback(async () => {
    setCargando(true);
    setError('');
    try {
      const [lista, permisosCatalogo] = await Promise.all([listarRoles(), listarPermisos()]);
      setRoles(lista);
      setCatalogo(permisosCatalogo);
    } catch (fallo) {
      setError(mensajeDeError(fallo));
    } finally {
      setCargando(false);
    }
  }, []);

  // Carga inicial: el estado solo cambia cuando llega la respuesta.
  useEffect(() => {
    let vigente = true;
    Promise.all([listarRoles(), listarPermisos()])
      .then(([lista, permisosCatalogo]) => {
        if (!vigente) return;
        setRoles(lista);
        setCatalogo(permisosCatalogo);
      })
      .catch((fallo: unknown) => {
        if (vigente) setError(mensajeDeError(fallo));
      })
      .finally(() => {
        if (vigente) setCargando(false);
      });
    return () => {
      vigente = false;
    };
  }, []);

  const seleccionado = roles.find(rol => rol.id === edicion) ?? null;

  function abrirNuevo() {
    setEdicion(null);
    setNombre('');
    setPermisos([]);
    setFormAbierto(true);
    setError('');
    setAviso('');
  }

  function seleccionar(rol: Rol) {
    if (!esAdministrador) return;
    setEdicion(rol.id);
    setNombre(rol.name);
    setPermisos([...rol.permissions]);
    setFormAbierto(true);
    setError('');
    setAviso('');
  }

  function cancelar() {
    setFormAbierto(false);
    setEdicion(null);
    setNombre('');
    setPermisos([]);
    setError('');
  }

  function alternarPermiso(clave: string) {
    setPermisos(actuales =>
      actuales.includes(clave) ? actuales.filter(permiso => permiso !== clave) : [...actuales, clave],
    );
  }

  async function guardar(evento: React.FormEvent) {
    evento.preventDefault();
    setError('');
    setAviso('');

    // Se muestran todos los problemas juntos, no uno por intento.
    const nombreLimpio = nombre.trim().replace(/\s+/g, ' ');
    const problemas: string[] = [];
    if (nombreLimpio.length === 0) {
      problemas.push('El nombre del rol es obligatorio');
    } else if (nombreLimpio.length < 2 || nombreLimpio.length > 60) {
      problemas.push('El nombre del rol debe tener entre 2 y 60 caracteres');
    } else if (roles.some(rol => rol.id !== edicion && normalizarNombre(rol.name) === normalizarNombre(nombreLimpio))) {
      problemas.push('Ya existe un rol con ese nombre en este laboratorio');
    }
    if (permisos.length === 0) problemas.push('Selecciona al menos un permiso');
    if (problemas.length > 0) {
      setError(problemas.join('. '));
      return;
    }

    setGuardando(true);
    try {
      const guardado =
        edicion === null
          ? await crearRol({ name: nombreLimpio, permissions: permisos })
          : await actualizarRol(edicion, { name: nombreLimpio, permissions: permisos });

      setEdicion(guardado.id);
      setNombre(guardado.name);
      setPermisos([...guardado.permissions]);
      setAviso(guardado.message);
      setRoles(await listarRoles());
    } catch (fallo) {
      setError(mensajeDeError(fallo));
    } finally {
      setGuardando(false);
    }
  }

  async function mostrarAuditoria() {
    setError('');
    try {
      setAuditoria(await listarAuditoria());
      setVerAuditoria(true);
    } catch (fallo) {
      setError(mensajeDeError(fallo));
    }
  }

  return (
    <main className="sl-pagina roles-pagina">
      <p className="sl-migas">Administración / Roles y permisos</p>
      <h1>Roles y permisos</h1>
      <p className="sl-subtitulo">
        Crea roles con el nombre de tus puestos reales y elige exactamente qué puede hacer cada uno
      </p>

      {esAdministrador && (
        <div className="roles-acciones">
          <button type="button" className="roles-boton-primario" onClick={abrirNuevo}>
            Crear / editar rol
          </button>
          <button type="button" onClick={() => void mostrarAuditoria()}>
            Ver historial
          </button>
        </div>
      )}

      {error !== '' && (
        <div className="sl-error" role="alert">
          <b>ERROR</b>
          <span>{error}</span>
          {roles.length === 0 && !cargando && (
            <button type="button" onClick={() => void cargar()}>
              Reintentar
            </button>
          )}
        </div>
      )}
      {aviso !== '' && (
        <p className="roles-aviso" role="status">
          {aviso}
        </p>
      )}

      <div className="roles-grid">
        <section className="roles-panel" aria-labelledby="titulo-roles-laboratorio">
          <h2 id="titulo-roles-laboratorio">Roles del laboratorio</h2>
          {cargando ? (
            <p className="sl-cargando">Cargando roles…</p>
          ) : roles.length === 0 ? (
            <div className="roles-vacio">
              <p>Aún no hay roles personalizados en este laboratorio.</p>
              {esAdministrador && (
                <button type="button" onClick={abrirNuevo}>
                  Crear el primer rol
                </button>
              )}
            </div>
          ) : (
            <ul className="roles-lista">
              {roles.map(rol => (
                <li key={rol.id}>
                  <button
                    type="button"
                    className={rol.id === edicion ? 'roles-item activo' : 'roles-item'}
                    aria-pressed={rol.id === edicion}
                    onClick={() => seleccionar(rol)}
                  >
                    <span>
                      <b>{rol.name}</b>
                      {rol.isSystem && <small>Sistema</small>}
                    </span>
                    <small>
                      {rol.userCount} {rol.userCount === 1 ? 'usuario' : 'usuarios'}
                    </small>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <p className="roles-historial-nota">El historial se conserva en cada cambio.</p>
        </section>

        {formAbierto && esAdministrador && (
          <section className="roles-panel" aria-labelledby="titulo-formulario-rol">
            <form onSubmit={guardar} className="roles-form" noValidate>
              <h2 id="titulo-formulario-rol">{edicion === null ? 'Nuevo rol' : 'Editar rol'}</h2>

              <label className="roles-campo" htmlFor="nombre-rol">
                Nombre del rol
                <input
                  id="nombre-rol"
                  name="nombre"
                  maxLength={60}
                  value={nombre}
                  onChange={evento => setNombre(evento.target.value)}
                  placeholder="Ej. Químico Analista"
                  aria-describedby="ayuda-nombre-rol"
                />
                <small id="ayuda-nombre-rol">Nombre libre: usa el de tu puesto real</small>
              </label>

              <fieldset className="roles-matriz">
                <legend>MÓDULO / SUBMÓDULO</legend>
                {catalogo.map(modulo => (
                  <div className="roles-modulo" key={modulo.module}>
                    <h3>{modulo.module}</h3>
                    {modulo.submodules.map(submodulo => (
                      <label className="roles-check" key={submodulo.key}>
                        <input
                          type="checkbox"
                          checked={permisos.includes(submodulo.key)}
                          onChange={() => alternarPermiso(submodulo.key)}
                        />
                        <span>
                          <b>{submodulo.label}</b>
                          <small>{submodulo.description}</small>
                        </span>
                      </label>
                    ))}
                  </div>
                ))}
              </fieldset>

              <p className="roles-nota">
                {edicion === null
                  ? 'Al guardar, el rol quedará disponible para asignarse al personal.'
                  : textoAplicacion(seleccionado?.userCount ?? 0)}
              </p>

              <div className="roles-botones">
                <button type="submit" className="roles-boton-primario" disabled={guardando}>
                  {guardando ? 'Guardando…' : 'Guardar rol'}
                </button>
                <button type="button" onClick={cancelar} disabled={guardando}>
                  Cancelar
                </button>
              </div>
            </form>
          </section>
        )}
      </div>

      {verAuditoria && (
        <section className="roles-panel roles-auditoria" aria-labelledby="titulo-historial-roles">
          <h2 id="titulo-historial-roles">Historial de cambios</h2>
          {auditoria.length === 0 ? (
            <p>Todavía no hay cambios registrados.</p>
          ) : (
            auditoria.map(registro => (
              <details key={registro.id}>
                <summary>
                  {fechaCorta(registro.createdAt)} · {registro.userName} ·{' '}
                  {registro.action === 'create' ? 'Creación' : 'Edición'} ·{' '}
                  {registro.role?.name ?? registro.after?.name ?? 'Rol'}
                </summary>
                <h3>Valor anterior</h3>
                <pre>{JSON.stringify(registro.before, null, 2)}</pre>
                <h3>Valor nuevo</h3>
                <pre>{JSON.stringify(registro.after, null, 2)}</pre>
              </details>
            ))
          )}
        </section>
      )}
    </main>
  );
}
