import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ReportViewerModal } from "../../components/ReportViewerModal";
import { Cargando } from "../../compartido/Cargando";
import { MensajeError } from "../../compartido/MensajeError";
import { mensajeDeError } from "../../compartido/api";
import { useSesionActiva } from "../../compartido/sesionContext";
import {
  formatoPesos,
  listarOrdenesPorEntregar,
  type FiltroEntrega,
  type OrdenPorEntregar,
} from "./entregaApi";
import "./entrega.css";

const FILTROS: { valor: FiltroEntrega; etiqueta: string }[] = [
  { valor: "pendientes", etiqueta: "Por entregar" },
  { valor: "entregadas", etiqueta: "Entregadas" },
  { valor: "todas", etiqueta: "Todas" },
];

const SIN_RESULTADOS: Record<FiltroEntrega, string> = {
  pendientes: "No hay órdenes pendientes de entregar en esta sucursal.",
  entregadas: "Aún no se han entregado resultados en esta sucursal.",
  todas: "Aún no hay órdenes en esta sucursal.",
};

interface OrdenAbierta {
  id: number;
  titulo: string;
}

function Resultados({ orden }: { orden: OrdenPorEntregar }) {
  if (orden.estudios === 0)
    return <span className="en-secundario">Sin estudios</span>;
  if (orden.validados === orden.estudios) {
    return (
      <span className="en-etiqueta en-lista">
        Listos ({orden.validados}/{orden.estudios})
      </span>
    );
  }
  return (
    <span className="en-etiqueta en-proceso">
       {orden.validados} de {orden.estudios} completos
    </span>
  );
}

function Saldo({ saldo }: { saldo: number }) {
  if (saldo <= 0) return <span className="en-etiqueta en-pagada">Pagada</span>;
  return (
    <span className="en-etiqueta en-saldo">Saldo {formatoPesos(saldo)}</span>
  );
}

function Entrega({ orden }: { orden: OrdenPorEntregar }) {
  if (orden.entregada !== null)
    return <span>Entregada · {orden.entregada}</span>;
  return <span className="en-secundario">Pendiente</span>;
}

// Entrega de resultados: lista de las órdenes de la sucursal activa (sin tener que saber el número de orden).
// Con ?orden= en la URL (por ejemplo, al volver del cobro) se abre directo la entrega de esa orden.
export default function PaginaEntrega() {
  const sesion = useSesionActiva();
  const [params] = useSearchParams();
  const [filtro, setFiltro] = useState<FiltroEntrega>("pendientes");
  const [busqueda, setBusqueda] = useState("");
  const [ordenes, setOrdenes] = useState<OrdenPorEntregar[] | null>(null);
  const [error, setError] = useState("");
  const [recarga, setRecarga] = useState(0);
  const [abierta, setAbierta] = useState<OrdenAbierta | null>(() => {
    const id = Number(params.get("orden"));
    if (Number.isSafeInteger(id) && id > 0)
      return { id, titulo: `Orden ${id}` };
    return null;
  });

  useEffect(() => {
    let vigente = true;
    const espera = setTimeout(() => {
      listarOrdenesPorEntregar(busqueda, filtro)
        .then((lista) => {
          if (!vigente) return;
          setOrdenes(lista);
          setError("");
        })
        .catch((e: unknown) => {
          if (vigente) setError(mensajeDeError(e));
        });
    }, 250);
    return () => {
      vigente = false;
      clearTimeout(espera);
    };
  }, [busqueda, filtro, recarga]);

  function cerrar() {
    setAbierta(null);
    // Al entregar cambia el estado de la orden: se vuelve a pedir la lista.
    setRecarga((n) => n + 1);
  }

  let vacio = SIN_RESULTADOS[filtro];
  if (busqueda.trim() !== "") vacio = "Ninguna orden coincide con la búsqueda.";

  return (
    <main className="sl-pagina en-pagina">
      <div className="sl-migas">Resultados / Entrega de resultados</div>
      <h1>Entrega de resultados</h1>
      <p className="sl-subtitulo">
        Órdenes de {sesion.sucursal}. El saldo se verifica antes de liberar el
        informe en cualquier canal.
      </p>

      <section className="en-tarjeta en-controles">
        <div className="en-filtros" role="group" aria-label="Mostrar órdenes">
          {FILTROS.map((opcion) => (
            <button
              key={opcion.valor}
              type="button"
              className="en-filtro"
              aria-pressed={filtro === opcion.valor}
              onClick={() => setFiltro(opcion.valor)}
            >
              {opcion.etiqueta}
            </button>
          ))}
        </div>
        <input
          className="en-buscar"
          type="search"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          placeholder="Buscar por folio o nombre del paciente"
          aria-label="Buscar orden por folio o paciente"
        />
      </section>

      {error !== "" && <MensajeError mensaje={error} />}
      {ordenes === null && error === "" && (
        <Cargando mensaje="Cargando órdenes…" />
      )}

      {ordenes !== null && (
        <section className="en-tarjeta">
          {ordenes.length === 0 ? (
            <p className="en-vacio">{vacio}</p>
          ) : (
            <div className="en-desplazable">
              <table
                className="en-tabla"
                aria-label="Órdenes para entrega de resultados"
              >
                <thead>
                  <tr>
                    <th>Folio</th>
                    <th>Paciente</th>
                    <th>Fecha</th>
                    <th>Resultados</th>
                    <th>Pago</th>
                    <th>Entrega</th>
                    <th className="en-derecha">Acción</th>
                  </tr>
                </thead>
                <tbody>
                  {ordenes.map((orden) => (
                    <tr key={orden.id}>
                      <td className="en-mono">{orden.folio}</td>
                      <td className="en-paciente">{orden.paciente}</td>
                      <td className="en-fecha">{orden.fecha}</td>
                      <td>
                        <Resultados orden={orden} />
                      </td>
                      <td>
                        <Saldo saldo={orden.saldo} />
                      </td>
                      <td>
                        <Entrega orden={orden} />
                      </td>
                      <td className="en-derecha">
                        <button
                          type="button"
                          className={
                            orden.estado === "lista"
                              ? "en-boton en-primario"
                              : "en-boton"
                          }
                          aria-label={`${orden.entregada === null ? "Entregar" : "Volver a entregar"} ${orden.folio}`}
                          onClick={() =>
                            setAbierta({
                              id: orden.id,
                              titulo: `${orden.folio} · ${orden.paciente}`,
                            })
                          }
                        >
                          {orden.entregada === null
                            ? "Entregar"
                            : "Volver a entregar"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      <ReportViewerModal
        orderId={abierta?.id ?? 0}
        titulo={abierta?.titulo}
        isOpen={abierta !== null}
        onClose={cerrar}
      />
    </main>
  );
}
