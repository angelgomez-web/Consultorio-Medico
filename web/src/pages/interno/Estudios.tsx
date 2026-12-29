import { avisar } from '../../lib/dialogos';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { avanzarEstudio, estudiosPendientes, estudiosRecientes, puedeAnularEstudio } from '../../api/datos';
import { pedirAnulacion } from '../../lib/anular';
import { claves } from '../../api/hooks';
import { useUsuario } from '../../auth/AuthContext';
import { AccionesEstudio } from '../../components/AccionesEstudio';
import { SelectorPaciente } from '../../components/SelectorPaciente';
import { Aviso, Cargando, Campo, EstadoEstudioBadge, Paginacion, Vacio } from '../../components/ui';
import { ESTADOS_ESTUDIO, ESTADO_ESTUDIO_ESTILO, TIPOS_ESTUDIO, type EstadoEstudio } from '../../config/constants';
import { mensajeError } from '../../lib/errores';
import { fechaConDia } from '../../lib/fechas';
import { normalizar } from '../../lib/texto';
import { Sonidos } from '../../lib/sonidos';
import type { Estudio, Paciente } from '../../types';
import { CargarInforme, NuevoEstudio } from './SeguimientoEstudios';
import { EntregaEstudio } from '../../components/Entrega';
import { BotonesEstudio } from '../../components/VerEstudio';

export function Estudios() {
  const { usuario, rol } = useUsuario();
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();
  const estado = (ESTADOS_ESTUDIO as readonly string[]).includes(params.get('estado') ?? '') ? (params.get('estado') as EstadoEstudio) : '';
  const [busqueda, setBusqueda] = useState('');
  const [tipo, setTipo] = useState('');
  const [pagina, setPagina] = useState(1);
  const [pacienteNuevo, setPacienteNuevo] = useState<Paciente | null>(null);
  const [nuevoAbierto, setNuevoAbierto] = useState(false);
  const [informando, setInformando] = useState<Estudio | null>(null);
  const [error, setError] = useState('');

  // Pendientes: todos. Informados: los 200 más recientes.
  const { data: estudios, isLoading } = useQuery({
    queryKey: ['estudios', 'lista', estado],
    queryFn: () => (estado && estado !== 'INFORMADO' ? estudiosPendientes() : estudiosRecientes(200)),
  });

  const filtrados = useMemo(() => {
    const q = normalizar(busqueda);
    return (estudios ?? []).filter((e) =>
      !e.borrado &&
      (!estado || e.estado === estado) &&
      (!tipo || e.tipo === tipo) &&
      (!q || normalizar(`${e.pacienteNombre} ${e.pacienteId} ${e.tipo} ${e.motivo ?? ''}`).includes(q)),
    );
  }, [estudios, estado, tipo, busqueda]);
  const POR_PAGINA = 20;
  const totalPaginas = Math.max(1, Math.ceil(filtrados.length / POR_PAGINA));
  const pag = Math.min(pagina, totalPaginas);

  async function refrescar() {
    await qc.invalidateQueries({ queryKey: ['estudios'] });
    await qc.invalidateQueries({ queryKey: claves.estudiosPendientes });
    void qc.invalidateQueries({ queryKey: ['estudios-para-turno'] });
  }

  async function anular(e: Estudio) {
    try {
      if (!await pedirAnulacion(e, usuario)) return;
      await refrescar();
    } catch (err) {
      setError(mensajeError(err));
    }
  }

  return (
    <div className="pagina">
      <div className="pagina__cabecera">
        <div>
          <h2>🔬 Estudios</h2>
          <p className="texto-suave">Cargá estudios y escribí los informes. El paciente los ve en su portal cuando están informados.</p>
        </div>
      </div>

      <div className="card">
        <h3>Nuevo estudio</h3>
        <div className="grilla-2">
          <Campo etiqueta="Paciente" obligatorio><SelectorPaciente valor={pacienteNuevo} alElegir={setPacienteNuevo} /></Campo>
          <div className="alinear-abajo">
            <button type="button" className="btn-nav-pill btn-nav-solid" onClick={() => (pacienteNuevo ? setNuevoAbierto(true) : void avisar('Primero buscá y elegí al paciente en el campo "Paciente".'))}>+ Cargar estudio</button>
          </div>
        </div>
      </div>

      <section className="card filtros">
        <div className="filtros__fila">
          <input type="search" className="filtros__busqueda" value={busqueda} onChange={(e) => { setBusqueda(e.target.value); setPagina(1); }} placeholder="🔎 Paciente, DNI o título..." aria-label="Buscar estudio" />
          <select value={tipo} onChange={(e) => { setTipo(e.target.value); setPagina(1); }} aria-label="Tipo">
            <option value="">Todos los tipos</option>
            {TIPOS_ESTUDIO.map((t) => <option key={t.nombre} value={t.nombre}>{t.nombre}</option>)}
          </select>
          <div className="chips" role="group" aria-label="Estado">
            <button type="button" className={`chip${!estado ? ' chip--activo' : ''}`} onClick={() => { setParams({}); setPagina(1); }}>Todos</button>
            {ESTADOS_ESTUDIO.map((e) => (
              <button key={e} type="button" className={`chip${estado === e ? ' chip--activo' : ''}`} onClick={() => { setParams({ estado: e }); setPagina(1); }}>
                {ESTADO_ESTUDIO_ESTILO[e].label}
              </button>
            ))}
          </div>
        </div>
      </section>

      <Aviso tipo="error">{error}</Aviso>
      <div className="card">
        {isLoading ? <Cargando /> : filtrados.length === 0 ? <Vacio>No hay estudios con estos filtros.</Vacio> : (
          <ul className="lista-estudios">
            {filtrados.slice((pag - 1) * POR_PAGINA, pag * POR_PAGINA).map((e) => {
              return (
                <li key={e.id} className="tarjeta-item" style={{ borderLeftColor: ESTADO_ESTUDIO_ESTILO[e.estado].color }}>
                  <div>
                    <strong>{e.tipo}</strong>{e.archivoNombre ? ' 📎' : ''} <EstadoEstudioBadge estado={e.estado} />
                    {e.motivo && <div className="texto-suave">Motivo: {e.motivo}</div>}
                    <div className="texto-suave">
                      <Link to={`/intranet/pacientes/${e.pacienteId}`}>{e.pacienteNombre}</Link> · {fechaConDia(e.fecha)} · {e.profesional}{e.solicitante ? ` · Solicitó: ${e.solicitante}` : ''}
                    </div>
                  </div>
                  <div className="fila-botones">
                    {e.estado === 'INDICADO' && (
                      <button type="button" className="btn btn-outline" onClick={async () => {
                        try { await avanzarEstudio(e.id, 'REALIZADO'); await refrescar(); } catch (err) { setError(mensajeError(err)); }
                      }}>Marcar realizado</button>
                    )}
                    {e.estado === 'REALIZADO' && <button type="button" className="btn btn-outline" data-sonido onClick={() => { Sonidos.abrirInforme(); setInformando(e); }}>Cargar informe</button>}
                    {e.estado === 'INFORMADO' && <AccionesEstudio estudio={e} conAviso />}
                    <EntregaEstudio estudio={e} />
                    {puedeAnularEstudio(rol, e) && <button type="button" className="btn btn-outline btn-chico" data-sonido onClick={() => void anular(e)} title="Anular (no se borra)" aria-label={`Anular el estudio ${e.tipo}`}>Anular</button>}
                    <BotonesEstudio estudio={e} alCambiar={refrescar} />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        <Paginacion pagina={pag} totalPaginas={totalPaginas} totalItems={filtrados.length} porPagina={POR_PAGINA} alCambiar={setPagina} />
      </div>

      <NuevoEstudio
        abierto={nuevoAbierto}
        paciente={pacienteNuevo}
        alCerrar={() => setNuevoAbierto(false)}
        alGuardar={async () => { setNuevoAbierto(false); setPacienteNuevo(null); await refrescar(); }}
        profesional={usuario.nombre}
        uid={usuario.uid}
      />
      <CargarInforme estudio={informando} alCerrar={() => setInformando(null)} alGuardar={async () => { setInformando(null); await refrescar(); }} />
    </div>
  );
}
