/** Dibujito del aparato (Holter o MAPA) para la cabecera de los estudios. */
export function DibujoAparato({ tipo }: { tipo: string }) {
  if (tipo === 'Holter') return (
    <svg className="dibujo-aparato" viewBox="0 0 120 110" role="img" aria-label="Holter">
      {['#dc2626', '#f8fafc', '#334155', '#ea580c', '#16a34a', '#2563eb'].map((c, i) => (
        <g key={c}><path d={`M${30 + i * 12} 30 C ${30 + i * 12} 14, ${20 + i * 14} 8, ${10 + i * 18} 2`} stroke={c === '#f8fafc' ? '#94a3b8' : c} strokeWidth="3" fill="none" />
        <rect x={27 + i * 12} y="22" width="6" height="12" rx="1.5" fill={c} stroke="#1e293b" strokeWidth="1" /></g>
      ))}
      <rect x="18" y="32" width="86" height="72" rx="10" fill="#fff" stroke="#1e293b" strokeWidth="3" />
      <rect x="26" y="38" width="70" height="5" rx="2" fill="#334155" />
      <rect x="26" y="48" width="56" height="44" rx="4" fill="#1d4ed8" />
      <text x="54" y="58" textAnchor="middle" fontSize="8" fontWeight="700" fill="#fff" fontFamily="sans-serif">HOLTER</text>
      <rect x="31" y="62" width="40" height="26" rx="2" fill="#0f2a6b" stroke="#93c5fd" strokeWidth="1" />
      <polyline points="33,69 41,69 43,65 45,72 47,69 69,69" stroke="#4ade80" strokeWidth="1.5" fill="none" />
      <polyline points="33,76 46,76 48,72 50,79 52,76 69,76" stroke="#22d3ee" strokeWidth="1.5" fill="none" />
      <polyline points="33,83 51,83 53,79 55,86 57,83 69,83" stroke="#facc15" strokeWidth="1.5" fill="none" />
      <circle cx="90" cy="54" r="3.2" fill="#dc2626" stroke="#1e293b" />
      {[63, 72, 81].map((y) => <circle key={y} cx="90" cy={y} r="3.2" fill="#fff" stroke="#1d4ed8" strokeWidth="1.3" />)}
      <rect x="26" y="96" width="70" height="3" rx="1.5" fill="#cbd5e1" />
    </svg>
  );
  if (tipo === 'Presurometría') return (
    <svg className="dibujo-aparato" viewBox="0 0 120 110" role="img" aria-label="MAPA (presurometría)">
      <path d="M68 22 C 68 4, 20 2, 8 14" stroke="#64748b" strokeWidth="6" fill="none" strokeLinecap="round" />
      <rect x="40" y="18" width="10" height="7" rx="1.5" fill="#1e293b" />
      <rect x="62" y="16" width="12" height="9" rx="2" fill="#94a3b8" />
      <rect x="32" y="24" width="58" height="82" rx="10" fill="#fff" stroke="#1e293b" strokeWidth="3" />
      <rect x="40" y="33" width="42" height="62" rx="6" fill="#94a3b8" />
      <rect x="44" y="37" width="34" height="54" rx="4" fill="#1e3a5f" />
      <rect x="62" y="42" width="12" height="38" rx="2" fill="#d1d5db" />
      <circle cx="53" cy="52" r="6.5" fill="#059669" />
      <text x="53" y="54.5" textAnchor="middle" fontSize="5" fontWeight="700" fill="#fff" fontFamily="sans-serif">SET</text>
      <circle cx="53" cy="70" r="6.5" fill="#059669" />
      <text x="53" y="72.5" textAnchor="middle" fontSize="4.4" fontWeight="700" fill="#fff" fontFamily="sans-serif">STAR</text>
      <path d="M44 84 l5 -5 l5 5 l-5 5z" fill="#dc2626" />
    </svg>
  );
  if (esEco(tipo)) return (
    <svg className="dibujo-aparato" viewBox="0 0 120 110" role="img" aria-label="Ecodoppler">
      <rect x="20" y="6" width="66" height="48" rx="6" fill="#fff" stroke="#1e293b" strokeWidth="3" />
      <rect x="26" y="12" width="54" height="36" rx="3" fill="#0f172a" />
      <path d="M53 16 L36 44 A 22 22 0 0 0 70 44 Z" fill="#334155" />
      <path d="M53 22 L44 38 A 12 12 0 0 0 62 38 Z" fill="#475569" />
      <ellipse cx="51" cy="32" rx="4" ry="5" fill="#dc2626" />
      <ellipse cx="57" cy="34" rx="3.2" ry="4.2" fill="#2563eb" />
      <polyline points="28,46 34,46 36,42 38,46 78,46" stroke="#4ade80" strokeWidth="1.2" fill="none" />
      <rect x="46" y="54" width="14" height="10" fill="#94a3b8" stroke="#1e293b" strokeWidth="2" />
      <rect x="16" y="64" width="74" height="16" rx="4" fill="#e2e8f0" stroke="#1e293b" strokeWidth="3" />
      {[26, 36, 46].map((x) => <circle key={x} cx={x} cy="72" r="2.6" fill="#1d4ed8" />)}
      <rect x="56" y="68" width="26" height="8" rx="2" fill="#cbd5e1" stroke="#64748b" />
      <rect x="40" y="80" width="26" height="18" fill="#cbd5e1" stroke="#1e293b" strokeWidth="2" />
      <rect x="30" y="98" width="46" height="5" rx="2.5" fill="#1e293b" />
      <path d="M90 74 C 104 74, 106 56, 100 46" stroke="#475569" strokeWidth="2.5" fill="none" />
      <path d="M95 30 L105 30 L106 44 L94 44 Z" fill="#fff" stroke="#1e293b" strokeWidth="2.5" strokeLinejoin="round" />
      <rect x="93" y="26" width="14" height="5" rx="2" fill="#2563eb" stroke="#1e293b" strokeWidth="1.5" />
    </svg>
  );
  return null;
}

export const tieneDibujo = (tipo: string) => tipo === 'Holter' || tipo === 'Presurometría' || esEco(tipo);
function esEco(tipo: string) { return /eco|doppler|vasos del cuello/i.test(tipo); }
