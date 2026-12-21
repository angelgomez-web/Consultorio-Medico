# CEMECARD — Centro Médico Cardiológico: sistema de turnos

Funciona en el **plan gratuito de Firebase (Spark)**: no usa Cloud Functions ni Storage.
Toda la seguridad está en `firestore.rules`, probada con `pruebas-reglas/`.

| Carpeta | Qué es |
|---|---|
| `web/` | React 19 + TypeScript + Vite. Página pública, portal del paciente e intranet. Las operaciones que antes hacía el servidor están en `web/src/api/funciones.ts`, y la lógica de agenda y estadísticas en `web/src/logic/`. |
| `firestore.rules` | Permisos por rol. Validan cada escritura: roles, reservas de turnos (horario dentro de la agenda, sin turnos dobles), registro de pacientes. |
| `pruebas-reglas/` | Pruebas de las reglas contra el emulador: cada rol intenta lo que no debería. |
| `functions/`, `storage.rules` | Versión con servidor (plan Blaze). **No se publican**: `firebase.json` ya no las incluye. Quedan de referencia por si algún día se pasa a Blaze. |
| `index.html`, `src/`, `assets/` | App anterior (legado). Deja de funcionar al publicar las reglas nuevas. |

## Roles

El rol de cada usuario está en su perfil `usuarios/{uid}`. Las reglas no dejan que nadie se dé un rol:

- **PACIENTE**: su portal (turnos, estudios, documentos, datos). Se registra solo, con el correo confirmado.
- **MEDICO**: su agenda, que puede ver pero no editar; sus turnos; y **solo sus pacientes**, con sus historias clínicas, recetas y documentos.
- **RECEPCIONISTA**: turnero completo, horarios de todos los médicos, pacientes, estudios, feriados y estadísticas.
- **ADMIN**: todo lo anterior, más la gestión del equipo.

Un usuario desactivado (`activo: false`) pierde todo el acceso al instante.

## Primera puesta en marcha

1. En la consola de Firebase:
   - **Authentication → Correo electrónico/contraseña**: activado. En **Plantillas**, idioma español.
   - **Firestore**: base creada en modo producción.
   - **Firestore → Iniciar colección** `configuracion`, documento `inicial`, campo `adminEmail` (string) con el correo de quien va a ser el primer administrador. Ese documento solo se puede cargar desde la consola.
   - **Configuración del proyecto → Tus apps → `</>`**: registrá la app web y copiá sus datos en `web/.env`.
2. Instalá dependencias (hace falta Node 22): `npm --prefix web install` y `npm --prefix pruebas-reglas install`.
3. Iniciá sesión en Firebase: `npx --prefix pruebas-reglas firebase login`.
4. Publicá: `npx --prefix pruebas-reglas firebase deploy --only firestore,hosting`.
5. Creá el primer administrador:
   - Entrá a la web y registrate con el correo de `configuracion/inicial`.
   - Confirmá el correo.
   - Entrá a `/completar-registro?configuracion=inicial` y tocá **Activar como administrador**. Esta opción no aparece en ningún menú y solo funciona con ese correo.
6. Desde **Intranet → Equipo**:
   - Tocá **Cargar profesionales y feriados iniciales**: crea a la Dra. Gladys Haydee Sosa (id `sosa`) con su horario real.
   - Creá las cuentas de recepción. Para la Dra. Sosa, creá su usuario como Médico y vinculalo al profesional ya cargado.
   - Editá a la Dra. Sosa y cargale el consultorio y el valor real de la consulta.
7. Para sumar otro médico: **Equipo → + Nuevo usuario → rol Médico**. Le creás la cuenta con una contraseña inicial
   y se la pasás por un medio privado (puede cambiarla con "Olvidé mi contraseña"). Al editar al profesional
   elegís si está activo para turnos y si aparece en la página pública ("Nuestros profesionales").

## Límites de la versión gratuita

- Los estudios llevan el informe escrito; no se adjuntan archivos (PDF o imágenes), porque eso necesita Storage.
- No hay recordatorios automáticos por correo.
- Desactivar a alguien le corta el acceso a los datos, pero su cuenta sigue pudiendo iniciar sesión: solo ve el aviso de que está desactivado.
- Cuota gratis de Firestore: 50.000 lecturas y 20.000 escrituras por día. Sobra para un consultorio; las estadísticas de un año son lo que más lee.

## Desarrollo

```sh
npm --prefix web run dev        # web en http://localhost:5173
npm --prefix web run build      # chequeo de tipos + build
```

Pruebas de las reglas de seguridad (54 casos). Necesitan **Java 25**:

```sh
npm --prefix pruebas-reglas test
```

Correlas antes de cada deploy que cambie `firestore.rules`.

Para probar la app entera con emuladores:
- Poné `VITE_USAR_EMULADORES=true` en `web/.env.local`.
- Corré `npx --prefix pruebas-reglas firebase emulators:start --only auth,firestore`.
