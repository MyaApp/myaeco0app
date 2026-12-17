import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  Post,
  Query,
  Req,
  UnauthorizedException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { normalizarMatricula, PERFILES, type CargaSesion } from '@mya/core';
import { Ajv2020 } from 'ajv/dist/2020.js';
import type { Request } from 'express';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { tokenDe } from '../sesion/sesion.controller.js';
import { SesionService } from '../sesion/sesion.service.js';
import { LecturasRepositorio } from './lecturas.repositorio.js';

// Mismo contrato y mismo descifrador que la MyaApp y la Super App (se copian a dist/contrato al compilar).
const CONTRATO = join(import.meta.dirname, '..', 'contrato');
const obd = createRequire(import.meta.url)(join(CONTRATO, 'mya-obd.cjs')) as { semaforoPaquete(p: unknown): { nivel: string } };
const valida = new Ajv2020({ strict: false }).compile(JSON.parse(readFileSync(join(CONTRATO, 'mya.hardware.v1.schema.json'), 'utf8')));

interface Paquete {
  session: { id: string; captured_at: string };
  source: { transport: string };
  vehicle: { plate?: string; vin?: string };
}

/**
 * Lecturas del OBD-II MYA enviadas por la MyaApp.
 * Puede enviar cualquier usuario con sesión: el cliente desde su coche y el taller desde el elevador.
 * Al listar, el cliente ve solo las suyas y el taller todas; flotas y gestoría aún no (sin pantalla ni alcance).
 */
@Controller('obd/lecturas')
export class LecturasController {
  constructor(
    private readonly sesion: SesionService,
    private readonly repo: LecturasRepositorio,
  ) {}

  @Post()
  @HttpCode(200)
  async guardar(@Req() req: Request, @Body() cuerpo: unknown) {
    const yo = await this.usuario(req);
    if (!valida(cuerpo)) {
      const e = valida.errors?.[0];
      throw new UnprocessableEntityException(`La lectura no cumple mya.hardware.v1: ${e?.instancePath || '/'} ${e?.message ?? ''}`);
    }
    const p = cuerpo as unknown as Paquete;
    const capturada = new Date(p.session.captured_at);
    if (isNaN(+capturada)) throw new UnprocessableEntityException('La fecha de la lectura no es válida.');
    if (p.source.transport === 'ejemplo') throw new UnprocessableEntityException('Una lectura de ejemplo no se guarda.');
    const matricula = normalizarMatricula(p.vehicle.plate ?? '');
    const vin = (p.vehicle.vin ?? '').toUpperCase().trim() || null;
    if (!matricula && !vin) throw new UnprocessableEntityException('Falta la matrícula o el VIN.');
    const nueva = await this.repo.guardar({
      usuarioId: yo.sub,
      id: p.session.id,
      matricula,
      vin,
      nivel: obd.semaforoPaquete(p).nivel,
      capturada: capturada.toISOString(),
      paquete: p,
    });
    return { id: p.session.id, nueva };
  }

  @Get()
  async listar(@Req() req: Request, @Query('matricula') matricula?: string) {
    const yo = await this.usuario(req);
    const alcance = PERFILES[yo.perfil].alcanceVehiculos;
    if (alcance === 'organizacion') throw new ForbiddenException('Tu perfil todavía no puede ver lecturas del OBD.');
    return this.repo.listar({
      usuarioId: alcance === 'propios' ? yo.sub : undefined,
      matricula: matricula ? (normalizarMatricula(matricula) ?? '-') : undefined,
    });
  }

  private async usuario(req: Request): Promise<CargaSesion> {
    const c = await this.sesion.validar(tokenDe(req));
    if (!c) throw new UnauthorizedException('Inicia sesión para continuar.');
    return c;
  }
}
