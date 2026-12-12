import { Injectable, Logger } from '@nestjs/common';
import { responderDesdeDatos, type DtcContexto } from '@mya/core';

export interface ContextoPregunta {
  vehiculo?: { marca?: string | null; modelo?: string | null; matricula?: string | null; vin?: string | null; km?: number | null };
  sistema?: string | null;
  fase?: string | null;
  dtcs?: DtcContexto[];
}

export interface Respuesta {
  respuesta: string;
  fuente: 'datos' | 'ia' | 'sin_ia';
}

const INSTRUCCIONES = `Eres MYAasistente, el compañero técnico del taller MYA (Aldaia, Valencia). Hablas con un mecánico que tiene las manos ocupadas.
Reglas:
- Responde en español, en 2–4 frases cortas que se puedan leer en voz alta. Sin markdown.
- Separa siempre lo que es DATO (está en el informe o en el contexto que te paso) de lo que es SOSPECHA (hipótesis tuya). Empieza esas frases con «Dato:» o «Sospecha:».
- Nunca inventes valores eléctricos, pares de apriete, referencias OEM, precios ni significados de códigos de fabricante. Si no lo sabes con seguridad, di que hay que mirarlo en la documentación del fabricante (Autodata, ISTA, ElsaWin…) o medirlo.
- Un código es una pista, no una sentencia: recuerda medir antes de cambiar una pieza.
- Seguridad: si se habla de airbag, alta tensión o combustible a presión, recuerda desconectar batería o no abrir circuitos de alta presión.
- No pidas ni repitas datos personales del cliente.`;

/**
 * Preguntas libres al asistente. Primero intenta contestar con los datos del coche (sin IA);
 * si no puede y hay IA configurada, la usa con reglas anti-invención; si no, envía a la documentación.
 *   ASISTENTE_PROVEEDOR = anthropic | gemini
 *   ASISTENTE_API_KEY   = clave del proveedor
 *   ASISTENTE_MODELO    = modelo (obligatorio con gemini; con anthropic, por defecto claude-sonnet-5-5)
 *   ASISTENTE_URL       = opcional, para pasar por un proxy propio
 */
@Injectable()
export class AsistenteService {
  private readonly logger = new Logger('MYAasistente');
  private readonly proveedor = process.env.ASISTENTE_PROVEEDOR as 'anthropic' | 'gemini' | undefined;
  private readonly clave = process.env.ASISTENTE_API_KEY;
  private readonly modelo = process.env.ASISTENTE_MODELO ?? (this.proveedor === 'anthropic' ? 'claude-sonnet-5-5' : undefined);

  get iaConfigurada() {
    return !!this.proveedor && !!this.clave && !!this.modelo;
  }

  async preguntar(texto: string, ctx: ContextoPregunta): Promise<Respuesta> {
    const directa = responderDesdeDatos(texto, ctx.dtcs ?? []);
    if (directa) return { respuesta: directa, fuente: 'datos' };

    if (!this.iaConfigurada) {
      return {
        respuesta:
          'Eso no está en el informe de este coche y la IA del asistente no está conectada. Míralo en la documentación del fabricante o pregunta al jefe de taller.',
        fuente: 'sin_ia',
      };
    }
    try {
      const contexto = this.describir(ctx);
      const respuesta = this.proveedor === 'anthropic' ? await this.anthropic(texto, contexto) : await this.gemini(texto, contexto);
      return { respuesta: respuesta.trim() || 'No tengo una respuesta fiable. Míralo en la documentación del fabricante.', fuente: 'ia' };
    } catch (e) {
      this.logger.error(`La IA no responde: ${(e as Error).message}`);
      return { respuesta: 'Ahora mismo no puedo consultar la IA. Sigue con la plantilla a mano y vuelve a preguntar en un momento.', fuente: 'sin_ia' };
    }
  }

  private describir(ctx: ContextoPregunta): string {
    const v = ctx.vehiculo ?? {};
    const lineas = [
      `Vehículo: ${[v.marca, v.modelo].filter(Boolean).join(' ') || 'sin identificar'}${v.km ? `, ${v.km} km` : ''}.`,
      ctx.sistema ? `Sistema en pantalla: ${ctx.sistema}. Fase del plan: ${ctx.fase ?? 'comprobar'}.` : '',
      ctx.dtcs?.length
        ? `DTC del informe Launch (dato):\n${ctx.dtcs
            .slice(0, 60)
            .map((d) => `- ${d.codigo}${d.ecu ? ` [${d.ecu}]` : ''}: ${d.descripcion}${d.estadoLiteral ? ` (${d.estadoLiteral})` : ''}`)
            .join('\n')}`
        : 'No hay DTC cargados.',
    ];
    return lineas.filter(Boolean).join('\n');
  }

  private async conTiempo(url: string, init: RequestInit) {
    const r = await fetch(url, { ...init, signal: AbortSignal.timeout(20_000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.json();
  }

  private async anthropic(pregunta: string, contexto: string): Promise<string> {
    const j = (await this.conTiempo(process.env.ASISTENTE_URL ?? 'https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': this.clave!, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({
        model: this.modelo,
        max_tokens: 400,
        system: INSTRUCCIONES,
        messages: [{ role: 'user', content: `${contexto}\n\nPregunta del técnico: ${pregunta}` }],
      }),
    })) as { content?: { type: string; text?: string }[] };
    return (j.content ?? []).filter((c) => c.type === 'text').map((c) => c.text).join(' ');
  }

  private async gemini(pregunta: string, contexto: string): Promise<string> {
    const base = process.env.ASISTENTE_URL ?? `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(this.modelo!)}:generateContent`;
    const j = (await this.conTiempo(base, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': this.clave! },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: INSTRUCCIONES }] },
        contents: [{ role: 'user', parts: [{ text: `${contexto}\n\nPregunta del técnico: ${pregunta}` }] }],
        generationConfig: { maxOutputTokens: 400, temperature: 0.2 },
      }),
    })) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
    return (j.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? '').join(' ');
  }
}
