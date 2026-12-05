import { BadRequestException, Body, Controller, Post } from '@nestjs/common';
import { calcularSalud, type EntradaSalud } from '@mya/core';
import { RequiereModulo } from '../comun/perfil.guard.js';

const ESTADOS = new Set(['activo', 'intermitente', 'historico']);

@Controller('salud')
export class SaludController {
  /** Calcula el Score de Salud MYA-HS v1 a partir de los DTC de un informe. */
  @Post()
  @RequiereModulo('diagnosis')
  calcular(@Body() body: EntradaSalud) {
    if (!body || !Array.isArray(body.dtcs)) {
      throw new BadRequestException('Envía { dtcs: [{ codigo, sistema, estado }] }');
    }
    for (const d of body.dtcs) {
      if (!d?.codigo || !d?.sistema || !ESTADOS.has(d?.estado)) {
        throw new BadRequestException(`DTC no válido: ${JSON.stringify(d)}`);
      }
    }
    return calcularSalud(body);
  }
}
