import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { AppFlex } from './AppFlex';
import '../../panel/src/estilos.css';

// C-RECARGA-TRAS-PUBLICAR: si una pestaña vieja pide un archivo que ya no existe, se recarga una vez.
const CLAVE_RECARGA = 'divoox-flex-recarga-tras-publicar';
window.addEventListener('vite:preloadError', (evento) => {
  evento.preventDefault();
  try {
    const ultima = Number(sessionStorage.getItem(CLAVE_RECARGA) ?? '0');
    if (Date.now() - ultima < 60_000) return;
    sessionStorage.setItem(CLAVE_RECARGA, String(Date.now()));
  } catch {
    // sin almacenamiento se recarga igual: es preferible a quedarse con la pantalla rota
  }
  window.location.reload();
});

const raiz = document.getElementById('raiz');
if (!raiz) throw new Error('Falta el elemento #raiz');
createRoot(raiz).render(
  <StrictMode>
    <AppFlex />
  </StrictMode>,
);
