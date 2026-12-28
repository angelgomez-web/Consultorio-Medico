import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { AuthProvider } from './auth/AuthContext';
import './styles/sitio.css';
import './styles/app.css';
import { instalarSonidoDeBotones } from './lib/sonidos';

instalarSonidoDeBotones();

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
