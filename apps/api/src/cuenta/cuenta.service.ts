import { ForbiddenException, Injectable, Logger } from '@nestjs/common';
import { puedeBorrarSuCuenta, REGLAS } from '@mya/core';
import { CodigosRepositorio } from '../activacion/codigos.repositorio.js';
import { BaseDatosService } from '../base-datos/base-datos.service.js';
import { LecturasRepositorio } from '../obd/lecturas.repositorio.js';
import { SesionService } from '../sesion/sesion.service.js';
import { UsuariosRepositorio } from '../sesion/usuarios.repositorio.js';

/**
 * Borrado de la cuenta por el propio cliente (RGPD art. 17 y requisito de Google Play).
 * Pide correo y contraseña aunque venga de la app con sesión: así nadie borra una cuenta con un móvil ajeno desbloqueado,
 * y la misma llamada sirve desde la página web /borrar-cuenta, que no tiene sesión.
 */
@Injectable()
export class CuentaService {
  private readonly logger = new Logger('Cuenta');

  constructor(
    private readonly db: BaseDatosService,
    private readonly sesion: SesionService,
    private readonly usuarios: UsuariosRepositorio,
    private readonly codigos: CodigosRepositorio,
    private readonly lecturas: LecturasRepositorio,
  ) {}

  async borrar(email: unknown, clave: unknown, ip: string): Promise<{ borrada: true }> {
    const u = await this.sesion.comprobarCredenciales(email, clave, ip);
    if (!puedeBorrarSuCuenta(u.perfil)) {
      throw new ForbiddenException('Esta cuenta es del taller o de una flota: pide a Dirección que la dé de baja.');
    }

    if (!this.db.pool) {
      this.lecturas.olvidarUsuarioEnMemoria(u.id);
      this.codigos.olvidarUsuarioEnMemoria(u.id);
      this.usuarios.olvidarEnMemoria(u.id);
    } else {
      // Todo o nada: no puede quedar una cuenta a medio borrar ni una caja apuntando a un usuario que ya no existe.
      const c = await this.db.pool.connect();
      try {
        await c.query('BEGIN');
        await c.query('DELETE FROM lecturas_obd WHERE usuario_id = $1', [u.id]);
        await c.query('UPDATE codigos_obd SET estado = $2, usuario_id = NULL, matricula = NULL WHERE usuario_id = $1', [
          u.id,
          REGLAS.cuentas.estado_codigo_tras_borrar,
        ]);
        // El perfil se vuelve a comprobar en la propia orden por si cambió entre la consulta y el borrado.
        const { rowCount } = await c.query(`DELETE FROM usuarios WHERE id = $1 AND perfil = ANY($2::text[])`, [
          u.id,
          REGLAS.cuentas.borrado_propio,
        ]);
        if (rowCount !== 1) throw new ForbiddenException('No se ha podido borrar la cuenta.');
        await c.query('COMMIT');
      } catch (e) {
        await c.query('ROLLBACK');
        throw e;
      } finally {
        c.release();
      }
    }
    // Sin correo ni nombre en el registro: solo el id interno, que ya no apunta a nadie.
    this.logger.log(`Cuenta de cliente ${u.id} borrada por su titular.`);
    return { borrada: true };
  }
}
