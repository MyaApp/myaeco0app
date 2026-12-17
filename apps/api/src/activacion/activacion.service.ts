import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  InternalServerErrorException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { REGLAS, formatearCodigo, normalizarCodigo, normalizarMatricula } from '@mya/core';
import { createHash, randomInt } from 'node:crypto';
import { CLAVE_MINIMA } from '../sesion/claves.js';
import { SesionService } from '../sesion/sesion.service.js';
import { CodigosRepositorio } from './codigos.repositorio.js';

const A = REGLAS.activacion;
const VENTANA_MS = A.ventana_minutos * 60 * 1000;
/** Mismo mensaje para un código inventado, usado o anulado: no se dice cuál de los tres es. */
const CODIGO_NO_VALIDO = 'Ese código no es válido o ya se ha usado. Revisa la tarjeta de la caja del OBD MYA.';

export const huella = (codigo: string) => createHash('sha256').update(codigo).digest('hex');

export function generarCodigo(): string {
  let cuerpo = '';
  for (let i = 0; i < A.longitud; i++) cuerpo += A.alfabeto[randomInt(A.alfabeto.length)];
  return formatearCodigo(cuerpo);
}

function texto(valor: unknown, max: number): string {
  return typeof valor === 'string' ? valor.replace(/\s+/g, ' ').trim().slice(0, max) : '';
}

@Injectable()
export class ActivacionService {
  /** Códigos fallidos por IP (en memoria, como los intentos de login: se reinicia con el servidor). */
  private readonly fallos = new Map<string, { n: number; desde: number }>();

  constructor(
    private readonly repo: CodigosRepositorio,
    private readonly sesion: SesionService,
  ) {}

  async generarLote(loteEntrada: unknown, cantidadEntrada: unknown) {
    const lote = texto(loteEntrada, 41);
    if (!/^[A-Za-z0-9_-]{1,40}$/.test(lote)) {
      throw new BadRequestException('El lote solo puede llevar letras, números, «-» y «_» (máximo 40).');
    }
    const cantidad = Number(cantidadEntrada);
    if (!Number.isInteger(cantidad) || cantidad < 1 || cantidad > A.lote_maximo) {
      throw new BadRequestException(`La cantidad va de 1 a ${A.lote_maximo} códigos por lote.`);
    }
    const codigos = new Set<string>();
    while (codigos.size < cantidad) codigos.add(generarCodigo());
    const lista = [...codigos];
    const ok = await this.repo.insertarLote(lote, lista.map((c) => ({ hash: huella(c), sufijo: c.slice(-4) })));
    // 30^8 combinaciones: una colisión es casi imposible; si pasa, el taller repite el lote.
    if (!ok) throw new InternalServerErrorException('Ha coincidido un código ya existente. Genera el lote otra vez.');
    return { lote, codigos: lista };
  }

  listar(lote?: string) {
    return this.repo.listar(lote ? texto(lote, 40) : undefined);
  }

  async vender(codigo: unknown) {
    const c = this.codigoValido(codigo);
    if (!(await this.repo.cambiarEstado(huella(c), ['libre'], 'vendido'))) {
      throw new UnprocessableEntityException('Ese código no existe o ya no está libre.');
    }
    return { codigo: c, estado: 'vendido' };
  }

  async anular(codigo: unknown) {
    const c = this.codigoValido(codigo);
    if (!(await this.repo.cambiarEstado(huella(c), ['libre', 'vendido'], 'anulado'))) {
      throw new UnprocessableEntityException('Ese código no existe, ya está anulado o ya lo ha activado un cliente.');
    }
    return { codigo: c, estado: 'anulado' };
  }

  /** Cliente nuevo con su OBD MYA: cuenta + coche + código activado, y vuelve ya con la sesión iniciada. */
  async alta(b: Record<string, unknown>, ip: string) {
    this.comprobarIntentos(ip);
    const nombre = texto(b.nombre, 120);
    const email = texto(b.email, 200).toLowerCase();
    const telefono = texto(b.telefono, 30) || null;
    const clave = typeof b.clave === 'string' ? b.clave : '';
    const matricula = normalizarMatricula(b.matricula);
    if (b.privacidad !== true) throw new UnprocessableEntityException('Tienes que aceptar la política de privacidad.');
    if (!nombre) throw new UnprocessableEntityException('Escribe tu nombre.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new UnprocessableEntityException('El correo no es válido.');
    if (telefono && !/^\+?[\d ]{6,20}$/.test(telefono)) throw new UnprocessableEntityException('El teléfono no es válido.');
    if (clave.length < CLAVE_MINIMA || clave.length > 200) {
      throw new UnprocessableEntityException(`La contraseña debe tener al menos ${CLAVE_MINIMA} caracteres.`);
    }
    if (!matricula) throw new UnprocessableEntityException('La matrícula no es válida.');
    const codigo = this.codigoDelCliente(b.codigo, ip);

    const r = await this.repo.alta(huella(codigo), matricula, { email, nombre, telefono, clave });
    if (!r.ok && r.motivo === 'codigo') this.fallo(ip);
    if (!r.ok) {
      throw r.motivo === 'codigo'
        ? new UnprocessableEntityException(CODIGO_NO_VALIDO)
        : new ConflictException('Ya hay una cuenta con ese correo. Entra con ella y pulsa «Añadir OBD».');
    }
    this.fallos.delete(ip);
    // El alta solo se hace desde la MyaApp: sesión de app (30 días).
    return { ...(await this.sesion.entrar(email, clave, ip, true)), matricula };
  }

  /** Cliente con cuenta que activa otra caja o la pone en otro coche. */
  async activar(usuarioId: string, b: Record<string, unknown>, ip: string) {
    this.comprobarIntentos(ip);
    const matricula = normalizarMatricula(b.matricula);
    if (!matricula) throw new UnprocessableEntityException('La matrícula no es válida.');
    const codigo = this.codigoDelCliente(b.codigo, ip);
    if (!(await this.repo.activar(huella(codigo), usuarioId, matricula))) {
      this.fallo(ip);
      throw new UnprocessableEntityException(CODIGO_NO_VALIDO);
    }
    this.fallos.delete(ip);
    return { matricula };
  }

  private codigoValido(entrada: unknown): string {
    const c = normalizarCodigo(entrada);
    if (!c) throw new BadRequestException('El código tiene la forma MYA-XXXX-XXXX.');
    return c;
  }

  private codigoDelCliente(entrada: unknown, ip: string): string {
    const c = normalizarCodigo(entrada);
    if (!c) {
      this.fallo(ip);
      throw new UnprocessableEntityException(CODIGO_NO_VALIDO);
    }
    return c;
  }

  private comprobarIntentos(ip: string) {
    const f = this.fallos.get(ip);
    if (f && Date.now() - f.desde < VENTANA_MS && f.n >= A.intentos_max) {
      throw new HttpException(`Demasiados intentos. Espera ${A.ventana_minutos} minutos.`, HttpStatus.TOO_MANY_REQUESTS);
    }
  }

  private fallo(ip: string) {
    const f = this.fallos.get(ip);
    const actual = f && Date.now() - f.desde < VENTANA_MS ? f : { n: 0, desde: Date.now() };
    this.fallos.set(ip, { n: actual.n + 1, desde: actual.desde });
  }
}
