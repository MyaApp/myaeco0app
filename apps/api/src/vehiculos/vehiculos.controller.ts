import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  NotFoundException,
  Param,
  Post,
} from '@nestjs/common';
import { comprobarVerificacion, vinValido } from '@mya/core';
import { RequiereModulo } from '../comun/perfil.guard.js';
import { InformesRepositorio } from '../launch/informes.repositorio.js';
import { VehiculosRepositorio, type NuevoVehiculo } from './vehiculos.repositorio.js';

@Controller('vehiculos')
export class VehiculosController {
  constructor(
    private readonly repo: VehiculosRepositorio,
    private readonly informes: InformesRepositorio,
  ) {}

  @Get()
  @RequiereModulo('vehiculos')
  listar() {
    return this.repo.listar();
  }

  @Get(':vin')
  @RequiereModulo('vehiculos')
  async ver(@Param('vin') vin: string) {
    const v = await this.repo.buscar(vin.toUpperCase());
    if (!v) throw new NotFoundException(`No hay ningún vehículo con VIN ${vin}`);
    return v;
  }

  /** Pantalla Registro VIN. */
  @Post()
  @RequiereModulo('registro_vin')
  async crear(@Body() body: Partial<NuevoVehiculo>) {
    const vin = body?.vin?.trim().toUpperCase() ?? '';
    if (!vinValido(vin)) throw new BadRequestException('VIN no válido: 17 caracteres, sin I, O ni Q.');
    if (await this.repo.buscar(vin)) throw new ConflictException(`El VIN ${vin} ya está registrado.`);
    return this.repo.crear({
      vin,
      matricula: body.matricula?.replace(/\s+/g, ' ').trim().toUpperCase() ?? null,
      marca: body.marca ?? null,
      modelo: body.modelo ?? null,
      anio: body.anio ?? null,
      km: body.km ?? null,
      organizacion: body.organizacion ?? null,
      propietario: body.propietario ?? null,
    });
  }

  /**
   * Marca el vehículo como «Verificado» solo si hay informe Launch antes y después
   * con el mismo VIN y las 6 fotos obligatorias. Si falta algo, devuelve qué falta.
   */
  @Post(':vin/verificacion')
  @RequiereModulo('cerrar_reparacion')
  async verificar(
    @Param('vin') vin: string,
    @Body() body: { informeLaunchPre?: { id?: string } | null; informeLaunchPost?: { id?: string } | null; fotos?: string[] },
  ) {
    const v = await this.repo.buscar(vin.toUpperCase());
    if (!v) throw new NotFoundException(`No hay ningún vehículo con VIN ${vin}`);
    // VIN y fase de cada informe salen del informe guardado, no de lo que manda la pantalla.
    const { expediente, noRegistrados } = await this.informes.expediente(body);
    const r = comprobarVerificacion({ ...expediente, vin: v.vin });
    const resultado = noRegistrados.length ? { verificado: false, faltan: [...noRegistrados, ...r.faltan] } : r;
    if (resultado.verificado) await this.repo.marcarVerificado(v.vin);
    return resultado;
  }
}
