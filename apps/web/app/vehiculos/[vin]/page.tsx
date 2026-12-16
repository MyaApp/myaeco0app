import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  REGLAS,
  aCentimos,
  comprobarVerificacion,
  evaluarSalud,
  formatearEuros,
  multiplicar,
} from '@mya/core';
import { CASOS, casoPorVin, type NodoCascada } from '@/components/casos';
import { PanelTaller } from '@/components/PanelTaller';

export function generateStaticParams() {
  return CASOS.map((c) => ({ vin: c.vehiculo.vin }));
}

const ESTADO_TEXTO = { activo: 'Activo', intermitente: 'Intermitente', historico: 'Histórico', sin_estado: 'Sin estado' } as const;

function Nodo({ n, tipo }: { n: NodoCascada; tipo: string }) {
  return (
    <a href={`#fase-${n.fase}`} className={`nodo ${tipo}`}>
      <span className="etiqueta">{n.fase}</span>
      <h3>{n.nombre}</h3>
      <p className="det">{n.detalle}</p>
      <p className="ubi">{n.ubicacion}</p>
      {n.dtcs.length > 0 && <div>{n.dtcs.slice(0, 8).map((c) => <span key={c} className="chip">{c}</span>)}{n.dtcs.length > 8 && <span className="chip">+{n.dtcs.length - 8}</span>}</div>}
    </a>
  );
}

export default async function FichaVehiculo({ params }: { params: Promise<{ vin: string }> }) {
  const { vin } = await params;
  const c = casoPorVin(vin);
  if (!c) notFound();
  const v = c.vehiculo;

  const salud = evaluarSalud({ dtcs: c.dtcs });
  const verif = comprobarVerificacion({ vin: v.vin, fotos: c.fotos, informeLaunchPre: c.informePre, informeLaunchPost: c.informePost });
  const cuenta = (e: string) => c.dtcs.filter((d) => d.estado === e).length;

  const baseCent = c.presupuesto.lineas.reduce((s, l) => s + aCentimos(l.importeEur), 0);
  const ivaCent = multiplicar(baseCent, REGLAS.moneda.iva);
  const totalCent = baseCent + ivaCent;

  const porSistema = REGLAS.jerarquia_sistemas
    .map((s) => ({ sistema: s, dtcs: c.dtcs.filter((d) => d.sistema === s) }))
    .filter((g) => g.dtcs.length > 0);

  const fecha = c.informePre ? new Date(c.informePre.fecha).toLocaleDateString('es-ES') : '—';

  return (
    <main className="contenido">
      <Link href="/vehiculos" className="etiqueta">← Vehículos</Link>
      <h1>{v.marca} {v.modelo}</h1>
      <p className="subtitulo">{v.matricula} · {v.motor}</p>
      <ul className="lista-mya">
        <li>VIN <span className="dato-mono">{v.vin}</span></li>
        <li>
          Kilometraje <span className="dato-mono">{v.km.toLocaleString('es-ES')} km</span>{' '}
          {v.unidadInforme === 'millas' && <span className="nota-ambar">· informe en millas ({v.kmInforme.toLocaleString('es-ES')} mi)</span>}
        </li>
        <li>Diagnosis {c.informePre?.equipo} · {fecha}</li>
      </ul>
      <Link href={`/tecnico/${v.vin}`} className="boton" style={{ display: 'inline-block', marginTop: '0.8rem' }}>Abrir plantilla del técnico</Link>
      <div className="barra-verde" />

      {/* Estado de un vistazo */}
      <div className="rejilla">
        <div className="tarjeta">
          <span className="etiqueta">Salud · prioridad {salud.prioridadRevision}</span>
          <div className="marcador ambar" style={{ fontSize: '2.2rem' }}>{salud.healthScore ?? 'N/D'}</div>
          {salud.motivo && <p>{salud.motivo}</p>}
          {salud.safetyFlags.length > 0 && (
            <ul className="lista-mya">{salud.safetyFlags.map((f) => <li key={f}><span className="rojo">{f}</span></li>)}</ul>
          )}
          <p className="nota-ambar">Valor de origen del informe: {c.saludDocumentada.valor}/100 (método anterior, no validado).</p>
        </div>
        <div className="tarjeta">
          <span className="etiqueta">{c.dtcs.length} DTC</span>
          <ul className="lista-mya">
            <li><span className="rojo">{cuenta('activo')}</span> activos</li>
            <li>{cuenta('historico')} históricos</li>
            <li><span className="ambar">{cuenta('sin_estado')}</span> sin estado en el informe</li>
          </ul>
        </div>
        <div className="tarjeta">
          <span className={`etiqueta ${verif.verificado ? 'activa' : ''}`}>{verif.verificado ? 'Verificado' : 'No verificado'}</span>
          <ul className="lista-mya">{verif.faltan.map((f) => <li key={f}>{f}</li>)}</ul>
        </div>
      </div>

      {/* Causa raíz y componentes a comprobar */}
      <section className="seccion">
        <h2>Causa raíz y efecto en cascada</h2>
        <p className="subtitulo">{c.causaRaiz}</p>
        <div className="puerta"><strong>REGLA DE ORO:</strong> {c.reglaDeOro}</div>
        <div className="cascada" aria-label="Mapa de la avería, del origen a los componentes afectados">
          <div className="cascada-fila"><Nodo n={c.cascada.origen} tipo="origen" /></div>
          <div className="flecha" aria-hidden>↓</div>
          <div className="cascada-fila">{c.cascada.via.map((n) => <Nodo key={n.nombre} n={n} tipo="via" />)}</div>
          <div className="flecha" aria-hidden>↓</div>
          <div className="cascada-fila">{c.cascada.afectados.map((n) => <Nodo key={n.nombre} n={n} tipo="" />)}</div>
          <h3 style={{ fontSize: '1rem', marginTop: '0.6rem', color: 'var(--mya-apagado)' }}>Averías independientes</h3>
          <div className="cascada-fila">{c.cascada.independientes.map((n) => <Nodo key={n.nombre} n={n} tipo="independiente" />)}</div>
        </div>
      </section>

      {/* Plan del técnico */}
      <section className="seccion">
        <h2>Plan de taller</h2>
        <p className="subtitulo">Marca cada fase al terminarla. Las puertas no dejan saltarse el orden.</p>
        <PanelTaller vin={v.vin} fases={c.fases} />
      </section>

      {/* DTC por sistema */}
      <section className="seccion">
        <h2>DTC por sistema</h2>
        <p className="subtitulo">Ordenados por la jerarquía v3.2 · el sistema es una propuesta hasta que el técnico lo confirme</p>
        {porSistema.map((g) => (
          <div key={g.sistema} className="tarjeta" style={{ marginBottom: '0.8rem' }}>
            <h3>{g.sistema} <span className="etiqueta">{g.dtcs.length}</span></h3>
            <table className="tabla">
              <thead><tr><th>Código</th><th>ECU</th><th>Descripción</th><th>Estado</th></tr></thead>
              <tbody>
                {g.dtcs.map((d) => (
                  <tr key={d.codigo}>
                    <td className="mono">{d.codigo}</td>
                    <td className="mono">{d.ecu ?? <span className="ambar">[PENDIENTE]</span>}</td>
                    <td>{d.descripcion}{!d.sistemaConfirmado && <span className="chip">propuesto</span>}</td>
                    <td><span className={`chip ${d.estado}`}>{d.estadoLiteral ?? ESTADO_TEXTO[d.estado]}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </section>

      {/* Presupuesto */}
      <section className="seccion">
        <h2>Presupuesto</h2>
        <p className="subtitulo">{c.presupuesto.fuente} · estimación documentada del expediente, no vinculante</p>
        <div className="tarjeta">
          <table className="tabla">
            <thead><tr><th>Tarea</th><th>Trabajo</th><th className="num">Horas</th><th className="num">Importe</th></tr></thead>
            <tbody>
              {c.presupuesto.lineas.map((l) => (
                <tr key={l.tarea}>
                  <td className="mono">{l.tarea}</td>
                  <td>{l.descripcion}</td>
                  <td className="num">{String(l.horas).replace('.', ',')}</td>
                  <td className="num">{formatearEuros(aCentimos(l.importeEur))}</td>
                </tr>
              ))}
              <tr><td colSpan={3}>Base imponible</td><td className="num">{formatearEuros(baseCent)}</td></tr>
              <tr><td colSpan={3}>IVA {REGLAS.moneda.iva * 100} %</td><td className="num">{formatearEuros(ivaCent)}</td></tr>
              <tr><td colSpan={3}><strong>Total</strong></td><td className="num total">{formatearEuros(totalCent)}</td></tr>
            </tbody>
          </table>
          {c.presupuesto.otrosImportes.map((o) => {
            const dif = aCentimos(o.totalConIvaEur) - totalCent;
            return dif !== 0 ? (
              <div key={o.origen} className="aviso">
                {o.origen}: {formatearEuros(aCentimos(o.totalConIvaEur))} con IVA · diferencia de {formatearEuros(Math.abs(dif))}. Hay que conciliar antes de enviar al cliente.
              </div>
            ) : null;
          })}
          <h3 style={{ marginTop: '1rem', fontSize: '1rem' }}>Advertencias transparentes</h3>
          <ul className="lista-mya">{REGLAS.advertencias_transparentes.map((t) => <li key={t}>{t}</li>)}</ul>
        </div>
      </section>

      {/* Otras lecturas */}
      {c.lecturasAdicionales.map((l) => (
        <section key={l.fecha} className="seccion">
          <h2>Otra lectura · {new Date(l.fecha).toLocaleDateString('es-ES')}</h2>
          <p className="subtitulo">{l.herramienta}</p>
          <div className="aviso"><strong>{l.estado}.</strong> {l.nota} VIN leído <span className="mono">{l.vinLeido}</span> · VIN en la ECU <span className="mono">{l.vinEcu}</span>.</div>
          <div className="rejilla" style={{ marginTop: '0.8rem' }}>
            <div className="tarjeta">
              <h3>DTC</h3>
              <table className="tabla"><tbody>
                {l.dtcs.map((d) => (
                  <tr key={d.codigo}><td className="mono">{d.codigo}</td><td>{d.descripcion}{d.estadoLiteral && <span className="chip">{d.estadoLiteral}</span>}</td></tr>
                ))}
              </tbody></table>
            </div>
            <div className="tarjeta">
              <h3>Parámetros (motor parado)</h3>
              <table className="tabla"><tbody>
                {l.parametros.map((p) => <tr key={p.nombre}><td>{p.nombre}</td><td className="num">{p.valor}</td></tr>)}
              </tbody></table>
            </div>
          </div>
        </section>
      ))}

      {/* Equipos añadidos */}
      {c.modificaciones.length > 0 && (
        <section className="seccion">
          <h2>Equipos añadidos al coche</h2>
          <p className="subtitulo">Se analizan aparte de los DTC del motor</p>
          <div className="rejilla">
            {c.modificaciones.map((m) => (
              <div key={m.equipo} className="tarjeta">
                <h3>{m.equipo}</h3>
                <p>{m.detalle}</p>
                <p className="nota-ambar" style={{ marginTop: '0.4rem' }}>{m.estado}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Pendientes */}
      <section className="seccion">
        <h2>Pendientes del expediente</h2>
        <p className="subtitulo">Datos que faltan o no cuadran: no se rellenan con suposiciones</p>
        <ul className="lista-mya">{c.pendientes.map((p) => <li key={p}>{p}</li>)}</ul>
        <p style={{ color: 'var(--mya-apagado)', fontSize: '0.85rem', marginTop: '1rem' }}>Fuentes: {c.fuentes.join(' · ')}</p>
      </section>
    </main>
  );
}
