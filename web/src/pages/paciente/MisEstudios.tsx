import { useQuery } from '@tanstack/react-query';
import { documentosDelPacienteLogueado, estudiosDelPacienteLogueado } from '../../api/datos';
import { useUsuario } from '../../auth/AuthContext';
import { AccionesEstudio } from '../../components/AccionesEstudio';
import { Cargando, EstadoEstudioBadge, Insignia, Vacio } from '../../components/ui';
import { TIPOS_DOCUMENTO } from '../../config/constants';
import { fechaConDia } from '../../lib/fechas';
import { imprimirDocumento } from '../../lib/imprimir';

export function MisEstudios() {
  const { usuario } = useUsuario();
  const { data: estudios, isLoading } = useQuery({
    queryKey: ['mis-estudios', usuario.uid],
    queryFn: () => estudiosDelPacienteLogueado(usuario.uid),
  });
  if (isLoading) return <Cargando />;
  return (
    <div className="card">
      <h3>Mis estudios y resultados</h3>
      {!estudios?.length ? <Vacio>Todavía no hay estudios cargados.</Vacio> : estudios.map((e) => (
        <div key={e.id} className="tarjeta-item" style={{ borderLeftColor: '#0284c7' }}>
          <div>
            <strong>{e.titulo}</strong> <Insignia color="#0369a1" bg="#e0f2fe">{e.tipo}</Insignia> <EstadoEstudioBadge estado={e.estado} />
            <div className="texto-suave">📅 {fechaConDia(e.fecha)} · 👨‍⚕️ {e.profesional}</div>
          </div>
          {e.estado === 'INFORMADO' ? <AccionesEstudio estudio={e} /> : <span className="texto-suave">El informe todavía no está listo.</span>}
        </div>
      ))}
    </div>
  );
}

export function MisDocumentos() {
  const { usuario } = useUsuario();
  const { data: documentos, isLoading } = useQuery({
    queryKey: ['mis-documentos', usuario.uid],
    queryFn: () => documentosDelPacienteLogueado(usuario.uid),
  });
  if (isLoading) return <Cargando />;
  return (
    <div className="card">
      <h3>Mis recetas y documentos</h3>
      {!documentos?.length ? <Vacio>Todavía no tenés recetas ni documentos emitidos.</Vacio> : documentos.map((d) => (
        <div key={d.id} className="tarjeta-item" style={{ borderLeftColor: '#16a34a' }}>
          <div>
            <strong>{TIPOS_DOCUMENTO[d.tipo]}</strong> · {fechaConDia(d.fecha)} · {d.medicoNombre}
            <div className="texto-pre texto-suave">{d.texto.length > 220 ? d.texto.slice(0, 220) + '…' : d.texto}</div>
          </div>
          <button type="button" className="btn-nav-pill btn-nav-solid" onClick={() => imprimirDocumento(d)}>🖨️ Imprimir</button>
        </div>
      ))}
    </div>
  );
}
