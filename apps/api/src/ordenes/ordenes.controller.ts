import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  actualizarTarea,
  bloqueoTarea,
  calcularPresupuesto,
  cambiarEstado,
  crearOrden,
  esEstadoOrden,
  progresoOrden,
  registrarTension,
  registrarComparacionDtc,
  type InformeParaComparar,
  type EspecTension,
  tareasDesdeFases,
  transicionesPosibles,
  vinValido,
  type EstadoTarea,
  type LineaManoObra,
  type LineaPieza,
  type OrdenTrabajo,
  type PerfilId,
  type Resultado,
} from '@mya/core';
import { PerfilActual, RequiereModulo } from '../comun/perfil.guard.js';
import { InformesRepositorio } from '../launch/informes.repositorio.js';
import { VehiculosRepositorio } from '../vehiculos/vehiculos.repositorio.js';
import { OrdenesRepositorio } from './ordenes.repositorio.js';

interface FaseEntrada {
  id: string;
  titulo: string;
  horas?: number | null;
  requiere?: string[];
  requiereTension?: boolean;
}

const ESTADOS_TAREA: EstadoTarea[] = ['pendiente', 'en_curso', 'hecha'];

@Controller('ordenes')
export class OrdenesController {
  constructor(
    private readonly repo: OrdenesRepositorio,
    private readonly vehiculos: VehiculosRepositorio,
    private readonly informes: InformesRepositorio,
  ) {}

  @Get()
  @RequiereModulo('ordenes')
  async listar(@Query('vin') vin: string | undefined, @PerfilActual() perfil: PerfilId) {
    const ordenes = await this.repo.listar({ vin: vin?.trim().toUpperCase() || undefined });
    return ordenes.map((o) => this.vista(o, perfil));
  }

  @Get(':codigo')
  @RequiereModulo('ordenes')
  async ver(@Param('codigo') codigo: string, @PerfilActual() perfil: PerfilId) {
    return this.vista(await this.cargar(codigo), perfil);
  }

  /** Abre una OT para un vehículo registrado. Las tareas salen de las fases del plan de taller. */
  @Post()
  @RequiereModulo('ordenes')
  async crear(
    @Body() body: { vin?: string; tecnico?: string; fases?: FaseEntrada[]; plantilla?: { sistema: string; fases: string[] }[] },
    @PerfilActual() perfil: PerfilId,
  ) {
    const vin = body?.vin?.trim().toUpperCase() ?? '';
    if (!vinValido(vin)) throw new BadRequestException('VIN no válido: 17 caracteres, sin I, O ni Q.');
    if (!(await this.vehiculos.buscar(vin))) {
      throw new NotFoundException(`El VIN ${vin} no está registrado: regístralo antes de abrir la orden.`);
    }
    const abierta = (await this.repo.listar({ vin })).find((o) => o.estado !== 'cerrada');
    if (abierta) throw new UnprocessableEntityException(`Ya hay una orden abierta para este vehículo: ${abierta.codigo}.`);

    const fases = this.validarFases(body?.fases ?? []);
    const plantilla = Array.isArray(body?.plantilla) ? body.plantilla : [];
    const ahora = new Date().toISOString();
    // Dos altas a la vez pueden sacar el mismo código: se reintenta con el siguiente.
    for (let intento = 0; ; intento++) {
      const orden = crearOrden({
        codigo: await this.repo.siguienteCodigo(new Date().getFullYear()),
        vin,
        tecnico: body?.tecnico?.trim() || null,
        tareas: tareasDesdeFases(fases, plantilla),
        perfil,
        ahora,
      });
      try {
        return this.vista(await this.repo.crear(orden), perfil);
      } catch (e) {
        if ((e as { code?: string }).code !== '23505' || intento >= 4) throw e;
      }
    }
  }

  /** Calcula el presupuesto con MYA Core y pasa la orden a «presupuestada». */
  @Post(':codigo/presupuesto')
  @RequiereModulo('presupuestos')
  async presupuestar(
    @Param('codigo') codigo: string,
    @Body() body: { manoObra?: LineaManoObra[]; piezas?: LineaPieza[] },
    @PerfilActual() perfil: PerfilId,
  ) {
    const manoObra = body?.manoObra ?? [];
    const piezas = body?.piezas ?? [];
    if (!Array.isArray(manoObra) || !Array.isArray(piezas)) throw new BadRequestException('manoObra y piezas deben ser listas');
    if (!manoObra.length && !piezas.length) throw new BadRequestException('El presupuesto está vacío.');
    const presupuesto = calcularPresupuesto({ manoObra, piezas });
    return this.aplicar(codigo, perfil, (o, ahora) => cambiarEstado(o, 'presupuestada', { perfil, ahora, presupuesto }));
  }

  /** Aprobación del cliente, rechazo del presupuesto o paso a «en curso». El cierre va por /cerrar. */
  @Post(':codigo/estado')
  @RequiereModulo('ordenes')
  async estado(@Param('codigo') codigo: string, @Body() body: { destino?: string }, @PerfilActual() perfil: PerfilId) {
    const destino = body?.destino;
    if (!esEstadoOrden(destino)) throw new BadRequestException('Estado de destino no válido.');
    if (destino === 'cerrada') throw new BadRequestException('Para cerrar usa POST /ordenes/:codigo/cerrar con la verificación.');
    if (destino === 'presupuestada') throw new BadRequestException('Para presupuestar usa POST /ordenes/:codigo/presupuesto.');
    return this.aplicar(codigo, perfil, (o, ahora) => cambiarEstado(o, destino, { perfil, ahora }));
  }

  /**
   * Cierre: todas las tareas hechas + Launch antes y después con el mismo VIN + 6 fotos. Marca el vehículo verificado.
   * Del cliente solo se toma el id de cada informe: el VIN y la fase salen del informe guardado, nunca del cuerpo.
   */
  @Post(':codigo/cerrar')
  @RequiereModulo('cerrar_reparacion')
  async cerrar(
    @Param('codigo') codigo: string,
    @Body() body: { informeLaunchPre?: { id?: string } | null; informeLaunchPost?: { id?: string } | null; fotos?: string[] },
    @PerfilActual() perfil: PerfilId,
  ) {
    const { expediente, noRegistrados } = await this.informes.expediente(body);
    const vista = await this.aplicar(codigo, perfil, (o, ahora) => {
      const r = cambiarEstado(o, 'cerrada', { perfil, ahora, expediente });
      return r.ok || !noRegistrados.length ? r : { ...r, faltan: [...noRegistrados, ...(r.faltan ?? [])] };
    });
    await this.vehiculos.marcarVerificado(vista.vin);
    return vista;
  }

  @Patch(':codigo/tareas/:id')
  @RequiereModulo('ordenes')
  async tarea(
    @Param('codigo') codigo: string,
    @Param('id') id: string,
    @Body() body: { estado?: EstadoTarea; responsable?: string | null; nota?: string | null },
    @PerfilActual() perfil: PerfilId,
  ) {
    if (body?.estado !== undefined && !ESTADOS_TAREA.includes(body.estado)) throw new BadRequestException('Estado de tarea no válido.');
    return this.aplicar(codigo, perfil, (o, ahora) =>
      actualizarTarea(o, id, { estado: body?.estado, responsable: body?.responsable, nota: body?.nota }, { perfil, ahora }),
    );
  }

  /** Tensión medida por el técnico (reposo y en marcha). Sin ella no se empiezan las tareas que la exigen. */
  @Post(':codigo/tension')
  @RequiereModulo('ordenes')
  async tension(
    @Param('codigo') codigo: string,
    @Body() body: { reposoV?: number; marchaV?: number; especificacion?: EspecTension | null },
    @PerfilActual() perfil: PerfilId,
  ) {
    const e = body?.especificacion;
    const espec = e
      ? { reposoMinV: Number(e.reposoMinV), reposoMaxV: Number(e.reposoMaxV), marchaMaxV: Number(e.marchaMaxV), fuente: String(e.fuente ?? '') }
      : null;
    return this.aplicar(codigo, perfil, (o, ahora) => registrarTension(o, Number(body?.reposoV), Number(body?.marchaV), { perfil, ahora }, espec));
  }

  /**
   * Exporta a la OT la comparación de los DTC objetivo entre el informe Launch previo y el posterior.
   * Del cuerpo solo se toman los ids de los informes y los códigos: VIN, fase y DTC salen de los informes guardados.
   * Sin `objetivo`, se toman los activos e intermitentes del previo. Sin informe posterior, queda «sin verificar».
   */
  @Post(':codigo/comparacion-dtc')
  @RequiereModulo('ordenes')
  async comparacionDtc(
    @Param('codigo') codigo: string,
    @Body() body: { informePreId?: string; informePostId?: string | null; objetivo?: string[]; explicados?: string[] },
    @PerfilActual() perfil: PerfilId,
  ) {
    const codigos = (l: unknown, campo: string) => {
      if (l === undefined || l === null) return [];
      if (!Array.isArray(l) || !l.every((c) => typeof c === 'string')) throw new BadRequestException(`${campo} debe ser una lista de códigos.`);
      return l as string[];
    };
    const objetivo = codigos(body?.objetivo, 'objetivo');
    const explicados = codigos(body?.explicados, 'explicados');
    const pre = await this.informeParaComparar(body?.informePreId, 'previo');
    if (!pre) throw new BadRequestException('Falta el informe Launch previo (informePreId).');
    const post = await this.informeParaComparar(body?.informePostId, 'posterior');
    return this.aplicar(codigo, perfil, (o, ahora) => registrarComparacionDtc(o, { pre, post, objetivo, explicados }, { perfil, ahora }));
  }

  private async informeParaComparar(id: unknown, nombre: string): Promise<InformeParaComparar | null> {
    if (id === undefined || id === null || id === '') return null;
    const inf = typeof id === 'string' ? await this.informes.porId(id.trim()) : null;
    if (!inf) throw new NotFoundException(`El informe Launch ${nombre} ${String(id)} no está registrado en el sistema.`);
    return { id: inf.id, vin: inf.vin, fase: inf.fase, dtcs: inf.dtcs.map((d) => ({ codigo: d.codigo, estado: d.estado })) };
  }

  /* ── Utilidades ─────────────────────────────────────── */

  private async cargar(codigo: string): Promise<OrdenTrabajo> {
    const o = await this.repo.buscar(codigo.toUpperCase());
    if (!o) throw new NotFoundException(`No hay ninguna orden ${codigo}.`);
    return o;
  }

  private async aplicar(codigo: string, perfil: PerfilId, cambio: (o: OrdenTrabajo, ahora: string) => Resultado) {
    const antes = await this.cargar(codigo);
    const r = cambio(antes, new Date().toISOString());
    if (!r.ok) throw new UnprocessableEntityException({ statusCode: 422, message: r.motivo, faltan: r.faltan ?? [] });
    const guardada = await this.repo.guardar(r.orden, antes);
    if (!guardada) throw new ConflictException('La orden ha cambiado mientras tanto: recárgala y vuelve a intentarlo.');
    return this.vista(guardada, perfil);
  }

  /** La orden más lo que la pantalla necesita: progreso, bloqueos y qué puede hacer este perfil. */
  private vista(o: OrdenTrabajo, perfil: PerfilId) {
    return {
      ...o,
      progreso: progresoOrden(o),
      bloqueos: Object.fromEntries(o.tareas.map((t) => [t.id, bloqueoTarea(o, t)])),
      puedePasarA: transicionesPosibles(o, perfil),
    };
  }

  private validarFases(fases: unknown): Required<FaseEntrada>[] {
    if (!Array.isArray(fases)) throw new BadRequestException('fases debe ser una lista.');
    const ids = new Set<string>();
    return fases.map((f: FaseEntrada) => {
      if (!f || typeof f.id !== 'string' || !f.id.trim() || typeof f.titulo !== 'string' || !f.titulo.trim()) {
        throw new BadRequestException('Cada fase necesita id y título.');
      }
      if (ids.has(f.id)) throw new BadRequestException(`Fase repetida: ${f.id}.`);
      ids.add(f.id);
      const horas = typeof f.horas === 'number' && f.horas > 0 ? f.horas : null;
      return {
        id: f.id.trim(),
        titulo: f.titulo.trim(),
        horas,
        requiere: Array.isArray(f.requiere) ? f.requiere.filter((x) => typeof x === 'string') : [],
        requiereTension: !!f.requiereTension,
      };
    });
  }
}
