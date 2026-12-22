import type { ReactNode } from 'react';
import { ir } from './ruta';
import { enlaceDesde } from './docsEnChino';

/** Enlace interno: cambia de página sin recargar. */
export function Enlace({
  a,
  children,
  className,
  onClick,
  actual,
}: {
  a: string;
  children: ReactNode;
  className?: string;
  /** Además de navegar (por ejemplo, cerrar el menú del celular). */
  onClick?: () => void;
  /** Es la página en la que ya se está (menús): se anuncia a los lectores de pantalla. */
  actual?: boolean;
}) {
  // Dentro de la versión en español (/es/...), los enlaces internos se quedan en español; dentro de la
  // china (/zh/docs/...), los que tienen chino siguen en chino (C-FLEX-DOCS-CHINO).
  const destino = typeof window !== 'undefined' ? enlaceDesde(window.location.pathname, a) : a;
  return (
    <a
      href={destino}
      className={className}
      aria-current={actual ? 'page' : undefined}
      onClick={(e) => {
        onClick?.();
        if (e.metaKey || e.ctrlKey || e.shiftKey || a.startsWith('#')) return;
        e.preventDefault();
        ir(destino);
      }}
    >
      {children}
    </a>
  );
}
