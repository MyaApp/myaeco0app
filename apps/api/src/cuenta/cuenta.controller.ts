import { Body, Controller, HttpCode, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import { CuentaService } from './cuenta.service.js';

/** POST /api/cuenta/borrar { email, clave }. Pública: la protege la contraseña, con el mismo freno de intentos que el login. */
@Controller('cuenta')
export class CuentaController {
  constructor(private readonly cuenta: CuentaService) {}

  @Post('borrar')
  @HttpCode(200)
  borrar(@Body() b: { email?: unknown; clave?: unknown } | undefined, @Req() req: Request) {
    return this.cuenta.borrar(b?.email, b?.clave, req.ip ?? '');
  }
}
