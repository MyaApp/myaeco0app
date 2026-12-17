import { Body, Controller, Get, HttpCode, Post, Query, Req, UnauthorizedException } from '@nestjs/common';
import type { CargaSesion } from '@mya/core';
import type { Request } from 'express';
import { RequiereModulo } from '../comun/perfil.guard.js';
import { ActivacionService } from './activacion.service.js';

type Cuerpo = Record<string, unknown> | undefined;

/**
 * Alta de clientes con el OBD-II MYA.
 * POST /alta es pública (la protege el propio código de la caja); el resto exige sesión.
 */
@Controller()
export class ActivacionController {
  constructor(private readonly activacion: ActivacionService) {}

  @Post('alta')
  alta(@Body() b: Cuerpo, @Req() req: Request) {
    return this.activacion.alta(b ?? {}, req.ip ?? '');
  }

  @Post('codigos/activar')
  @HttpCode(200)
  @RequiereModulo('mis_vehiculos')
  activar(@Body() b: Cuerpo, @Req() req: Request & { usuario?: CargaSesion }) {
    if (!req.usuario) throw new UnauthorizedException('Inicia sesión para continuar.');
    return this.activacion.activar(req.usuario.sub, b ?? {}, req.ip ?? '');
  }

  @Get('codigos')
  @RequiereModulo('codigos_obd')
  listar(@Query('lote') lote?: string) {
    return this.activacion.listar(lote);
  }

  @Post('codigos/lote')
  @RequiereModulo('codigos_obd')
  generar(@Body() b: Cuerpo) {
    return this.activacion.generarLote(b?.lote, b?.cantidad);
  }

  @Post('codigos/vender')
  @HttpCode(200)
  @RequiereModulo('codigos_obd')
  vender(@Body() b: Cuerpo) {
    return this.activacion.vender(b?.codigo);
  }

  @Post('codigos/anular')
  @HttpCode(200)
  @RequiereModulo('codigos_obd')
  anular(@Body() b: Cuerpo) {
    return this.activacion.anular(b?.codigo);
  }
}
