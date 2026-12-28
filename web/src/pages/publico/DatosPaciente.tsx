import { useState } from 'react';
import { z } from 'zod';
import type { DatosRegistroPaciente } from '../../api/funciones';
import { useMedicos } from '../../api/hooks';
import { Avatar, Campo } from '../../components/ui';
import { SelectorObraSocial } from '../../components/SelectorObraSocial';
import { reducirFoto } from '../../lib/imagen';
import { soloDigitos } from '../../lib/texto';
import { CamposUbicacion } from '../../components/CamposUbicacion';
import { CampoMedicoCabecera, idMedicoPorNombre } from '../../components/CampoMedicoCabecera';
import { UBICACION_INICIAL } from '../../config/ubicacion';

export const esquemaDatosPaciente = z.object({
  nombre: z.string().trim().min(3, 'Ingresá tu nombre completo.').max(120),
  dni: z.string().transform(soloDigitos).pipe(z.string().regex(/^\d{6,9}$/, 'El DNI debe tener entre 6 y 9 números, sin puntos.')),
  telefono: z.string().trim().refine((t) => soloDigitos(t).length >= 8, 'Ingresá un teléfono válido (con característica).'),
  obraSocial: z.string(),
  nroAfiliado: z.string().trim().max(40),
  medicoCabeceraId: z.string(),
  medicoCabecera: z.string().trim().max(120).optional(),
  direccion: z.string().trim().max(120).optional(),
  fotoPerfil: z.string(),
  provincia: z.string().min(1, "Elegí la provincia."),
  ciudad: z.string().trim().min(2, "Ingresá tu localidad (nos ayuda a saber de dónde vienen nuestros pacientes).").max(80),
  barrio: z.string().trim().max(80),
});

export const DATOS_VACIOS: DatosRegistroPaciente = {
  nombre: '', dni: '', telefono: '', obraSocial: 'Particular', nroAfiliado: '', medicoCabeceraId: '', medicoCabecera: '', fotoPerfil: '', ...UBICACION_INICIAL,
};

const CLAVE_PENDIENTE = 'registroPacientePendiente';

/** Guarda los datos del registro mientras la persona confirma su correo (puede volver en otra pestaña). */
export const registroPendiente = {
  guardar(d: DatosRegistroPaciente) { localStorage.setItem(CLAVE_PENDIENTE, JSON.stringify(d)); },
  leer(): DatosRegistroPaciente | null {
    try {
      const v = localStorage.getItem(CLAVE_PENDIENTE);
      return v ? { ...DATOS_VACIOS, ...JSON.parse(v) } : null;
    } catch { return null; }
  },
  borrar() { localStorage.removeItem(CLAVE_PENDIENTE); },
};

export function CamposDatosPaciente({ valor, alCambiar }: { valor: DatosRegistroPaciente; alCambiar: (d: DatosRegistroPaciente) => void }) {
  const { data: medicos = [] } = useMedicos();
  const [errorFoto, setErrorFoto] = useState('');
  const set = <K extends keyof DatosRegistroPaciente>(k: K, v: DatosRegistroPaciente[K]) => alCambiar({ ...valor, [k]: v });

  return (
    <>
      <div className="foto-perfil-campo">
        <Avatar nombre={valor.nombre || '?'} foto={valor.fotoPerfil} tam={56} />
        <Campo etiqueta="Foto de perfil (opcional)" ayuda={errorFoto}>
          <input
            type="file"
            accept="image/*"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              try { setErrorFoto(''); set('fotoPerfil', await reducirFoto(f)); } catch { setErrorFoto('No se pudo leer la imagen.'); }
            }}
          />
        </Campo>
      </div>
      <Campo etiqueta="Nombre completo" obligatorio>
        <input value={valor.nombre} onChange={(e) => set('nombre', e.target.value)} placeholder="Ej: María Laura Fernández" required autoComplete="name" />
      </Campo>
      <div className="grilla-2">
        <Campo etiqueta="DNI" obligatorio>
          <input value={valor.dni} onChange={(e) => set('dni', e.target.value)} placeholder="Sin puntos (Ej: 34567890)" inputMode="numeric" required />
        </Campo>
        <Campo etiqueta="Teléfono WhatsApp" obligatorio>
          <input type="tel" value={valor.telefono} onChange={(e) => set('telefono', e.target.value)} placeholder="Ej: 3704556677" required autoComplete="tel" />
        </Campo>
      </div>
      <div className="grilla-2">
        <Campo etiqueta="Obra social">
          <SelectorObraSocial valor={valor.obraSocial} alCambiar={(v) => set('obraSocial', v)} />
        </Campo>
        <Campo etiqueta="N° de afiliado">
          <input value={valor.nroAfiliado} onChange={(e) => set('nroAfiliado', e.target.value)} placeholder="Ej: 00123456-00" />
        </Campo>
      </div>
      <CamposUbicacion valor={valor} alCambiar={(u) => alCambiar({ ...valor, ...u })} />
      <CampoMedicoCabecera etiqueta="Médico de cabecera (opcional)" valor={valor.medicoCabecera ?? ''} medicos={medicos}
        alCambiar={(t) => alCambiar({ ...valor, medicoCabecera: t, medicoCabeceraId: idMedicoPorNombre(t, medicos) })} />
    </>
  );
}
