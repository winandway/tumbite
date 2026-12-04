import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './estilos.css';

// C-RECARGA-TRAS-PUBLICAR (4 dic 2026): en cada publicación los archivos del panel cambian de nombre y
// los viejos se borran. Una pestaña que quedó abierta pide un archivo que ya no existe y el botón falla
// con «Failed to fetch dynamically imported module» (le pasó a Richard aprobando una ficha). Aquí se
// escucha ese fallo y se recarga la pestaña UNA vez, para que siga trabajando sin tocar nada. El guardo
// de tiempo evita un bucle si de verdad el archivo no está.
const CLAVE_RECARGA = 'divoox-recarga-tras-publicar';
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
    <App />
  </StrictMode>,
);
