import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../services/api';
import { useSesionActiva } from '../compartido/sesionContext';
import { IndicadorDePasos, type PasoAsistente } from '../compartido/IndicadorDePasos';
import { filtrarEstudios } from '../features/catalogo-perfiles/formularioPerfil';
import './OrderCapturePage.css';

interface Concept {
  id: number;
  type: 'TEST' | 'PROFILE';
  code: string;
  name: string;
  price: number;
  genderRestriction: string;
  includedTestIds: number[];
}

interface Doctor {
  id: number;
  name: string;
  cedula?: string;
  specialty?: string;
}

interface Patient {
  id: number; firstName: string; lastName: string; patientCode: string | null; birthDate: string; gender: 'M' | 'F' | 'Other';
}
interface Branch { id: number; name: string }

interface OrderPreview {
  patientGender: Patient['gender'];
  indications: { studies: { id: number; code: string; name: string }[]; muestras: { tipo: string; contenedor: string | null; volumenes: string[]; estudios: string[] }[]; ayunos: { horas: number | null; texto: string; estudios: string[] }[]; preparacion: { texto: string; estudios: string[] }[]; medicamentos: { texto: string; estudios: string[] }[]; adicionales: { texto: string; estudios: string[] }[]; conflictos: string[]; externos?: { code: string; name: string; laboratorio: string; dias: number | null }[] };
  incompatibleStudies: { testId: number; code: string; name: string; reason: string }[];
}

interface OrdenCreada { folio: string; orderId?: number; shipmentFolios?: string[] }

// Pasos del asistente de captura. El orden importa: cada paso se valida antes de pasar al siguiente.
const PASOS: PasoAsistente[] = [
  { titulo: 'Paciente', descripcion: 'Sucursal y paciente' },
  { titulo: 'Médico', descripcion: 'Médico solicitante' },
  { titulo: 'Estudios', descripcion: 'Estudios y perfiles' },
  { titulo: 'Indicaciones', descripcion: 'Preparación del paciente' },
  { titulo: 'Confirmación', descripcion: 'Resumen y cobro' },
];
const PASO_PACIENTE = 0;
const PASO_MEDICO = 1;
const PASO_ESTUDIOS = 2;
const PASO_INDICACIONES = 3;
const PASO_CONFIRMACION = 4;

const ROLES_CON_EXCEPCION = ['admin', 'Administradora', 'Administrador'];

function avisoDeExterno(externo: { code: string; name: string; laboratorio: string; dias: number | null }): string {
  let texto = `${externo.code} · ${externo.name} se envía a ${externo.laboratorio}. El resultado puede tardar más`;
  if (externo.dias === 1) texto = `${texto} (entrega estimada: 1 día)`;
  if (externo.dias !== null && externo.dias > 1) texto = `${texto} (entrega estimada: ${externo.dias} días)`;
  return `${texto}.`;
}

function mensajeDelServidor(error: unknown, porDefecto: string): string {
  const detalle = (error as { response?: { data?: { error?: string | { mensaje?: string | string[] } } } }).response?.data?.error;
  if (typeof detalle === 'string' && detalle) return detalle;
  if (detalle && typeof detalle === 'object') {
    if (typeof detalle.mensaje === 'string' && detalle.mensaje) return detalle.mensaje;
    if (Array.isArray(detalle.mensaje) && detalle.mensaje.length > 0) return detalle.mensaje[0];
  }
  return porDefecto;
}

function textoDeSexo(gender: Patient['gender']): string {
  if (gender === 'F') return 'Femenino';
  if (gender === 'M') return 'Masculino';
  return 'Sexo no determinado';
}

function moneda(cantidad: number): string {
  return `$${cantidad.toFixed(2)}`;
}

function sinIndicaciones(preview: OrderPreview): boolean {
  const i = preview.indications;
  return [i.muestras, i.ayunos, i.preparacion, i.medicamentos, i.adicionales, i.conflictos, i.externos ?? [], preview.incompatibleStudies]
    .every((lista) => lista.length === 0);
}

export const OrderCapturePage: React.FC = () => {
  const sesion = useSesionActiva()
  const puedeAutorizarExcepcion = ROLES_CON_EXCEPCION.includes(sesion.rol);

  // Asistente
  const [paso, setPaso] = useState<number>(PASO_PACIENTE);
  const [intentoAvanzar, setIntentoAvanzar] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [errorEnvio, setErrorEnvio] = useState('');
  const [ordenCreada, setOrdenCreada] = useState<OrdenCreada | null>(null);

  const [patient, setPatient] = useState<Patient | null>(null);
  const [patientSearch, setPatientSearch] = useState('');
  const [patients, setPatients] = useState<Patient[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [branchId, setBranchId] = useState<number | null>(null);
  const [preview, setPreview] = useState<OrderPreview | null>(null);
  const [previewError, setPreviewError] = useState('');
  const [instructionReviewConfirmed, setInstructionReviewConfirmed] = useState(false);
  const [exceptionReasons, setExceptionReasons] = useState<Record<number, string>>({});

  // Médicos y Selección
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [selectedDoctorId, setSelectedDoctorId] = useState<string>('particular');
  const [showDoctorForm, setShowDoctorForm] = useState<boolean>(false);
  const [newDoctorName, setNewDoctorName] = useState<string>('');
  const [newDoctorCedula, setNewDoctorCedula] = useState<string>('');
  const [newDoctorSpecialty, setNewDoctorSpecialty] = useState<string>('');
  const [doctorsError, setDoctorsError] = useState<string>('');
  const [doctorFormError, setDoctorFormError] = useState<string>('');

  // Listado de estudios y perfiles (se filtra con el buscador) y conceptos de la orden
  const [query, setQuery] = useState<string>('');
  const [catalogo, setCatalogo] = useState<Concept[] | null>(null);
  const [catalogoError, setCatalogoError] = useState<string>('');
  const [intentoCatalogo, setIntentoCatalogo] = useState(0);
  const [selectedIndex, setSelectedIndex] = useState<number>(0);
  const [orderItems, setOrderItems] = useState<Concept[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [openOrderWarning, setOpenOrderWarning] = useState<boolean>(false);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const patientSearchRef = useRef<HTMLInputElement>(null);
  const tituloPasoRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    api.get('/branches').then((res) => {
      const loaded: Branch[] = res.data ?? [];
      setBranches(loaded);
      setBranchId((current) => current ?? loaded.find((branch) => branch.name === sesion.sucursal)?.id ?? loaded[0]?.id ?? null);
    }).catch(() => setPreviewError('No se pudieron consultar las sucursales del laboratorio.'));
  }, []);

  useEffect(() => {
    let active = true;
    api.get('/patients', { params: { q: patientSearch } }).then((res) => { if (active) setPatients(res.data ?? []); }).catch(() => { if (active) setPreviewError('No se pudo consultar el padrón de pacientes.'); });
    return () => { active = false; };
  }, [patientSearch]);

  useEffect(() => {
    let active = true;
    api.get('/doctors').then((res) => {
      if (active) { setDoctors(res.data ?? []); setDoctorsError(''); }
    }).catch((error) => {
      if (active) setDoctorsError(mensajeDelServidor(error, 'No se pudieron consultar los médicos solicitantes.'));
    });
    return () => { active = false; };
  }, []);

  // 1. Validar si el paciente tiene orden abierta hoy
  useEffect(() => {
    checkOpenOrder();
  }, [patient?.id]);

  const checkOpenOrder = async () => {
    if (!patient) { setOpenOrderWarning(false); return; }
    try {
      const res = await api.get(`/orders/check-open?patientId=${patient.id}`);
      setOpenOrderWarning(res.data.hasOpenOrder);
    } catch (err) {
      console.error(err);
    }
  };

  // Las indicaciones se recalculan cada vez que cambian el paciente o los conceptos. Mientras llega
  // la respuesta no hay vista previa, así el asistente no deja avanzar con indicaciones viejas.
  useEffect(() => {
    setPreview(null);
    if (!patient || orderItems.length === 0) { setPreviewError(''); return; }
    let active = true;
    api.post('/orders/indications/preview', { patientId: patient.id, items: orderItems }).then((res) => {
      if (active) { setPreview(res.data); setPreviewError(''); setExceptionReasons({}); setInstructionReviewConfirmed(false); }
    }).catch((error) => {
      if (active) setPreviewError(mensajeDelServidor(error, 'No se pudieron calcular las indicaciones de la orden.'));
    });
    return () => { active = false; };
  }, [patient?.id, orderItems]);

  // 2. Listado completo de estudios y perfiles; el buscador solo lo filtra.
  useEffect(() => {
    let active = true;
    api.get('/concepts').then((res) => {
      if (active) { setCatalogo(res.data ?? []); setCatalogoError(''); }
    }).catch(() => {
      if (active) setCatalogoError('No se pudo cargar el listado de estudios y perfiles.');
    });
    return () => { active = false; };
  }, [intentoCatalogo]);

  const visibles = catalogo ? filtrarEstudios(catalogo, query) : [];
  const indiceActivo = Math.min(selectedIndex, Math.max(visibles.length - 1, 0));
  const cambiarBusqueda = (texto: string) => {
    setQuery(texto);
    setSelectedIndex(0);
    document.getElementById('oc-sugerencias')?.scrollTo?.({ top: 0 });
  };

  const resaltar = (indice: number) => {
    setSelectedIndex(indice);
    document.getElementById(`oc-concepto-${indice}`)?.scrollIntoView?.({ block: 'nearest' });
  };

  // Al cambiar de paso, el foco va al primer campo útil (o al título del paso) para seguir con teclado.
  const primerRender = useRef(true);
  useEffect(() => {
    if (primerRender.current) { primerRender.current = false; return; }
    if (ordenCreada) return;
    if (paso === PASO_PACIENTE) patientSearchRef.current?.focus();
    else if (paso === PASO_ESTUDIOS) searchInputRef.current?.focus();
    else tituloPasoRef.current?.focus();
  }, [paso, ordenCreada]);

  // Tras agregar (o intentar agregar) un concepto, el foco regresa al buscador de estudios.
  useEffect(() => {
    if (paso === PASO_ESTUDIOS) searchInputRef.current?.focus();
  }, [orderItems, warnings, paso]);

  // 3. Atajos de Teclado del buscador de estudios
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      resaltar(Math.min(indiceActivo + 1, visibles.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      resaltar(Math.max(indiceActivo - 1, 0));
    } else if (e.key === 'Enter' && !e.ctrlKey && visibles.length > 0) {
      e.preventDefault();
      addConcept(visibles[indiceActivo]);
    }
  };

  // 4. Agregar concepto a la orden con validación de duplicados y perfiles
  const addConcept = (concept: Concept) => {
    const newWarnings: string[] = [];

    const isDuplicate = orderItems.some(
      (i) => i.id === concept.id && i.type === concept.type
    );

    if (isDuplicate) {
      setWarnings([
        `El concepto "${concept.name}" ya fue agregado a la orden.`
      ]);
      return;
    }

    const alreadyInProfile = orderItems.some((i) =>
      i.type === 'PROFILE' &&
      i.includedTestIds.some((tid) =>
        concept.includedTestIds.includes(tid)
      )
    );

    if (alreadyInProfile) {
      newWarnings.push(
        `El estudio "${concept.name}" ya está incluido en un perfil de esta orden.`
      );
    }

    setWarnings(newWarnings);
    setOrderItems([...orderItems, concept]);
    if (query !== '') cambiarBusqueda('');
  };

  const removeConcept = (index: number) => {
    setOrderItems(orderItems.filter((_, i) => i !== index));
    setWarnings([]);
  };

  const selectPatient = (id: number) => {
    const elegido = patients.find((item) => item.id === id) ?? null;
    if (elegido?.id === patient?.id) return;
    setPatient(elegido);
    // Los estudios dependen del paciente (sexo, incompatibilidades): al cambiarlo se reinician.
    setOrderItems([]);
    setWarnings([]);
    setPreview(null);
  };

  // Registrar médico sin salir de la orden
  const handleCreateDoctor = async () => {
    if (!newDoctorName.trim()) { setDoctorFormError('Ingresa el nombre del médico.'); return; }
    try {
      const res = await api.post('/doctors/express', {
        name: newDoctorName,
        cedula: newDoctorCedula,
        specialty: newDoctorSpecialty,
      });
      const created = res.data;
      setDoctors([...doctors, created]);
      setSelectedDoctorId(String(created.id));
      setShowDoctorForm(false);
      setDoctorFormError('');
      setNewDoctorName('');
      setNewDoctorCedula('');
      setNewDoctorSpecialty('');
    } catch (error) {
      setDoctorFormError(mensajeDelServidor(error, 'Error al registrar médico'));
    }
  };

  const totalAmount = orderItems.reduce((acc, curr) => acc + curr.price, 0);
  const selectedDoctor = doctors.find((doc) => String(doc.id) === selectedDoctorId);
  const selectedBranch = branches.find((branch) => branch.id === branchId);
  const conflictos = preview?.indications.conflictos ?? [];

  // Qué impide terminar un paso; cadena vacía si el paso está completo.
  const problemaDelPaso = (indice: number): string => {
    if (indice === PASO_PACIENTE) {
      if (!branchId) return 'Selecciona la sucursal donde se captura la orden.';
      if (!patient) return 'Selecciona un paciente para continuar.';
      return '';
    }
    if (indice === PASO_ESTUDIOS) {
      if (orderItems.length === 0) return 'Agrega al menos un estudio o perfil a la orden.';
      if (previewError) return previewError;
      if (!preview) return 'Espera a que se calculen las indicaciones de la orden.';
      return '';
    }
    if (indice === PASO_INDICACIONES) {
      if (previewError) return previewError;
      if (!preview) return 'No hay indicaciones calculadas para esta orden.';
      if (preview.indications.conflictos.length && !instructionReviewConfirmed) return 'Confirma que revisaste las indicaciones con conflicto.';
      if (preview.incompatibleStudies.length > 0 && !puedeAutorizarExcepcion) return 'La orden tiene estudios incompatibles con el paciente. Solo un administrador puede autorizar la excepción.';
      if (preview.incompatibleStudies.some((study) => !exceptionReasons[study.testId]?.trim())) return 'Cada estudio incompatible requiere motivo de excepción autorizado.';
      return '';
    }
    return '';
  };

  // Primer paso anterior a `hasta` que todavía tiene pendientes, o -1 si todos están completos.
  const primerPasoPendiente = (hasta: number): number => {
    for (let i = 0; i < hasta; i += 1) if (problemaDelPaso(i)) return i;
    return -1;
  };

  const pasoAlcanzable = (indice: number) => indice <= paso || primerPasoPendiente(indice) === -1;

  const irAPaso = (indice: number) => {
    if (!pasoAlcanzable(indice)) return;
    setIntentoAvanzar(false);
    setErrorEnvio('');
    setPaso(indice);
  };

  const avanzar = () => {
    if (problemaDelPaso(paso)) { setIntentoAvanzar(true); return; }
    setIntentoAvanzar(false);
    setPaso(Math.min(paso + 1, PASO_CONFIRMACION));
  };

  const retroceder = () => {
    setIntentoAvanzar(false);
    setErrorEnvio('');
    setPaso(Math.max(paso - 1, PASO_PACIENTE));
  };

  const reiniciar = () => {
    setPatient(null);
    setPatientSearch('');
    setOrderItems([]);
    setWarnings([]);
    setPreview(null);
    setQuery('');
    setSelectedDoctorId('particular');
    setShowDoctorForm(false);
    setIntentoAvanzar(false);
    setErrorEnvio('');
    setOrdenCreada(null);
    setPaso(PASO_PACIENTE);
  };

  const cancelar = () => {
    if ((patient || orderItems.length > 0) && !window.confirm('¿Descartar la orden en captura?')) return;
    reiniciar();
  };

  const handleConfirmOrder = async () => {
    if (enviando) return;
    const pendiente = primerPasoPendiente(PASO_CONFIRMACION);
    if (pendiente !== -1) { setPaso(pendiente); setIntentoAvanzar(true); return; }
    if (orderItems.length === 0 || !patient || !preview || !branchId) return;
    const approvals = preview.incompatibleStudies.map((study) => ({ testId: study.testId, reason: exceptionReasons[study.testId]?.trim() ?? '' }));
    setEnviando(true);
    setErrorEnvio('');
    try {
      const res = await api.post('/orders', {
        patientId: patient.id,
        branchId,
        doctorId: selectedDoctorId !== 'particular' ? Number(selectedDoctorId) : null,
        items: orderItems,
        totalAmount,
        reviewedInstructionConflicts: instructionReviewConfirmed,
        exceptionApprovals: approvals,
      });
      setOrdenCreada({ folio: res.data.folio, orderId: res.data.orderId, shipmentFolios: res.data.shipmentFolios });
    } catch (error) {
      setErrorEnvio(mensajeDelServidor(error, 'Error al registrar la orden'));
    } finally {
      setEnviando(false);
    }
  };

  // Ctrl + Enter avanza (o confirma en el último paso); F2 confirma la revisión de indicaciones.
  const handleWizardKeyDown = (e: React.KeyboardEvent) => {
    if (ordenCreada) return;
    if (e.ctrlKey && e.key === 'Enter') {
      e.preventDefault();
      if (paso === PASO_CONFIRMACION) handleConfirmOrder();
      else avanzar();
    } else if (e.key === 'F2' && paso === PASO_INDICACIONES && conflictos.length > 0) {
      e.preventDefault();
      setInstructionReviewConfirmed(true);
    }
  };

  const mensajePaso = intentoAvanzar ? problemaDelPaso(paso) : '';

  const encabezadoPaso = (titulo: string, descripcion: string) => (
    <header className="oc-encabezado">
      <h2 id="oc-titulo-paso" ref={tituloPasoRef} tabIndex={-1}>{titulo}</h2>
      <p>{descripcion}</p>
    </header>
  );

  const avisoOrdenAbierta = openOrderWarning && (
    <div className="oc-alerta" role="status">⚠️ El paciente ya cuenta con una orden abierta el día de hoy.</div>
  );

  const renderPacientePaso = () => (
    <>
      {encabezadoPaso('Paciente', 'Elige la sucursal y busca al paciente por nombre o clave.')}
      <div className="oc-campos">
        <label>Sucursal
          <select aria-label="Seleccionar sucursal" value={branchId ?? ''} onChange={(e) => setBranchId(Number(e.target.value) || null)}>
            <option value="">Selecciona una sucursal</option>{branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
          </select>
        </label>
        <label>Buscar paciente
          <input ref={patientSearchRef} value={patientSearch} onChange={(e) => setPatientSearch(e.target.value)} placeholder="Buscar por nombre o clave" />
        </label>
        <label className="oc-ancho">Paciente
          <select aria-label="Seleccionar paciente" value={patient?.id ?? ''} onChange={(e) => selectPatient(Number(e.target.value))}>
            <option value="">Selecciona un paciente</option>
            {patients.map((item) => <option key={item.id} value={item.id}>{item.firstName} {item.lastName} · {item.patientCode ?? `#${item.id}`} · {textoDeSexo(item.gender)}</option>)}
          </select>
          {patients.length === 0 && <small>No hay pacientes que coincidan con la búsqueda.</small>}
        </label>
      </div>
      {patient && (
        <div className="oc-ficha" aria-label="Paciente seleccionado">
          <span className="oc-avatar" aria-hidden="true">{patient.firstName.charAt(0)}{patient.lastName.charAt(0)}</span>
          <div>
            <b>{patient.firstName} {patient.lastName}</b>
            <small>{patient.patientCode ?? 'Sin clave'} · {textoDeSexo(patient.gender)} · Nacimiento {patient.birthDate.slice(0, 10)}</small>
          </div>
        </div>
      )}
      {avisoOrdenAbierta}
      {orderItems.length > 0 && <p className="oc-nota">Si cambias de paciente se quitarán los estudios ya agregados.</p>}
    </>
  );

  const renderMedicoPaso = () => (
    <>
      {encabezadoPaso('Médico solicitante', 'Opcional. Elige al médico que solicita los estudios o deja la orden como particular.')}
      <div className="oc-campos">
        <label className="oc-ancho">Médico solicitante
          <select aria-label="Médico solicitante" value={selectedDoctorId} onChange={(e) => setSelectedDoctorId(e.target.value)}>
            <option value="particular">Particular (sin médico)</option>
            {doctors.map((doc) => (
              <option key={doc.id} value={doc.id}>{doc.name}</option>
            ))}
          </select>
          {doctorsError && <small role="alert" className="oc-texto-error">{doctorsError}</small>}
        </label>
      </div>
      {!showDoctorForm && (
        <button type="button" className="oc-boton" onClick={() => { setShowDoctorForm(true); setDoctorFormError(''); }}>
          Registrar médico
        </button>
      )}
      {showDoctorForm && (
        <fieldset className="oc-subformulario">
          <legend>Registrar médico solicitante</legend>
          <div className="oc-campos">
            <label className="oc-ancho">Nombre completo *
              <input type="text" value={newDoctorName} onChange={(e) => setNewDoctorName(e.target.value)} placeholder="Ej. Dr. Roberto Salas" />
            </label>
            <label>Cédula profesional
              <input type="text" value={newDoctorCedula} onChange={(e) => setNewDoctorCedula(e.target.value)} placeholder="Ej. 12345678" />
            </label>
            <label>Especialidad
              <input type="text" value={newDoctorSpecialty} onChange={(e) => setNewDoctorSpecialty(e.target.value)} placeholder="Ej. Medicina General" />
            </label>
          </div>
          {doctorFormError && <p role="alert" className="oc-texto-error">{doctorFormError}</p>}
          <div className="oc-fila-botones">
            <button type="button" className="oc-boton oc-primario" onClick={handleCreateDoctor}>Guardar médico</button>
            <button type="button" className="oc-boton" onClick={() => { setShowDoctorForm(false); setDoctorFormError(''); }}>Cancelar</button>
          </div>
        </fieldset>
      )}
    </>
  );

  const renderEstudiosPaso = () => (
    <>
      {encabezadoPaso('Estudios', 'Elige estudios o perfiles del listado; el buscador lo filtra por clave o nombre. Puedes mezclar estudios y perfiles.')}
      <div className="oc-buscador">
        <label>Agregar estudio o perfil
          <input
            ref={searchInputRef}
            type="text"
            value={query}
            onChange={(e) => cambiarBusqueda(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={!patient}
            placeholder="Busca por clave o nombre"
            role="combobox"
            aria-expanded={visibles.length > 0}
            aria-controls="oc-sugerencias"
            aria-autocomplete="list"
            aria-activedescendant={visibles.length > 0 ? `oc-concepto-${indiceActivo}` : undefined}
          />
        </label>
        <small>Haz clic en un estudio o perfil para agregarlo. ↑ ↓ para elegir, Enter para agregar.</small>
        {catalogoError ? (
          <p role="alert" className="oc-texto-error">
            {catalogoError}{' '}
            <button type="button" className="oc-boton" onClick={() => { setCatalogoError(''); setIntentoCatalogo((n) => n + 1); }}>Reintentar</button>
          </p>
        ) : catalogo === null ? (
          <p className="oc-nota" role="status">Cargando estudios y perfiles…</p>
        ) : (
          <>
            <p className="oc-conteo-catalogo" role="status">
              {query.trim() === ''
                ? `${catalogo.length} ${catalogo.length === 1 ? 'concepto disponible' : 'conceptos disponibles'}`
                : `${visibles.length} de ${catalogo.length} coinciden con «${query.trim()}»`}
            </p>
            {visibles.length === 0 ? (
              <p className="oc-sin-coincidencias">
                {catalogo.length === 0 ? 'El laboratorio aún no tiene estudios ni perfiles en el catálogo.' : 'Ningún estudio o perfil coincide con la búsqueda.'}
              </p>
            ) : (
              <ul id="oc-sugerencias" className="oc-listado-conceptos" role="listbox" aria-label="Estudios y perfiles">
                {visibles.map((item, idx) => {
                  const agregado = orderItems.some((i) => i.id === item.id && i.type === item.type);
                  const clases = [idx === indiceActivo ? 'oc-sugerencia-activa' : '', agregado ? 'oc-concepto-agregado' : ''].filter(Boolean).join(' ');
                  return (
                    <li
                      key={`${item.type}-${item.id}`}
                      id={`oc-concepto-${idx}`}
                      role="option"
                      aria-selected={idx === indiceActivo}
                      className={clases || undefined}
                      onClick={() => addConcept(item)}
                      onMouseMove={() => { if (idx !== indiceActivo) setSelectedIndex(idx); }}
                    >
                      <span className="oc-concepto-clave">[{item.code}]</span>
                      <span className="oc-concepto-nombre">{item.name}</span>
                      <span className={`oc-concepto-tipo${item.type === 'PROFILE' ? ' oc-tipo-perfil' : ''}`}>{item.type === 'PROFILE' ? 'Perfil' : 'Estudio'}</span>
                      <span className="oc-concepto-precio">{moneda(item.price)}</span>
                      <span className="oc-concepto-accion">{agregado ? '✓ Agregado' : '+ Agregar'}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        )}
      </div>

      {warnings.length > 0 && (
        <div className="oc-alerta" role="status">
          {warnings.map((w, i) => <div key={i}>⚠️ {w}</div>)}
        </div>
      )}

      {orderItems.length === 0 ? (
        <div className="oc-vacio">
          <h3>Aún no hay estudios en esta orden</h3>
          <p>Haz clic en un estudio o perfil del listado de arriba para agregarlo.</p>
        </div>
      ) : (
        <div className="oc-tabla">
          <table>
            <thead>
              <tr>
                <th>Clave</th>
                <th>Estudio / Perfil</th>
                <th>Tipo</th>
                <th className="oc-derecha">Precio</th>
                <th className="oc-centro">Acción</th>
              </tr>
            </thead>
            <tbody>
              {orderItems.map((item, idx) => (
                <tr key={`${item.type}-${item.id}`}>
                  <td><strong>{item.code}</strong></td>
                  <td>{item.name}</td>
                  <td>{item.type === 'PROFILE' ? 'Perfil' : 'Estudio'}</td>
                  <td className="oc-derecha">{moneda(item.price)}</td>
                  <td className="oc-centro">
                    <button type="button" className="oc-eliminar" onClick={() => removeConcept(idx)}>Eliminar</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="oc-total">
            <span>{orderItems.length} {orderItems.length === 1 ? 'concepto' : 'conceptos'}</span>
            <span>Total: <b>{moneda(totalAmount)}</b></span>
          </div>
        </div>
      )}
      {orderItems.length > 0 && !preview && !previewError && <p className="oc-nota" role="status">Calculando indicaciones de la orden…</p>}
    </>
  );

  const renderIndicacionesPaso = () => (
    <>
      {encabezadoPaso('Indicaciones', 'Revisa con el paciente las indicaciones de preparación y la toma de muestra.')}
      {preview && (
        <section className="instructions oc-indicaciones" aria-label="Indicaciones preanalíticas">
          <h2>Indicaciones de preparación</h2>
          {sinIndicaciones(preview) && <p>Los estudios de esta orden no requieren preparación especial.</p>}
          {preview.indications.muestras.map((sample, index) => <p key={`sample-${index}`}><strong>Muestra:</strong> {sample.tipo}{sample.contenedor ? ` · ${sample.contenedor}` : ''}{sample.volumenes.length ? ` · ${sample.volumenes.join(', ')}` : ''} <small>({sample.estudios.join(', ')})</small></p>)}
          {preview.indications.ayunos.map((fast, index) => <p key={`fast-${index}`}><strong>Ayuno:</strong> {fast.horas == null ? fast.texto : fast.horas === 0 ? 'No se requiere ayuno' : `${fast.horas} horas`} <small>({fast.estudios.join(', ')})</small></p>)}
          {[...preview.indications.preparacion, ...preview.indications.medicamentos, ...preview.indications.adicionales].map((instruction, index) => <p key={`text-${index}`}>{instruction.texto} <small>({instruction.estudios.join(', ')})</small></p>)}
          {(preview.indications.externos ?? []).map((externo) => <p role="note" key={`ext-${externo.code}`}><strong>Laboratorio externo:</strong> {avisoDeExterno(externo)}</p>)}
          {preview.indications.conflictos.map((conflict) => <p role="alert" key={conflict}>Revisión requerida: {conflict}</p>)}
          {preview.indications.conflictos.length > 0 && <label className="oc-casilla"><input type="checkbox" checked={instructionReviewConfirmed} onChange={(e) => setInstructionReviewConfirmed(e.target.checked)} /> Confirmo que revisé los requisitos configurados con conflicto. <kbd>F2</kbd></label>}
          {preview.incompatibleStudies.map((study) => <div role="alert" key={study.testId} className="oc-error">
            <strong>{study.code} · {study.name}:</strong> {study.reason}. La orden requiere excepción administrativa.
            {puedeAutorizarExcepcion && <label>Motivo de excepción * <textarea required maxLength={500} value={exceptionReasons[study.testId] ?? ''} onChange={(e) => setExceptionReasons({ ...exceptionReasons, [study.testId]: e.target.value })} /></label>}
          </div>)}
          <button type="button" className="oc-boton no-print" onClick={() => window.print()}>Imprimir indicaciones</button>
        </section>
      )}
    </>
  );

  const renderConfirmacionPaso = () => (
    <>
      {encabezadoPaso('Confirmación', 'Revisa el resumen de la orden antes de registrarla y pasar al cobro.')}
      {avisoOrdenAbierta}
      <dl className="oc-resumen">
        <div><dt>Sucursal</dt><dd>{selectedBranch?.name ?? '—'} <button type="button" className="oc-editar" onClick={() => irAPaso(PASO_PACIENTE)}>Cambiar</button></dd></div>
        <div><dt>Paciente</dt><dd>{patient ? `${patient.firstName} ${patient.lastName} · ${patient.patientCode ?? 'Sin clave'} · ${textoDeSexo(patient.gender)}` : '—'} <button type="button" className="oc-editar" onClick={() => irAPaso(PASO_PACIENTE)}>Cambiar</button></dd></div>
        <div><dt>Médico solicitante</dt><dd>{selectedDoctor?.name ?? 'Particular (sin médico)'} <button type="button" className="oc-editar" onClick={() => irAPaso(PASO_MEDICO)}>Cambiar</button></dd></div>
        <div><dt>Indicaciones</dt><dd>{conflictos.length > 0 ? 'Conflictos revisados con el paciente' : 'Revisadas'}{(preview?.incompatibleStudies.length ?? 0) > 0 ? ' · con excepción administrativa' : ''} <button type="button" className="oc-editar" onClick={() => irAPaso(PASO_INDICACIONES)}>Ver</button></dd></div>
      </dl>
      <div className="oc-tabla">
        <table aria-label="Conceptos de la orden">
          <thead><tr><th>Clave</th><th>Estudio / Perfil</th><th className="oc-derecha">Precio</th></tr></thead>
          <tbody>
            {orderItems.map((item) => (
              <tr key={`${item.type}-${item.id}`}><td><strong>{item.code}</strong></td><td>{item.name}</td><td className="oc-derecha">{moneda(item.price)}</td></tr>
            ))}
          </tbody>
        </table>
        <div className="oc-total">
          <button type="button" className="oc-editar" onClick={() => irAPaso(PASO_ESTUDIOS)}>Editar estudios</button>
          <span>Total: <b>{moneda(totalAmount)}</b></span>
        </div>
      </div>
      {errorEnvio && <div className="oc-error" role="alert">{errorEnvio}</div>}
    </>
  );

  const renderOrdenCreada = (orden: OrdenCreada) => (
    <div className="oc-exito" role="status">
      <span className="oc-exito-icono" aria-hidden="true">✓</span>
      <h2>Orden capturada exitosamente</h2>
      <p>Folio <b>{orden.folio}</b></p>
      {orden.shipmentFolios && orden.shipmentFolios.length > 0 && <p>Órdenes de envío a laboratorio externo: {orden.shipmentFolios.join(', ')}</p>}
      <div className="oc-fila-botones">
        {orden.orderId !== undefined && <Link className="oc-boton oc-primario" to={`/ordenes/cobro?orden=${orden.orderId}`}>Ir al cobro de la orden</Link>}
        <button type="button" className="oc-boton" onClick={reiniciar}>Capturar otra orden</button>
      </div>
    </div>
  );

  let contenidoPaso: React.ReactNode = null;
  if (paso === PASO_PACIENTE) contenidoPaso = renderPacientePaso();
  if (paso === PASO_MEDICO) contenidoPaso = renderMedicoPaso();
  if (paso === PASO_ESTUDIOS) contenidoPaso = renderEstudiosPaso();
  if (paso === PASO_INDICACIONES) contenidoPaso = renderIndicacionesPaso();
  if (paso === PASO_CONFIRMACION) contenidoPaso = renderConfirmacionPaso();

  let resumenPaciente = 'Selecciona un paciente para iniciar la orden.';
  if (patient) resumenPaciente = `${patient.firstName} ${patient.lastName} · ${patient.patientCode ?? 'Sin clave'} · ${textoDeSexo(patient.gender)}`;

  return (
    <main className="sl-pagina oc-pagina" onKeyDown={handleWizardKeyDown}>
      <div className="sl-migas">Recepción / Nueva orden</div>
      <h1>Nueva orden</h1>
      <p className="sl-subtitulo">{resumenPaciente}</p>

      <IndicadorDePasos
        etiqueta="Pasos de la nueva orden"
        pasos={PASOS}
        actual={paso}
        terminado={ordenCreada !== null}
        alcanzable={pasoAlcanzable}
        onIr={irAPaso}
      />

      {ordenCreada ? (
        <section className="oc-tarjeta">{renderOrdenCreada(ordenCreada)}</section>
      ) : (
        <section className="oc-tarjeta" key={paso} aria-labelledby="oc-titulo-paso">
          {contenidoPaso}

          {previewError && mensajePaso !== previewError &&<div role="alert" className="oc-error">{previewError}</div>}
          {mensajePaso && <div role="alert" className="oc-error">{mensajePaso}</div>}

          <footer className="oc-pie no-print">
            <div className="oc-fila-botones">
              {paso > PASO_PACIENTE && <button type="button" className="oc-boton" onClick={retroceder}>Anterior</button>}
              <button type="button" className="oc-boton oc-texto" onClick={cancelar}>Cancelar</button>
            </div>
            <div className="oc-fila-botones">
              <span className="oc-atajo"><kbd>Ctrl</kbd> + <kbd>Enter</kbd></span>
              {paso < PASO_CONFIRMACION ? (
                <button type="button" className="oc-boton oc-primario" onClick={avanzar}>Siguiente</button>
              ) : (
                <button type="button" className="oc-boton oc-primario" onClick={handleConfirmOrder} disabled={enviando}>
                  {enviando ? 'Registrando orden…' : 'Confirmar y continuar al cobro'}
                </button>
              )}
            </div>
          </footer>
        </section>
      )}
    </main>
  );
};
