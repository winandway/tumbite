import { BadgeCheck } from 'lucide-react';
import { type Idioma, enIdioma } from '@tumbite/compartido';
import './gerentesZona.css';

/**
 * C-GERENTE-ZONA (30 nov 2026) — todos los países. El chulito azul que marca al Gerente de Zona junto a
 * su nombre en TODAS las listas y fichas del superadmin (Repartidores, Clientes, Verificaciones, Saldo
 * de conductores, Gerentes de Zona y el buscador). Una sola pieza: el servidor manda `esGerente` en
 * cada fila y aquí se decide cómo se ve.
 */
const T = {
  es: { gerente: 'Gerente de Zona', director: 'Director de Zona' },
  en: { gerente: 'Zone Manager', director: 'Zone Director' },
};

export function ChuloGerente({
  si,
  idioma,
  director = false,
}: {
  si?: boolean | null;
  idioma: Idioma;
  director?: boolean;
}) {
  if (!si) return null;
  const t = enIdioma(T, idioma);
  const texto = director ? t.director : t.gerente;
  return (
    <span className="chulo-gerente" role="img" aria-label={texto} title={texto}>
      <BadgeCheck aria-hidden="true" size={16} fill="#1D9BF0" color="#FFFFFF" strokeWidth={2.4} />
    </span>
  );
}
