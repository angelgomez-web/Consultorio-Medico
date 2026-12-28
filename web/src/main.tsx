import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { AuthProvider } from './auth/AuthContext';
import './styles/sitio.css';
import './styles/app.css';
import { instalarSonidoDeBotones } from './lib/sonidos';

instalarSonidoDeBotones();

// Aviso de versión nueva: cada 5 minutos se fija si se publicó una actualización y muestra un cartel para recargar.
(function avisarVersionNueva() {
  const actual = document.querySelector<HTMLScriptElement>('script[type=module][src*="/assets/index-"]')?.src.split('/assets/')[1];
  if (!actual) return;
  let mostrado = false;
  const revisar = async () => {
    if (mostrado) return;
    try {
      const html = await (await fetch('/?v=' + Date.now(), { cache: 'no-store' })).text();
      const nueva = html.match(/\/assets\/(index-[^"]+\.js)/)?.[1];
      if (!nueva || nueva === actual) return;
      mostrado = true;
      const d = document.createElement('div');
      d.className = 'aviso-version';
      d.innerHTML = '<span>🔄 Hay una versión nueva del sistema.</span>';
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = 'Actualizar ahora';
      b.onclick = () => location.reload();
      d.appendChild(b);
      document.body.appendChild(d);
    } catch { /* sin conexión: se vuelve a probar */ }
  };
  setInterval(() => void revisar(), 5 * 60_000);
  addEventListener('focus', () => void revisar());
})();

// Si una pantalla abierta desde antes de una actualización no encuentra un archivo del sistema,
// se recarga sola (una vez). Lo escrito en las planillas queda como borrador y se recupera.
window.addEventListener('vite:preloadError', (e) => {
  const ultima = Number(sessionStorage.getItem('recarga-por-version') || 0);
  if (Date.now() - ultima < 60_000) return;
  e.preventDefault();
  sessionStorage.setItem('recarga-por-version', String(Date.now()));
  alert('Hay una versión nueva del sistema. La página se va a recargar; lo que estabas escribiendo en la planilla queda guardado y se recupera.');
  location.reload();
});

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false },
  },
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </QueryClientProvider>
  </StrictMode>,
);
