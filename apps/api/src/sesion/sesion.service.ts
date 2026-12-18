import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { SESION_APP_SEGUNDOS, SESION_SEGUNDOS, firmarSesion, verificarSesion, type CargaSesion } from '@mya/core';
import { randomBytes } from 'node:crypto';
import { comprobarClave } from './claves.js';
import { UsuariosRepositorio, type Usuario } from './usuarios.repositorio.js';

const INTENTOS_MAX = 5;
const VENTANA_MS = 15 * 60 * 1000;

@Injectable()
export class SesionService {
  private readonly logger = new Logger('Sesion');
  private readonly secreto: string;
  /** Intentos fallidos por correo e IP (en memoria: se reinicia con el servidor). */
  private readonly fallos = new Map<string, { n: number; desde: number }>();
  /** Solo para desarrollo local: acepta la cabecera x-mya-perfil sin login. */
  readonly permitirCabecera = process.env.PERMITIR_PERFIL_CABECERA === 'true';

  constructor(private readonly usuarios: UsuariosRepositorio) {
    const s = process.env.SESION_SECRETO ?? '';
    if (s.length >= 32) {
      this.secreto = s;
    } else {
      if (process.env.NODE_ENV === 'production') {
        throw new Error('Falta SESION_SECRETO (mínimo 32 caracteres) en producción.');
      }
      this.secreto = randomBytes(32).toString('hex');
      this.logger.warn('Sin SESION_SECRETO: secreto temporal (las sesiones caducan al reiniciar).');
    }
    if (this.permitirCabecera) this.logger.warn('PERMITIR_PERFIL_CABECERA=true: solo para desarrollo, nunca en Internet.');
  }

  /**
   * Correo + contraseña de un usuario activo, con el freno de intentos por correo e IP.
   * La usan el login y el borrado de la cuenta: los dos fallan con el mismo mensaje, sin decir si el correo existe.
   */
  async comprobarCredenciales(email: unknown, clave: unknown, ip: string): Promise<Usuario> {
    const claveFallos = `${String(email).trim().toLowerCase()}|${ip}`;
    const f = this.fallos.get(claveFallos);
    if (f && Date.now() - f.desde < VENTANA_MS && f.n >= INTENTOS_MAX) {
      throw new UnauthorizedException('Demasiados intentos. Espera 15 minutos.');
    }
    const u = typeof email === 'string' && typeof clave === 'string' ? await this.usuarios.porEmail(email) : null;
    const ok = u?.activo && (await comprobarClave(clave as string, u.claveHash));
    if (!u || !ok) {
      const actual = f && Date.now() - f.desde < VENTANA_MS ? f : { n: 0, desde: Date.now() };
      this.fallos.set(claveFallos, { n: actual.n + 1, desde: actual.desde });
      throw new UnauthorizedException('Correo o contraseña incorrectos.');
    }
    this.fallos.delete(claveFallos);
    return u;
  }

  /** `app`: la MyaApp móvil pide sesión de 30 días; la web, la de una jornada (12 h). */
  async entrar(email: string, clave: string, ip: string, app = false) {
    const u = await this.comprobarCredenciales(email, clave, ip);
    const token = await firmarSesion(
      { sub: u.id, perfil: u.perfil, nombre: u.nombre },
      this.secreto,
      undefined,
      app ? SESION_APP_SEGUNDOS : SESION_SEGUNDOS,
    );
    // El id lo usa la MyaApp para guardar las lecturas pendientes de cada cuenta por separado.
    return { token, usuario: { id: u.id, nombre: u.nombre, perfil: u.perfil } };
  }

  /** Valida el token y que el usuario siga activo; el perfil sale de la base de datos. */
  async validar(token: string | undefined): Promise<CargaSesion | null> {
    const c = await verificarSesion(token, this.secreto);
    if (!c) return null;
    const u = await this.usuarios.porId(c.sub);
    if (!u || !u.activo) return null;
    return { ...c, perfil: u.perfil, nombre: u.nombre };
  }
}
