import { it, expect } from 'vitest';
import { mundo } from '../pruebas/ayuda';
import { asegurarEsquema } from '../esquema';
import { orientacion, atenderPendientes, enObservacion } from './resolucion';

it('solo orienta una intención segura y no responde ante riesgo o mezcla', () => {
  expect(orientacion('Olvidé mi contraseña', 'es')).toContain('¿Olvidaste');
  expect(orientacion('How do I change my city?', 'en')).toContain('city');
  expect(orientacion('Quiero ser conductor', 'es')).toContain('Driver');
  for (const t of [
    'Quiero ser conductor pero me cobraron',
    'Me robaron mi contraseña',
    'Olvidé mi contraseña y no reconozco un cargo',
    'No pude cambiar de ciudad',
    'Un agente por favor',
    'ya funciona pero falta mi dinero',
  ])
    expect(orientacion(t, 'es')).toBeNull();
});
it('vigila inactividad sin ocultar fallas, viajes, solicitudes o falta de canal', () => {
  expect(enObservacion(['sin_conectarse'], false, 2)).toBe(true);
  for (const causa of ['viaje_trabado', 'sin_avisos', 'ofertas_sin_respuesta'])
    expect(enObservacion(['sin_conectarse', causa], false, 2)).toBe(false);
  expect(enObservacion(['nunca_conectado'], true, 2)).toBe(false);
  expect(enObservacion(['nunca_conectado'], false, 0)).toBe(false);
});
async function entorno() {
  const { DB } = mundo();
  await asegurarEsquema(DB);
  await DB.prepare("INSERT INTO config(clave,valor) VALUES('camila2',?)")
    .bind(JSON.stringify({ modo: 'piloto', fecha: new Date().toISOString() }))
    .run();
  await DB.prepare(
    "INSERT INTO tickets(id,codigo,tipo,nombre,correo,asunto,datos_json,creado_en) VALUES('t','t','soporte','','','Acceso',?,datetime('now','-1 day'))",
  )
    .bind(JSON.stringify({ camila: { accion: 'equipo', motivo: 'cuenta' } }))
    .run();
  const decir = async (id: string, t: string) =>
    DB.prepare("INSERT INTO ticket_mensajes(id,ticket_id,autor,texto) VALUES(?,'t','persona',?)")
      .bind(id, t)
      .run();
  await decir('a', 'Olvidé mi contraseña');
  const estado = () => DB.prepare("SELECT estado FROM tickets WHERE id='t'").first('estado');
  return { DB, decir, estado };
}
it('una sola respuesta en el hilo, cierra solo tras confirmación explícita', async () => {
  const { DB, decir, estado } = await entorno();
  let n = 0;
  const enviar = async () => {
    n++;
    return true;
  };
  await atenderPendientes(DB, enviar);
  await atenderPendientes(DB, enviar);
  expect(n).toBe(1);
  expect(await estado()).toBe('respondido');
  await decir('b', 'Ya funciona');
  await DB.prepare("UPDATE tickets SET estado='abierto'").run();
  await atenderPendientes(DB, enviar);
  expect(await estado()).toBe('cerrado');
  expect(n).toBe(1);
});
it('fallo de entrega mantiene el caso visible y evita envío repetido', async () => {
  const { DB, estado } = await entorno();
  let n = 0;
  for (let i = 0; i < 2; i++)
    await atenderPendientes(DB, async () => {
      n++;
      return false;
    });
  expect(n).toBe(1);
  expect(await estado()).toBe('abierto');
});
it('confirma fotos ya aprobadas solo con evidencia vigente en la cuenta y el vehículo activo', async () => {
  const { DB, estado } = await entorno();
  await DB.batch([
    DB.prepare(
      "INSERT INTO usuarios(id,correo,nombre,rol,clave_hash,correo_confirmado_en) VALUES('u','conductor@example.invalid','','repartidor','-',datetime('now'))",
    ),
    DB.prepare(
      "INSERT INTO vehiculos(id,conductor_id,tipo,placa,estado) VALUES('v','u','moto','TEST','aprobado')",
    ),
    DB.prepare("INSERT INTO repartidores(usuario_id,vehiculo_activo_id) VALUES('u','v')"),
    DB.prepare(
      "INSERT INTO vehiculo_documentos(id,vehiculo_id,tipo,clave,estado) VALUES('1','v','foto_frente','x','aprobado'),('2','v','foto_placa','y','aprobado')",
    ),
    DB.prepare("UPDATE tickets SET usuario_id='u',correo='conductor@example.invalid'"),
    DB.prepare(
      "UPDATE ticket_mensajes SET texto='La foto de placa y la foto del frente figuran pendientes'",
    ),
  ]);
  await atenderPendientes(DB, async (_t, m) => m.includes('aprobadas'));
  expect(await estado()).toBe('cerrado');
});
it('no reescribe la respuesta si la persona agrega un reclamo durante la entrega', async () => {
  const { DB, estado, decir } = await entorno();
  await atenderPendientes(DB, async () => {
    await decir('b', 'Necesito una persona');
    return true;
  });
  expect(await estado()).toBe('abierto');
});

it('distingue registro, contraseña, invitación, ciudad, comida y solicitudes', () => {
  for (const consulta of [
    'No recuerdo mi contraseña',
    'Me dice que mi contraseña es incorrecta',
    'Me dice que tengo la contraseña incorrecta',
    'Quiero cambiar de ciudad',
    '¿Cómo invito a un amigo?',
    'Quiero pedir comida',
    'Cómo acepto viajes',
    'Quiero ser conductor de Divoox',
    'Estoy probando la app',
    'Cuál es el código opcional si un amigo me invitó',
    'Cómo cambiar mi cuenta a conductor porque me registré como cliente por error',
  ])
    expect(orientacion(consulta, 'es'), consulta).toBeTruthy();
});
it('respeta pausa, reclamos de dinero y asignaciones recientes', async () => {
  const { DB, estado } = await entorno();
  const enviar = async () => {
    throw new Error('no debe entrar');
  };
  await DB.prepare(
    "UPDATE config SET valor=json_set(valor,'$.modo','pausa') WHERE clave='camila2'",
  ).run();
  await atenderPendientes(DB, enviar);
  await DB.prepare(
    "UPDATE config SET valor=json_set(valor,'$.modo','piloto') WHERE clave='camila2'",
  ).run();
  await DB.prepare(
    "INSERT INTO usuarios(id,correo,nombre,rol,clave_hash) VALUES('a','soporte@example.invalid','','admin','-')",
  ).run();
  await DB.prepare("UPDATE tickets SET asignado_a='a',prioridad='urgente'").run();
  await atenderPendientes(DB, enviar, 'soporte@example.invalid');
  await DB.prepare(
    "UPDATE tickets SET asignado_a=NULL,datos_json=json_set(datos_json,'$.camila.motivo','dinero')",
  ).run();
  await atenderPendientes(DB, enviar);
  expect(await estado()).toBe('abierto');
  expect(await DB.prepare('SELECT count(*) n FROM ticket_mensajes').first('n')).toBe(1);
});
it('un agradecimiento no prueba resolución ni permite repetir una respuesta', async () => {
  const { DB, estado, decir } = await entorno();
  await atenderPendientes(DB, async () => true);
  await decir('c', 'Gracias, pero aún no funciona');
  await DB.prepare("UPDATE tickets SET estado='abierto'").run();
  await atenderPendientes(DB, async () => true);
  expect(await estado()).toBe('abierto');
  expect(
    await DB.prepare("SELECT count(*) n FROM ticket_mensajes WHERE autor='equipo'").first('n'),
  ).toBe(1);
});
it('una pregunta o un rechazo nunca cierra ni enseña una solución', async () => {
  const { observar, leerMotor } = await import('./inteligencia');
  for (const frase of [
    '¿Ya funciona?',
    'It worked?',
    'Ya funciona 👎',
    '¿Ya pude',
    'Ya funciona… no',
  ]) {
    const { DB, estado, decir } = await entorno();
    await atenderPendientes(DB, async () => true);
    await decir('b', frase);
    await DB.prepare("UPDATE tickets SET estado='abierto'").run();
    await atenderPendientes(DB, async () => true);
    expect(await estado(), frase).toBe('abierto');
    const motor = leerMotor(null);
    observar(
      motor,
      'app',
      'No escucho la alerta',
      'https://divoox.com/es/docs/drivers/test-your-ring',
      frase,
      'u',
      true,
      true,
    );
    expect(motor.datos.confirmadas).toBe(0);
    expect(motor.datos.temas.some((t) => t.exitos)).toBe(false);
  }
});

it('revisa una vez el soporte impreciso y nunca cierra por confirmar una pregunta', async () => {
  const { DB, decir, estado } = await entorno();
  await DB.prepare(
    "UPDATE ticket_mensajes SET texto='Tengo un inconveniente con la plataforma'",
  ).run();
  await DB.prepare(
    "UPDATE tickets SET asunto='Ayuda con un viaje',datos_json=json_set(datos_json,'$.camila.motivo','no_segura','$.revisionCamila.ultimo','a','$.revisionCamila.resultado','persona')",
  ).run();
  const envios: string[] = [];
  const enviar = async (_: unknown, t: string) => {
    envios.push(t);
    return true;
  };
  await atenderPendientes(DB, enviar);
  await atenderPendientes(DB, enviar);
  expect(envios).toHaveLength(1);
  expect(envios[0]).toContain('viaje');
  expect(envios[0]).not.toContain('¿Te sirvió?');
  await decir('b', 'Ya funciona');
  await DB.prepare("UPDATE tickets SET estado='abierto'").run();
  await atenderPendientes(DB, enviar);
  expect(await estado()).toBe('abierto');
  expect(envios).toHaveLength(1);
});

it('al precisar el problema, orienta una vez y espera confirmación de la solución', async () => {
  const { DB, decir, estado } = await entorno();
  await DB.prepare("UPDATE ticket_mensajes SET texto='Necesito ayuda con la app'").run();
  await DB.prepare(
    "UPDATE tickets SET datos_json=json_set(datos_json,'$.camila.motivo','no_segura')",
  ).run();
  const mensajes: string[] = [];
  const enviar = async (_: unknown, t: string) => {
    mensajes.push(t);
    return true;
  };
  await atenderPendientes(DB, enviar);
  expect(mensajes[0]).toContain('intentabas');
  await decir('b', 'Olvidé mi contraseña');
  await DB.prepare("UPDATE tickets SET estado='abierto'").run();
  await atenderPendientes(DB, enviar);
  expect(mensajes[1]).toContain('¿Olvidaste');
  expect(await estado()).toBe('respondido');
  await decir('c', 'Ya funciona');
  await DB.prepare("UPDATE tickets SET estado='abierto'").run();
  await atenderPendientes(DB, enviar);
  expect(await estado()).toBe('cerrado');
  expect(mensajes).toHaveLength(2);
});
