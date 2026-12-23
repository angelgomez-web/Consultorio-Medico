import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, type FormEvent } from 'react';
import { useMedicos } from '../api/hooks';
import { useUsuario } from '../auth/AuthContext';
import { mensajeError } from '../lib/errores';
import { guardarTelemedicina, leerTelemedicina, TELEMEDICINA_POR_DEFECTO, type Telemedicina } from '../lib/telemedicina';
import { Aviso, Campo } from './ui';

/** Página de la intranet: Telemedicina (solo administración). */
export function PaginaTelemedicina() {
  return <div className="pagina"><AjustesTelemedicina /></div>;
}

/** Consulta online: precio, link de pago, alias y quién atiende. Solo administración. */
export function AjustesTelemedicina() {
  const { usuario, rol } = useUsuario();
  const { data: medicos = [] } = useMedicos();
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ['telemedicina'], queryFn: leerTelemedicina, enabled: rol === 'ADMIN' });
  const [t, setT] = useState<Telemedicina>(TELEMEDICINA_POR_DEFECTO);
  const [aviso, setAviso] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    if (!data) return;
    const sosa = medicos.find((m) => /sosa|gladys/i.test(m.nombre))?.id ?? '';
    setT({ ...data, medicoId: data.medicoId || sosa });
  }, [data, medicos]);

  if (rol !== 'ADMIN' || !usuario) return null;

  async function guardar(e: FormEvent) {
    e.preventDefault();
    setAviso(null);
    setGuardando(true);
    try {
      await guardarTelemedicina(t, usuario!.uid);
      await qc.invalidateQueries({ queryKey: ['telemedicina'] });
      setAviso({ tipo: 'ok', texto: t.activa ? 'Guardado. La consulta online ya aparece en "Sacar turno".' : 'Guardado. La consulta online no se muestra en la página.' });
    } catch (err) {
      setAviso({ tipo: 'error', texto: mensajeError(err) });
    } finally {
      setGuardando(false);
    }
  }

  return (
    <>
      <h2>💻 Telemedicina (consulta online)</h2>
      <form className="card tarjeta-formulario" onSubmit={guardar}>
        <p className="texto-suave">
          El paciente la saca desde la página, paga antes con el link y, cuando recepción marca "Cobrado",
          desde el Turnero se le manda por WhatsApp el link de la videollamada (Jitsi).
        </p>
        <p className={data && data.activa && data.linkPago ? 'tele-estado tele-estado--si' : 'tele-estado'}>
          {!data ? 'Cargando...' : data.activa && data.linkPago
            ? '✅ Se muestra en la página: en "Sacar turno" aparece el botón "💻 Consulta online".'
            : data.linkPago ? '⏸️ No se muestra en la página (está desactivada).' : '⏸️ Todavía no se muestra en la página: falta cargar el link de pago.'}
        </p>
        <label className="casilla-linea">
          <input type="checkbox" checked={t.activa} onChange={(e) => setT({ ...t, activa: e.target.checked })} />
          Mostrar la consulta online en la página
        </label>
        <div className="grilla-2">
          <Campo etiqueta="Precio">
            <input type="number" min={0} step={500} value={t.precio} onChange={(e) => setT({ ...t, precio: Number(e.target.value) })} />
          </Campo>
          <Campo etiqueta="Atiende">
            <select value={t.medicoId} onChange={(e) => setT({ ...t, medicoId: e.target.value })}>
              <option value="">Elegí...</option>
              {medicos.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}
            </select>
          </Campo>
        </div>
        <Campo etiqueta="Link de pago de Mercado Pago" ayuda='En la app de Mercado Pago: "Cobrar" → "Link de pago", con el monto de la consulta. Acepta tarjeta de crédito, débito y dinero en cuenta.'>
          <input type="url" value={t.linkPago} placeholder="https://mpago.la/..." onChange={(e) => setT({ ...t, linkPago: e.target.value })} />
        </Campo>
        <Campo etiqueta="Alias para transferencias (opcional)">
          <input value={t.alias} maxLength={60} onChange={(e) => setT({ ...t, alias: e.target.value })} />
        </Campo>
        {aviso && <Aviso tipo={aviso.tipo}>{aviso.texto}</Aviso>}
        <button type="submit" className="btn btn-primary" disabled={guardando}>{guardando ? 'Guardando...' : 'Guardar'}</button>
      </form>
    </>
  );
}
