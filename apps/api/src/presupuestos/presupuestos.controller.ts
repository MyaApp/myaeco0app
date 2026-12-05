import { BadRequestException, Body, Controller, Post } from '@nestjs/common';
import { calcularPresupuesto, type LineaManoObra, type LineaPieza } from '@mya/core';
import { RequiereModulo } from '../comun/perfil.guard.js';

@Controller('presupuestos')
export class PresupuestosController {
  /**
   * Calcula un presupuesto según MYA Core 1.4 (45 €/h, piezas coste + 30 %, IVA 21 %).
   * Devuelve los avisos (tarifa no vigente, Eco en sistema crítico, precio a consultar).
   */
  @Post('calcular')
  @RequiereModulo('presupuestos')
  calcular(@Body() body: { manoObra?: LineaManoObra[]; piezas?: LineaPieza[] }) {
    const manoObra = body?.manoObra ?? [];
    const piezas = body?.piezas ?? [];
    if (!Array.isArray(manoObra) || !Array.isArray(piezas)) {
      throw new BadRequestException('manoObra y piezas deben ser listas');
    }
    return calcularPresupuesto({ manoObra, piezas });
  }
}
