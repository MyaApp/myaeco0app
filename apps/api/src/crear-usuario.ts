/**
 * Alta de usuarios desde la terminal (necesita DATABASE_URL):
 *   npm run usuario:crear -w @mya/api -- correo@ejemplo.es "Nombre" jefe
 * La contraseña se pide por teclado (o en la variable NUEVA_CLAVE); nunca como argumento.
 */
import 'reflect-metadata';
import { createInterface } from 'node:readline/promises';
import { PERFILES, esPerfil } from '@mya/core';
import { BaseDatosService } from './base-datos/base-datos.service.js';
import { UsuariosRepositorio } from './sesion/usuarios.repositorio.js';

async function principal() {
  const [email, nombre, perfil] = process.argv.slice(2);
  if (!email || !nombre || !esPerfil(perfil)) {
    console.error(`Uso: usuario:crear <correo> "<nombre>" <perfil>\nPerfiles: ${Object.keys(PERFILES).join(', ')}`);
    process.exit(1);
  }
  if (!process.env.DATABASE_URL) {
    console.error('Falta DATABASE_URL: sin base de datos los usuarios no se guardan.');
    process.exit(1);
  }
  let clave = process.env.NUEVA_CLAVE;
  if (!clave) {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    clave = await rl.question('Contraseña (mín. 10 caracteres): ');
    rl.close();
  }
  const db = new BaseDatosService();
  try {
    const u = await new UsuariosRepositorio(db).crear({ email, nombre, perfil, clave });
    console.log(`Usuario creado: ${u.email} · ${PERFILES[u.perfil].nombre}`);
  } finally {
    await db.onModuleDestroy();
  }
}

principal().catch((e) => {
  console.error((e as Error).message);
  process.exit(1);
});
