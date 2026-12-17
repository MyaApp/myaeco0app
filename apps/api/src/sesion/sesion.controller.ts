import { Body, Controller, Get, HttpCode, Post, Req, UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';
import { SesionService } from './sesion.service.js';

@Controller('sesion')
export class SesionController {
  constructor(private readonly sesion: SesionService) {}

  @Post('entrar')
  @HttpCode(200)
  entrar(@Body() body: { email?: string; clave?: string; app?: unknown }, @Req() req: Request) {
    return this.sesion.entrar(body?.email ?? '', body?.clave ?? '', req.ip ?? '', body?.app === true);
  }

  @Get('yo')
  async yo(@Req() req: Request) {
    const c = await this.sesion.validar(tokenDe(req));
    if (!c) throw new UnauthorizedException('Sesión no válida o caducada.');
    return { nombre: c.nombre, perfil: c.perfil, caduca: new Date(c.exp * 1000).toISOString() };
  }
}

export function tokenDe(req: Request): string | undefined {
  const h = req.headers.authorization;
  return h?.startsWith('Bearer ') ? h.slice(7).trim() : undefined;
}
