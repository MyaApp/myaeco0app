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
import { SesionService } from '../sesion/sesion.service.js';
import { tokenDe } from '../sesion/sesion.controller.js';

export const MODULO_KEY = 'mya:modulo';
/** Marca qué módulo del canon protege una ruta. Sin marca = ruta pública. */
export const RequiereModulo = (modulo: Modulo) => SetMetadata(MODULO_KEY, modulo);

/**
 * Control de acceso por perfil (canon v5 §7).
 * El perfil sale del usuario autenticado (cabecera Authorization: Bearer <sesión firmada>).
 * La cabecera x-mya-perfil solo se acepta con PERMITIR_PERFIL_CABECERA=true (desarrollo local).
 */
@Injectable()
export class PerfilGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly sesion: SesionService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const modulo = this.reflector.getAllAndOverride<Modulo | undefined>(MODULO_KEY, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    if (!modulo) return true;

    const req = ctx.switchToHttp().getRequest();
    let perfil: PerfilId | undefined;
    const carga = await this.sesion.validar(tokenDe(req));
    if (carga) {
      perfil = carga.perfil;
      req.usuario = carga;
    } else if (this.sesion.permitirCabecera && esPerfil(req.headers['x-mya-perfil'])) {
      perfil = req.headers['x-mya-perfil'] as PerfilId;
    }
    if (!perfil) throw new UnauthorizedException('Inicia sesión para continuar.');
    if (!puede(perfil, modulo)) {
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
