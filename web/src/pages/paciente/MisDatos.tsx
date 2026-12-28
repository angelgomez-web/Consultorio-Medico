import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, type FormEvent } from 'react';
import { actualizarMiPerfil, actualizarPaciente } from '../../api/datos';
import { claves } from '../../api/hooks';
import { useUsuario } from '../../auth/AuthContext';
import { Aviso, Avatar, Campo, Cargando } from '../../components/ui';
import { SelectorObraSocial } from '../../components/SelectorObraSocial';
import { CamposUbicacion } from '../../components/CamposUbicacion';
import { mensajeError } from '../../lib/errores';
import { reducirFoto } from '../../lib/imagen';
import { useMiFicha } from './Portal';

export function MisDatos() {
  const { usuario, recargar } = useUsuario();
  const { data: ficha, isLoading } = useMiFicha();
  const qc = useQueryClient();
  const [form, setForm] = useState({ telefono: '', obraSocial: 'Particular', nroAfiliado: '', direccion: '', barrio: '', ciudad: '', provincia: '' });
  const [foto, setFoto] = useState(usuario.fotoPerfil ?? '');
  const [mensaje, setMensaje] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    if (ficha) {
      setForm({
        telefono: ficha.telefono ?? '', obraSocial: ficha.obraSocial ?? 'Particular', nroAfiliado: ficha.nroAfiliado ?? '',
        direccion: ficha.direccion ?? '', barrio: ficha.barrio ?? '', ciudad: ficha.ciudad ?? '', provincia: ficha.provincia || 'Formosa',
      });
    }
  }, [ficha]);

  if (isLoading || !ficha) return <Cargando />;

  async function guardar(e: FormEvent) {
    e.preventDefault();
    setGuardando(true);
    setMensaje(null);
    try {
      await actualizarPaciente(ficha!.dni, form);
      if (foto !== (usuario.fotoPerfil ?? '') || form.telefono !== usuario.telefono) {
        await actualizarMiPerfil(usuario.uid, { fotoPerfil: foto, telefono: form.telefono });
        await recargar();
      }
      await qc.invalidateQueries({ queryKey: claves.paciente(ficha!.dni) });
      setMensaje({ tipo: 'ok', texto: 'Datos actualizados.' });
    } catch (err) {
      setMensaje({ tipo: 'error', texto: mensajeError(err) });
    } finally {
      setGuardando(false);
    }
  }

  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });

  return (
    <div className="card tarjeta-formulario">
      <h3>Mis datos personales</h3>
      <p className="texto-suave">Podés actualizar tu contacto y tu cobertura. Para cambiar el nombre o el DNI, consultá en recepción.</p>
      <form onSubmit={guardar}>
        <div className="foto-perfil-campo">
          <Avatar nombre={usuario.nombre} foto={foto} tam={64} />
          <Campo etiqueta="Foto de perfil">
            <input type="file" accept="image/*" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setFoto(await reducirFoto(f)); }} />
          </Campo>
        </div>
        <div className="grilla-2">
          <Campo etiqueta="Nombre completo"><input value={ficha.nombre} disabled /></Campo>
          <Campo etiqueta="DNI"><input value={ficha.dni} disabled /></Campo>
        </div>
        <div className="grilla-2">
          <Campo etiqueta="Correo electrónico"><input value={usuario.email} disabled /></Campo>
          <Campo etiqueta="Teléfono WhatsApp" obligatorio><input type="tel" value={form.telefono} onChange={set('telefono')} required /></Campo>
        </div>
        <div className="grilla-2">
          <Campo etiqueta="Obra social"><SelectorObraSocial valor={form.obraSocial} alCambiar={(v) => set('obraSocial')({ target: { value: v } })} /></Campo>
          <Campo etiqueta="N° de afiliado"><input value={form.nroAfiliado} onChange={set('nroAfiliado')} /></Campo>
        </div>
        <CamposUbicacion valor={form} alCambiar={(u) => setForm({ ...form, ...u })} />
        {mensaje && <Aviso tipo={mensaje.tipo}>{mensaje.texto}</Aviso>}
        <button type="submit" className="btn btn-primary" disabled={guardando}>{guardando ? 'Guardando...' : 'Guardar cambios'}</button>
      </form>
    </div>
  );
}
