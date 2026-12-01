import { BadgeCheck, CircleDashed } from 'lucide-react';
import { type Idioma, enIdioma } from '@tumbite/compartido';

/**
 * C-CELULAR-VERIFICADO (1 dic 2026, orden de Richard) — todos los países. La marca única que va junto
 * al celular y al correo de una persona en TODO el panel (fichas, Verificaciones, tickets, Gerentes de
 * Zona, emergencias, piloto): chulito verde «Verificado» si la cuenta lo verificó (el celular con su
 * código, `usuarios.telefono_verificado_en`; el correo con su enlace, `usuarios.correo_confirmado_en`),
 * marca gris «Sin verificar» si no. Si el dato no se conoce (null o undefined: un ticket sin cuenta, un
 * servidor de antes) no se pinta nada: nunca se dice «sin verificar» de algo que no sabemos.
 */
const T = {
  es: {
    si: 'Verificado',
    no: 'Sin verificar',
    celularSi: 'Celular verificado',
    celularNo: 'Celular sin verificar',
    correoSi: 'Correo verificado',
    correoNo: 'Correo sin verificar',
  },
  en: {
    si: 'Verified',
    no: 'Not verified',
    celularSi: 'Phone verified',
    celularNo: 'Phone not verified',
    correoSi: 'Email verified',
    correoNo: 'Email not verified',
  },
};

export function MarcaVerificado({
  tipo,
  verificado,
  idioma,
}: {
  tipo: 'celular' | 'correo';
  verificado: boolean | null | undefined;
  idioma: Idioma;
}) {
  if (verificado == null) return null;
  const t = enIdioma(T, idioma);
  const nombre =
    tipo === 'celular'
      ? verificado
        ? t.celularSi
        : t.celularNo
      : verificado
        ? t.correoSi
        : t.correoNo;
  return (
    <span
      className={`marca-verificado ${verificado ? 'marca-verificado-si' : 'marca-verificado-no'}`}
      role="img"
      aria-label={nombre}
      title={nombre}
      data-testid={`marca-${tipo}-${verificado ? 'si' : 'no'}`}
    >
      {verificado ? (
        <BadgeCheck aria-hidden="true" size={14} strokeWidth={2.4} />
      ) : (
        <CircleDashed aria-hidden="true" size={14} strokeWidth={2} />
      )}
      <span aria-hidden="true">{verificado ? t.si : t.no}</span>
    </span>
  );
}
