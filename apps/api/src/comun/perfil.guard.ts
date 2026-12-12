import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
  createParamDecorator,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { esPerfil, puede, type Modulo, type PerfilId } from '@mya/core';

export const MODULO_KEY = 'mya:modulo';
/** Marca qué módulo del canon protege una ruta. Sin marca = ruta pública. */
export const RequiereModulo = (modulo: Modulo) => SetMetadata(MODULO_KEY, modulo);

/**
 * Control de acceso por perfil (canon v5 §7).
 *
 * ⚠️ BASE PROVISIONAL: el perfil llega en la cabecera `x-mya-perfil`.
 * Antes de producción hay que sustituirlo por autenticación real (JWT/sesión)
 * y sacar el perfil del usuario autenticado, nunca de una cabecera del cliente.
 */
@Injectable()
export class PerfilGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(ctx: ExecutionContext): boolean {
    const modulo = this.reflector.getAllAndOverride<Modulo | undefined>(MODULO_KEY, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    if (!modulo) return true;

    const req = ctx.switchToHttp().getRequest();
    const perfil = req.headers['x-mya-perfil'];
    if (!esPerfil(perfil)) {
      throw new UnauthorizedException('Falta un perfil válido (cabecera x-mya-perfil).');
    }
    if (!puede(perfil as PerfilId, modulo)) {
      throw new ForbiddenException(`El perfil «${perfil}» no tiene acceso a «${modulo}».`);
    }
    req.perfil = perfil;
    return true;
  }
}

/** Perfil validado por el guard (solo en rutas con @RequiereModulo). */
export const PerfilActual = createParamDecorator((_: unknown, ctx: ExecutionContext): PerfilId => {
  return ctx.switchToHttp().getRequest().perfil;
});
