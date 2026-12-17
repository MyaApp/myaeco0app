import { describe, expect, it } from 'vitest';
import { SESION_APP_SEGUNDOS, SESION_SEGUNDOS, firmarSesion, verificarSesion } from './sesion.js';

const SECRETO = 'x'.repeat(40);
const AHORA = 1_800_000_000;

describe('sesión firmada', () => {
  it('firma y verifica', async () => {
    const t = await firmarSesion({ sub: '1', perfil: 'jefe', nombre: 'Jefe' }, SECRETO, AHORA);
    const c = await verificarSesion(t, SECRETO, AHORA + 60);
    expect(c).toMatchObject({ sub: '1', perfil: 'jefe', exp: AHORA + SESION_SEGUNDOS });
  });

  it('rechaza un token caducado', async () => {
    const t = await firmarSesion({ sub: '1', perfil: 'jefe', nombre: 'Jefe' }, SECRETO, AHORA);
    expect(await verificarSesion(t, SECRETO, AHORA + SESION_SEGUNDOS)).toBeNull();
  });

  it('la sesión de la MyaApp dura 30 días y la de la web 12 horas', async () => {
    expect(SESION_APP_SEGUNDOS).toBe(30 * 24 * 60 * 60);
    const t = await firmarSesion({ sub: '1', perfil: 'cliente', nombre: 'Ana' }, SECRETO, AHORA, SESION_APP_SEGUNDOS);
    expect(await verificarSesion(t, SECRETO, AHORA + 29 * 24 * 3600)).toMatchObject({ sub: '1' });
    expect(await verificarSesion(t, SECRETO, AHORA + SESION_APP_SEGUNDOS)).toBeNull();
  });

  it('rechaza otro secreto y un perfil cambiado a mano', async () => {
    const t = await firmarSesion({ sub: '1', perfil: 'practicas', nombre: 'P' }, SECRETO, AHORA);
    expect(await verificarSesion(t, 'y'.repeat(40), AHORA)).toBeNull();
    const [cuerpo, firma] = t.split('.');
    const json = JSON.parse(Buffer.from(cuerpo, 'base64url').toString());
    const falso = Buffer.from(JSON.stringify({ ...json, perfil: 'ceo' })).toString('base64url');
    expect(await verificarSesion(`${falso}.${firma}`, SECRETO, AHORA)).toBeNull();
  });

  it('rechaza basura y secretos cortos', async () => {
    expect(await verificarSesion('nada', SECRETO)).toBeNull();
    expect(await verificarSesion(undefined, SECRETO)).toBeNull();
    await expect(firmarSesion({ sub: '1', perfil: 'ceo', nombre: 'C' }, 'corto')).rejects.toThrow();
  });
});
