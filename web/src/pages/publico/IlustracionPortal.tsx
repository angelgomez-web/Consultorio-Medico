/**
 * Ilustración propia (SVG, sin fotos de terceros) para la sección "Mi Portal":
 * un celular con el portal de CEMECARD, el próximo turno y un informe listo.
 */
export function IlustracionPortal({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 360 440" role="img" aria-labelledby="ilu-portal-titulo">
      <title id="ilu-portal-titulo">Ilustración: el portal de pacientes de CEMECARD en un celular, con el próximo turno y un informe listo para descargar</title>
      <defs>
        <linearGradient id="ilu-fondo" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fde7ea" />
          <stop offset="1" stopColor="#e8ecf8" />
        </linearGradient>
        <linearGradient id="ilu-cabecera" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#c8102e" />
          <stop offset="1" stopColor="#7f0a1d" />
        </linearGradient>
        <filter id="ilu-sombra" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="10" stdDeviation="12" floodColor="#1b2536" floodOpacity="0.18" />
        </filter>
      </defs>

      {/* Fondo */}
      <rect width="360" height="440" rx="24" fill="url(#ilu-fondo)" />
      <circle cx="300" cy="70" r="60" fill="#c8102e" opacity="0.07" />
      <circle cx="50" cy="390" r="80" fill="#2e3192" opacity="0.06" />
      {/* Trazo de electrocardiograma de fondo */}
      <polyline points="0,300 70,300 88,300 98,270 110,335 122,250 134,315 144,300 220,300 236,300 246,282 258,318 268,300 360,300"
        fill="none" stroke="#c8102e" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" opacity="0.18" />

      {/* Celular */}
      <g filter="url(#ilu-sombra)">
        <rect x="95" y="30" width="170" height="350" rx="26" fill="#1b2536" />
        <rect x="103" y="38" width="154" height="334" rx="20" fill="#f7f8fb" />
      </g>
      <rect x="155" y="44" width="50" height="7" rx="3.5" fill="#1b2536" />

      {/* Cabecera del portal */}
      <path d="M103 58 a20 20 0 0 1 20 -20 h114 a20 20 0 0 1 20 20 v52 h-154 z" fill="url(#ilu-cabecera)" />
      <path d="M126 76 c0 -5 6 -8 9 -3 c3 -5 9 -2 9 3 c0 6 -9 11 -9 11 s-9 -5 -9 -11z" fill="#fff" />
      <text x="152" y="83" fontFamily="system-ui, sans-serif" fontSize="13" fontWeight="800" fill="#fff">CEMECARD</text>
      <text x="126" y="101" fontFamily="system-ui, sans-serif" fontSize="9" fill="#fde7ea">Hola, ¿cómo está tu corazón hoy?</text>

      {/* Tarjeta: próximo turno */}
      <rect x="115" y="122" width="130" height="78" rx="12" fill="#fff" stroke="#e2e8f0" />
      <rect x="125" y="134" width="26" height="26" rx="7" fill="#fde7ea" />
      <rect x="131" y="141" width="14" height="13" rx="2" fill="none" stroke="#c8102e" strokeWidth="2" />
      <line x1="131" y1="145" x2="145" y2="145" stroke="#c8102e" strokeWidth="2" />
      <text x="158" y="144" fontFamily="system-ui, sans-serif" fontSize="8" fill="#718096">Próximo turno</text>
      <text x="158" y="156" fontFamily="system-ui, sans-serif" fontSize="10" fontWeight="700" fill="#1b2536">Ecocardiograma</text>
      <text x="125" y="178" fontFamily="system-ui, sans-serif" fontSize="9" fill="#4a5568">Martes · 09:30 hs</text>
      <rect x="125" y="185" width="54" height="9" rx="4.5" fill="#e6f4ea" />
      <text x="131" y="192" fontFamily="system-ui, sans-serif" fontSize="6.5" fontWeight="700" fill="#1e7b3a">CONFIRMADO</text>

      {/* Tarjeta: informe listo */}
      <rect x="115" y="210" width="130" height="62" rx="12" fill="#fff" stroke="#e2e8f0" />
      <rect x="125" y="222" width="26" height="30" rx="4" fill="#e8ecf8" />
      <polyline points="129,240 134,240 137,233 140,246 143,240 147,240" fill="none" stroke="#2e3192" strokeWidth="1.8" strokeLinejoin="round" />
      <text x="158" y="232" fontFamily="system-ui, sans-serif" fontSize="8" fill="#718096">Informe listo</text>
      <text x="158" y="244" fontFamily="system-ui, sans-serif" fontSize="10" fontWeight="700" fill="#1b2536">Holter 24 h</text>
      <text x="158" y="259" fontFamily="system-ui, sans-serif" fontSize="8.5" fontWeight="700" fill="#c8102e">Descargar PDF ↓</text>

      {/* Botón */}
      <rect x="115" y="284" width="130" height="30" rx="15" fill="#c8102e" />
      <text x="180" y="303" textAnchor="middle" fontFamily="system-ui, sans-serif" fontSize="10" fontWeight="700" fill="#fff">+ Sacar turno</text>

      {/* Barra inferior */}
      <line x1="115" y1="332" x2="245" y2="332" stroke="#e2e8f0" />
      <circle cx="135" cy="350" r="5" fill="#c8102e" />
      <circle cx="165" cy="350" r="5" fill="#cbd5e0" />
      <circle cx="195" cy="350" r="5" fill="#cbd5e0" />
      <circle cx="225" cy="350" r="5" fill="#cbd5e0" />

      {/* Corazón flotante */}
      <g filter="url(#ilu-sombra)">
        <circle cx="282" cy="150" r="30" fill="#fff" />
      </g>
      <path d="M268 146 c0 -9 11 -14 14 -5 c3 -9 14 -4 14 5 c0 10 -14 18 -14 18 s-14 -8 -14 -18z" fill="#c8102e" />
      {/* Escudo de datos protegidos */}
      <g filter="url(#ilu-sombra)">
        <circle cx="78" cy="250" r="26" fill="#fff" />
      </g>
      <path d="M78 234 l13 5 v9 c0 9 -6 14 -13 17 c-7 -3 -13 -8 -13 -17 v-9z" fill="#2e3192" />
      <polyline points="72,249 77,254 85,244" fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
