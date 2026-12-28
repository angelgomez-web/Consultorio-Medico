/** Íconos chicos para los botones de imprimir, PDF y WhatsApp. */
const base = { width: 18, height: 18, 'aria-hidden': true, style: { verticalAlign: '-4px', marginRight: 6, flexShrink: 0 } } as const;

export function IconoWhatsApp() {
  return (
    <svg {...base} viewBox="0 0 32 32">
      <path fill="#25D366" d="M16 2.5C8.6 2.5 2.6 8.5 2.6 15.9c0 2.4.6 4.7 1.8 6.7L2.5 29.5l7.1-1.9c1.9 1.1 4.1 1.6 6.4 1.6 7.4 0 13.4-6 13.4-13.4S23.4 2.5 16 2.5z" />
      <path fill="#fff" d="M23.4 19.6c-.4-.2-2.4-1.2-2.7-1.3-.4-.1-.6-.2-.9.2-.3.4-1 1.3-1.2 1.5-.2.3-.4.3-.8.1-.4-.2-1.7-.6-3.2-2-1.2-1-2-2.3-2.2-2.7-.2-.4 0-.6.2-.8l.6-.7c.2-.2.3-.4.4-.7.1-.3.1-.5 0-.7-.1-.2-.9-2.2-1.2-3-.3-.8-.6-.7-.9-.7h-.8c-.3 0-.7.1-1 .5-.4.4-1.3 1.3-1.3 3.2s1.4 3.7 1.6 4c.2.3 2.7 4.2 6.6 5.9 2.5 1.1 3.4 1.1 4.6.9.7-.1 2.4-1 2.7-1.9.3-.9.3-1.7.2-1.9-.1-.2-.3-.3-.7-.5z" />
    </svg>
  );
}

export function IconoPdf() {
  return (
    <svg {...base} viewBox="0 0 32 32">
      <path fill="#fff" stroke="#9ca3af" strokeWidth="1.5" d="M7 2.5h12l7 7V29a.5.5 0 0 1-.5.5h-18A.5.5 0 0 1 7 29z" />
      <path fill="#d1d5db" d="M19 2.5v7h7z" />
      <rect x="3" y="14" width="22" height="11" rx="2" fill="#dc2626" />
      <text x="14" y="22.6" textAnchor="middle" fontFamily="Arial, sans-serif" fontWeight="700" fontSize="8" fill="#fff">PDF</text>
    </svg>
  );
}

export function IconoImpresora() {
  return (
    <svg {...base} viewBox="0 0 32 32">
      <rect x="9" y="3" width="14" height="8" rx="1" fill="#fff" stroke="#475569" strokeWidth="2" />
      <rect x="3" y="10" width="26" height="12" rx="3" fill="#475569" />
      <circle cx="24.5" cy="14.5" r="1.4" fill="#4ade80" />
      <rect x="9" y="18" width="14" height="11" rx="1" fill="#fff" stroke="#475569" strokeWidth="2" />
      <path d="M12 22h8M12 25h6" stroke="#94a3b8" strokeWidth="1.5" />
    </svg>
  );
}
