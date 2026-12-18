import { useState } from 'react';
import { enIdioma, type Idioma } from '@tumbite/compartido';
import { pedir } from './api';

const textos = {
  es: {
    titulo: 'Abrir Moto en una zona existente',
    consultar: 'Consultar zona',
    codigo: 'Código de zona existente',
    ayuda:
      'Conserva la cobertura y la tarifa actuales. Revisa la ciudad antes de abrir Moto al público.',
    confirmar: 'Confirmar apertura de Moto',
    cancelar: 'Cancelar',
    revisar:
      'Comprueba la zona, la tarifa activa y el estado del servicio. Solo se admite Moto en «Próximamente» sin fechas programadas.',
    listo: 'Moto figura disponible en la zona. Verifica el servicio en Driver.',
    fallo: 'No se pudo verificar el estado. Consulta la zona antes de reintentar.',
    motivo: 'Apertura de Moto en zona existente con su tarifa vigente',
  },
  en: {
    titulo: 'Open Moto in an existing zone',
    consultar: 'Check zone',
    codigo: 'Existing zone code',
    ayuda:
      'Keeps the current coverage and fare. Review the city before opening Moto to the public.',
    confirmar: 'Confirm opening Moto',
    cancelar: 'Cancel',
    revisar:
      'Check the zone, active fare and service status. Only unscheduled Moto zones marked Coming soon are eligible.',
    listo: 'Moto is marked available in the zone. Verify in Driver.',
    fallo: 'Could not verify the status. Check the zone before retrying.',
    motivo: 'Opening Moto in an existing zone with its current fare',
  },
};
type Estado = {
  zona_id: string;
  estado: string;
  activo_desde: string | null;
  activo_hasta: string | null;
};
type Zona = { id: string; nombre: string; activa: boolean };
type Tarifa = { id: string; zona: string; servicio: string; activa: boolean; dePrueba: boolean };
async function consultar(id: string) {
  const [areas, catalogo, precios] = await Promise.all([
    pedir<{ zonas: Zona[] }>('GET', '/datos/admin/zonas'),
    pedir<{ servicios: { id: string; estado: string; zonas: Estado[] }[] }>(
      'GET',
      '/datos/admin/servicios',
    ),
    pedir<{ tarifas: Tarifa[] }>(
      'GET',
      '/datos/admin/viajes/tarifas?servicio=moto&zona=' + encodeURIComponent(id),
    ),
  ]);
  const ciudad = areas.zonas.find((z) => z.id === id && z.activa);
  const moto = catalogo.servicios.find((s) => s.id === 'moto' && s.estado === 'disponible');
  const zona = moto?.zonas.find((z) => z.zona_id === id);
  const tarifa = precios.tarifas.find(
    (t) => t.zona === id && t.servicio === 'moto' && t.activa && !t.dePrueba,
  );
  if (!ciudad || !zona || !tarifa || zona.activo_desde || zona.activo_hasta) return null;
  return { id, nombre: ciudad.nombre, tarifa: tarifa.id, estado: zona.estado };
}
export function MotoZonaExistente({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(textos, idioma);
  const [codigo, cambiar] = useState('');
  const [previa, mostrar] = useState<Awaited<ReturnType<typeof consultar>>>(null);
  const [mensaje, avisar] = useState('');
  const [ocupado, esperar] = useState(false);
  const id = codigo.trim().toUpperCase();
  async function revisar() {
    if (ocupado || !id) return;
    esperar(true);
    avisar('');
    try {
      const zona = await consultar(id);
      if (zona?.estado === 'disponible') {
        mostrar(null);
        avisar(t.listo);
        return;
      }
      if (
        !zona ||
        zona.estado !== 'proximamente' ||
        (previa &&
          (previa.tarifa !== zona.tarifa || previa.nombre !== zona.nombre || previa.id !== id))
      ) {
        mostrar(null);
        avisar(t.revisar);
        return;
      }
      if (!previa) {
        mostrar(zona);
        return;
      }
      mostrar(null);
      await pedir('PUT', '/datos/admin/servicios/moto/zonas/' + encodeURIComponent(id), {
        estado: 'disponible',
        motivo: t.motivo,
      });
      avisar((await consultar(id))?.estado === 'disponible' ? t.listo : t.fallo);
    } catch {
      mostrar(null);
      avisar(t.fallo);
    } finally {
      esperar(false);
    }
  }
  return (
    <section className="tarjeta-form">
      <h2>{t.titulo}</h2>
      <p>{t.ayuda}</p>
      <label>
        {t.codigo}
        <input
          disabled={ocupado}
          value={codigo}
          onChange={(e) => {
            cambiar(e.target.value);
            mostrar(null);
            avisar('');
          }}
        />
      </label>
      {previa && (
        <p>
          <strong>
            {previa.nombre} · {previa.id} · Moto
          </strong>
        </p>
      )}
      <button
        className="boton"
        type="button"
        disabled={ocupado || !id}
        onClick={() => void revisar()}
      >
        {previa ? t.confirmar : t.consultar}
      </button>
      {previa && (
        <button
          className="boton secundario"
          type="button"
          disabled={ocupado}
          onClick={() => mostrar(null)}
        >
          {t.cancelar}
        </button>
      )}
      {mensaje && <p role="status">{mensaje}</p>}
    </section>
  );
}
