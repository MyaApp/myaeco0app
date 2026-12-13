import { Injectable, Logger } from '@nestjs/common';
import { createSign } from 'node:crypto';
import { readFileSync } from 'node:fs';

export interface ArchivoDrive {
  id: string;
  name: string;
  modifiedTime: string;
  size?: string;
}

interface CuentaServicio {
  client_email: string;
  private_key: string;
}

/**
 * Acceso de solo lectura a la carpeta de Drive donde el Launch guarda los informes.
 * Usa una cuenta de servicio de Google: el taller comparte la carpeta con su correo.
 *   GOOGLE_SERVICE_ACCOUNT_JSON = ruta al JSON de la cuenta (o el JSON en una línea)
 *   LAUNCH_DRIVE_FOLDER_ID      = id de la carpeta (lo que va tras /folders/ en la URL)
 */
@Injectable()
export class DriveService {
  private readonly logger = new Logger('Drive');
  private readonly cuenta: CuentaServicio | null;
  readonly carpeta = process.env.LAUNCH_DRIVE_FOLDER_ID ?? null;
  private token: { valor: string; caduca: number } | null = null;
  // Sustituibles solo para pruebas con un servidor simulado.
  private readonly urlToken = process.env.GOOGLE_TOKEN_URL ?? 'https://oauth2.googleapis.com/token';
  private readonly urlDrive = process.env.GOOGLE_DRIVE_API_URL ?? 'https://www.googleapis.com/drive/v3';

  constructor() {
    this.cuenta = this.leerCuenta();
    if (!this.configurado) this.logger.warn('Drive sin configurar: solo se podrán importar informes a mano.');
  }

  get configurado() {
    return !!this.cuenta && !!this.carpeta;
  }

  private leerCuenta(): CuentaServicio | null {
    const v = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
    if (!v) return null;
    try {
      const json = JSON.parse(v.trim().startsWith('{') ? v : readFileSync(v, 'utf8'));
      return json.client_email && json.private_key ? json : null;
    } catch {
      this.logger.error('GOOGLE_SERVICE_ACCOUNT_JSON no es válido.');
      return null;
    }
  }

  private async accessToken(): Promise<string> {
    if (this.token && this.token.caduca > Date.now() + 60_000) return this.token.valor;
    const ahora = Math.floor(Date.now() / 1000);
    const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const sinFirma = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({
      iss: this.cuenta!.client_email,
      scope: 'https://www.googleapis.com/auth/drive.readonly',
      aud: 'https://oauth2.googleapis.com/token',
      iat: ahora,
      exp: ahora + 3600,
    })}`;
    const firma = createSign('RSA-SHA256').update(sinFirma).sign(this.cuenta!.private_key, 'base64url');
    const r = await fetch(this.urlToken, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${sinFirma}.${firma}` }),
    });
    if (!r.ok) throw new Error(`Google rechazó la cuenta de servicio (${r.status}).`);
    const j = (await r.json()) as { access_token: string; expires_in: number };
    this.token = { valor: j.access_token, caduca: Date.now() + j.expires_in * 1000 };
    return j.access_token;
  }

  /** PDFs de la carpeta modificados después de `desde` (ISO), del más antiguo al más nuevo. */
  async listarPdfs(desde: string | null): Promise<ArchivoDrive[]> {
    const q = [`'${this.carpeta}' in parents`, "mimeType = 'application/pdf'", 'trashed = false'];
    if (desde) q.push(`modifiedTime > '${desde}'`);
    const url = new URL(`${this.urlDrive}/files`);
    url.search = new URLSearchParams({
      q: q.join(' and '),
      fields: 'files(id,name,modifiedTime,size)',
      orderBy: 'modifiedTime',
      pageSize: '100',
      supportsAllDrives: 'true',
      includeItemsFromAllDrives: 'true',
    }).toString();
    const r = await fetch(url, { headers: { authorization: `Bearer ${await this.accessToken()}` } });
    if (!r.ok) throw new Error(`Drive no deja listar la carpeta (${r.status}). ¿Está compartida con la cuenta de servicio?`);
    return ((await r.json()) as { files: ArchivoDrive[] }).files ?? [];
  }

  async descargar(id: string): Promise<Buffer> {
    const r = await fetch(`${this.urlDrive}/files/${encodeURIComponent(id)}?alt=media&supportsAllDrives=true`, {
      headers: { authorization: `Bearer ${await this.accessToken()}` },
    });
    if (!r.ok) throw new Error(`No se pudo descargar el archivo de Drive (${r.status}).`);
    return Buffer.from(await r.arrayBuffer());
  }
}
