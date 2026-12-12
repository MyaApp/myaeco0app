import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';

async function arrancar() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  // «Importar Launch» envía el PDF tal cual en el cuerpo.
  app.useBodyParser('raw', { type: 'application/pdf', limit: '20mb' });
  // Detrás del proxy de Render/Docker: IP real del cliente para limitar intentos de login.
  app.set('trust proxy', 1);
  app.setGlobalPrefix('api');
  app.enableCors({ origin: (process.env.WEB_ORIGIN ?? 'http://localhost:3000').split(',').map((o) => o.trim()) });
  const puerto = Number(process.env.PORT ?? 4000);
  await app.listen(puerto);
  console.log(`API Fusión App MYA en http://localhost:${puerto}/api`);
}

arrancar();
