import { BadRequestException, Body, Controller, Post } from '@nestjs/common';
import { evaluarSalud, type DtcExpediente } from '@mya/core';
import { RequiereModulo } from '../comun/perfil.guard.js';

const ESTADOS = new Set(['activo', 'intermitente', 'historico', 'sin_estado']);

@Controller('salud')
export class SaludController {
  /**
   * Salud del vehículo (v2.1): avisos de seguridad y prioridad de revisión siempre;
   * Score de Salud solo si la fórmula está aprobada en mya-rules (si no, healthScore = null).
   */
  @Post()
  @RequiereModulo('diagnosis')
  calcular(@Body() body: { dtcs: DtcExpediente[]; noArranca?: boolean }) {
    if (!body || !Array.isArray(body.dtcs)) {
      throw new BadRequestException('Envía { dtcs: [{ codigo, sistema, estado }] }');
    }
    for (const d of body.dtcs) {
      if (!d?.codigo || !d?.sistema || !ESTADOS.has(d?.estado)) {
        throw new BadRequestException(`DTC no válido: ${JSON.stringify(d)}`);
      }
    }
    return evaluarSalud({ dtcs: body.dtcs, noArranca: !!body.noArranca });
  }
}
