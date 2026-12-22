import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { DocumentData, QueryDocumentSnapshot } from 'firebase/firestore';
import { borrarPaciente, buscarPacientes, crearPaciente, listarPacientesPagina } from '../../api/datos';
import { useUsuario } from '../../auth/AuthContext';
import { Sonidos } from '../../lib/sonidos';
import { useMedicos } from '../../api/hooks';
import { Aviso, Cargando, Campo, Modal, OpcionesObraSocial, Vacio } from '../../components/ui';
import { CamposUbicacion } from '../../components/CamposUbicacion';
import { CampoMedicoCabecera, idMedicoPorNombre } from '../../components/CampoMedicoCabecera';
import { UBICACION_INICIAL } from '../../config/ubicacion';
import { mensajeError } from '../../lib/errores';
import { calcularEdad } from '../../lib/fechas';
import { soloDigitos } from '../../lib/texto';
import type { Paciente } from '../../types';
import { confirmar } from '../../lib/dialogos';

/** Buscador + listado paginado de pacientes. `destino` arma el enlace de cada paciente. */
export function BuscadorPacientes({ destino, titulo, permitirAlta = true }: {
  destino: (dni: string) => string;
  titulo: string;
  permitirAlta?: boolean;
}) {
  const [texto, setTexto] = useState('');
  const [consulta, setConsulta] = useState('');
  const [cursores, setCursores] = useState<(QueryDocumentSnapshot<DocumentData> | null)[]>([null]);
  const [pagina, setPagina] = useState(0);
  const [altaAbierta, setAltaAbierta] = useState(false);
  const navigate = useNavigate();
  const { rol } = useUsuario();
  const qc = useQueryClient();
  const [borrando, setBorrando] = useState('');
  const [errorBorrar, setErrorBorrar] = useState('');

  async function borrar(p: Paciente) {
    const seguro = await confirmar(
      `Vas a borrar a ${p.nombre} (DNI ${p.dni}).

Se borran también todos sus turnos, sus estudios y su cuenta del portal. No se puede deshacer.

Si tiene evoluciones o documentos en la historia clínica, el sistema no lo deja borrar.`,
      { titulo: "⚠️ Borrar paciente", aceptar: "Sí, borrar paciente", cancelar: "No, volver", peligro: true },
    );
    if (!seguro) return;
    setBorrando(p.dni);
    setErrorBorrar('');
    try {
      await borrarPaciente(p.dni);
      Sonidos.borrado();
      await qc.invalidateQueries();
    } catch (e) {
      setErrorBorrar(`${p.nombre}: ${mensajeError(e)}`);
    } finally {
      setBorrando('');
    }
  }

  useEffect(() => {
    const id = setTimeout(() => setConsulta(texto.trim()), 300);
    return () => clearTimeout(id);
  }, [texto]);

  const busqueda = useQuery({
    queryKey: ['pacientes', 'buscar', consulta],
    queryFn: () => buscarPacientes(consulta),
    enabled: consulta.length >= 2,
  });
  const listado = useQuery({
    queryKey: ['pacientes', 'pagina', pagina],
    queryFn: () => listarPacientesPagina(cursores[pagina]),
    enabled: consulta.length < 2,
  });

  const buscando = consulta.length >= 2;
  const resultados: Paciente[] = buscando ? busqueda.data ?? [] : listado.data?.pacientes ?? [];
  const cargando = buscando ? busqueda.isLoading : listado.isLoading;
  const error = busqueda.error ?? listado.error;

  function siguiente() {
    if (!listado.data?.ultimo) return;
    setCursores((c) => [...c.slice(0, pagina + 1), listado.data!.ultimo]);
    setPagina(pagina + 1);
  }

  return (
    <div className="pagina">
      <div className="pagina__cabecera">
        <h2>{titulo}</h2>
        {permitirAlta && <button type="button" className="btn-nav-pill btn-nav-solid" onClick={() => setAltaAbierta(true)}>+ Nuevo paciente</button>}
      </div>
      <div className="card">
        <input
          type="search"
          className="input-busqueda"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder="🔎 Buscar por nombre, apellido o DNI..."
          aria-label="Buscar paciente"
        />
        <p className="texto-suave">{buscando ? `Resultados para “${consulta}”` : 'Todos los pacientes, en orden alfabético.'}</p>
        {error && <Aviso tipo="error">{mensajeError(error)}</Aviso>}
        {errorBorrar && <Aviso tipo="error">{errorBorrar}</Aviso>}
        {cargando ? <Cargando /> : resultados.length === 0 ? (
          <div className="fila-botones fila-botones--entre">
            <Vacio>{buscando ? 'No se encontraron pacientes.' : 'Todavía no hay pacientes cargados.'}</Vacio>
            {permitirAlta && <button type="button" className="btn btn-outline" onClick={() => setAltaAbierta(true)}>+ Dar de alta</button>}
          </div>
        ) : (
          <ul className="lista-pacientes">
            {resultados.map((p) => (
              <li key={p.id} className="lista-pacientes__fila">
                <Link to={destino(p.dni)} className="lista-pacientes__item">
                  <span className="avatar avatar--inicial" aria-hidden="true">{p.nombre.charAt(0)}</span>
                  <span>
                    <strong>{p.nombre}</strong>
                    <span className="texto-suave"> · DNI {p.dni} · {p.obraSocial || 'Particular'}{p.fechaNacimiento ? ` · ${calcularEdad(p.fechaNacimiento)}` : ''}</span>
                  </span>
                  {p.uid && <span className="insignia insignia--suave" title="Tiene cuenta en el portal">Portal</span>}
                  <span aria-hidden="true">›</span>
                </Link>
                {rol === 'ADMIN' && (
                  <button type="button" className="btn-icono-borrar" data-sonido disabled={borrando === p.dni}
                    onClick={() => void borrar(p)} title="Borrar paciente" aria-label={`Borrar a ${p.nombre}`}>
                    {borrando === p.dni ? '…' : '🗑️'}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
        {!buscando && (
          <div className="paginacion">
            <span>Página {pagina + 1}</span>
            <div className="paginacion__botones">
              <button type="button" className="btn btn-outline" disabled={pagina === 0} onClick={() => setPagina(pagina - 1)}>‹ Anterior</button>
              <button type="button" className="btn btn-outline" disabled={!listado.data?.hayMas} onClick={siguiente}>Siguiente ›</button>
            </div>
          </div>
        )}
      </div>
      <AltaPaciente
        abierto={altaAbierta}
        dniInicial={/^\d+$/.test(consulta) ? consulta : ''}
        nombreInicial={/^\d+$/.test(consulta) ? '' : consulta}
        alCerrar={() => setAltaAbierta(false)}
        alGuardar={(p) => navigate(destino(p.dni))}
      />
    </div>
  );
}

export function Pacientes() {
  return <BuscadorPacientes titulo="👥 Pacientes" destino={(dni) => `/intranet/pacientes/${dni}`} />;
}

export function AltaPaciente({ abierto, alCerrar, alGuardar, dniInicial = '', nombreInicial = '' }: {
  abierto: boolean;
  alCerrar: () => void;
  alGuardar: (p: Paciente) => void;
  dniInicial?: string;
  nombreInicial?: string;
}) {
  const { data: medicos = [] } = useMedicos();
  const vacio = { nombre: '', dni: '', telefono: '', email: '', fechaNacimiento: '', obraSocial: 'Particular', nroAfiliado: '', peso: '', altura: '', medicoCabecera: '', ...UBICACION_INICIAL };
  const [f, setF] = useState(vacio);
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  useEffect(() => { if (abierto) { setF({ ...vacio, dni: dniInicial, nombre: nombreInicial }); setError(''); } },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [abierto]);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  async function guardar(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (f.nombre.trim().length < 3) return setError('Ingresá el nombre y apellido.');
    if (soloDigitos(f.telefono).length < 8) return setError('Ingresá un teléfono válido.');
    if (f.ciudad.trim().length < 2) return setError('Ingresá la localidad del paciente.');
    setGuardando(true);
    try {
      const p = await crearPaciente({
        ...f, nombre: f.nombre.trim(), direccion: (f.direccion ?? '').trim(),
        medicoCabecera: f.medicoCabecera.trim(), medicoCabeceraId: idMedicoPorNombre(f.medicoCabecera, medicos),
      });
      alCerrar();
      alGuardar(p);
    } catch (err) {
      setError(mensajeError(err));
    } finally {
      setGuardando(false);
    }
  }

  return (
    <Modal titulo="Alta de paciente" abierto={abierto} alCerrar={alCerrar} ancho={620}>
      <form onSubmit={guardar}>
        <Campo etiqueta="Nombre y apellido" obligatorio><input value={f.nombre} onChange={set('nombre')} required /></Campo>
        <div className="grilla-2">
          <Campo etiqueta="DNI" obligatorio><input value={f.dni} onChange={set('dni')} inputMode="numeric" required /></Campo>
          <Campo etiqueta="WhatsApp" obligatorio><input type="tel" value={f.telefono} onChange={set('telefono')} placeholder="3704556677" required /></Campo>
        </div>
        <div className="grilla-2">
          <Campo etiqueta="Correo" ayuda="Si el paciente después crea su cuenta con este correo, se vincula automáticamente."><input type="email" value={f.email} onChange={set('email')} /></Campo>
          <Campo etiqueta="Fecha de nacimiento" ayuda={f.fechaNacimiento ? `Edad: ${calcularEdad(f.fechaNacimiento)}` : undefined}>
            <input type="date" value={f.fechaNacimiento} onChange={set('fechaNacimiento')} />
          </Campo>
        </div>
        <div className="grilla-2">
          <Campo etiqueta="Obra social"><select value={f.obraSocial} onChange={set('obraSocial')}><OpcionesObraSocial /></select></Campo>
          <Campo etiqueta="N° de afiliado"><input value={f.nroAfiliado} onChange={set('nroAfiliado')} /></Campo>
        </div>
        <CamposUbicacion valor={f} alCambiar={(u) => setF({ ...f, ...u })} />
        <div className="grilla-3">
          <Campo etiqueta="Peso (kg)"><input type="number" step="0.1" value={f.peso} onChange={set('peso')} /></Campo>
          <Campo etiqueta="Altura (cm)"><input type="number" value={f.altura} onChange={set('altura')} /></Campo>
          <CampoMedicoCabecera valor={f.medicoCabecera} alCambiar={(t) => setF({ ...f, medicoCabecera: t })} medicos={medicos} />
        </div>
        <Aviso tipo="error">{error}</Aviso>
        <div className="fila-botones fila-botones--fin">
          <button type="button" className="btn btn-outline" onClick={alCerrar}>Cancelar</button>
          <button type="submit" className="btn btn-primary" disabled={guardando}>{guardando ? 'Guardando...' : 'Guardar paciente'}</button>
        </div>
      </form>
    </Modal>
  );
}
