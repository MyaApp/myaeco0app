'use client';

import { useMemo, useState } from 'react';
import { REGLAS, calcularPresupuesto, formatearEuros, type Gama, type LineaManoObra, type LineaPieza } from '@mya/core';

const tarifas = [REGLAS.mano_de_obra.tarifa_vigente_eur_h, ...REGLAS.mano_de_obra.tarifas_no_vigentes_eur_h];

export default function PresupuestoPage() {
  const [mo, setMo] = useState<LineaManoObra[]>([{ descripcion: 'Diagnosis', horas: 1 }]);
  const [piezas, setPiezas] = useState<LineaPieza[]>([]);

  const p = useMemo(() => calcularPresupuesto({ manoObra: mo, piezas }), [mo, piezas]);

  return (
    <main className="contenido">
      <h1>Presupuesto</h1>
      <p className="subtitulo">
        Mano de obra {REGLAS.mano_de_obra.tarifa_vigente_eur_h} €/h · piezas a coste + {REGLAS.moneda.margen_piezas * 100} % · IVA{' '}
        {REGLAS.moneda.iva * 100} % · tarifas {REGLAS.tarifas_config.version} ({REGLAS.tarifas_config.estado === 'aprobada' ? 'aprobadas' : 'pendientes de aprobación'})
      </p>
      <div className="barra-verde" />

      <section className="tarjeta" style={{ marginBottom: '1rem' }}>
        <h3>Mano de obra</h3>
        {mo.map((l, i) => (
          <div className="fila" key={i}>
            <div style={{ gridColumn: 'span 2' }}>
              <label>Trabajo</label>
              <input value={l.descripcion} onChange={(e) => setMo(mo.map((x, j) => (j === i ? { ...x, descripcion: e.target.value } : x)))} />
            </div>
            <div>
              <label>Horas</label>
              <input type="number" min={0} step={0.1} value={l.horas} onChange={(e) => setMo(mo.map((x, j) => (j === i ? { ...x, horas: Number(e.target.value) } : x)))} />
            </div>
            <div>
              <label>€/h</label>
              <select
                value={l.tarifaEurHora ?? tarifas[0]}
                onChange={(e) => setMo(mo.map((x, j) => (j === i ? { ...x, tarifaEurHora: Number(e.target.value) } : x)))}
              >
                {tarifas.map((t) => (
                  <option key={t} value={t}>{t} €/h{t !== tarifas[0] ? ' (no vigente)' : ''}</option>
                ))}
              </select>
            </div>
            <button className="boton-quitar" onClick={() => setMo(mo.filter((_, j) => j !== i))}>Quitar</button>
          </div>
        ))}
        <button className="boton secundario" onClick={() => setMo([...mo, { descripcion: '', horas: 1 }])}>+ Añadir trabajo</button>
      </section>

      <section className="tarjeta" style={{ marginBottom: '1rem' }}>
        <h3>Piezas</h3>
        {piezas.map((pz, i) => {
          const set = (c: Partial<LineaPieza>) => setPiezas(piezas.map((x, j) => (j === i ? { ...x, ...c } : x)));
          return (
            <div className="fila" key={i}>
              <div><label>Pieza</label><input value={pz.descripcion} onChange={(e) => set({ descripcion: e.target.value })} /></div>
              <div>
                <label>Sistema</label>
                <select value={pz.sistema} onChange={(e) => set({ sistema: e.target.value })}>
                  {REGLAS.jerarquia_sistemas.map((s) => <option key={s}>{s}</option>)}
                </select>
              </div>
              <div>
                <label>Gama</label>
                <select value={pz.gama} onChange={(e) => set({ gama: e.target.value as Gama })}>
                  <option value="eco">Eco-Friendly</option>
                  <option value="standard">Standard</option>
                  <option value="premium">Premium</option>
                </select>
              </div>
              <div><label>Cant.</label><input type="number" min={1} value={pz.cantidad} onChange={(e) => set({ cantidad: Number(e.target.value) })} /></div>
              <div>
                <label>Coste proveedor €</label>
                <input
                  type="number" min={0} step={0.01} placeholder="a consultar"
                  value={pz.costeUnitarioEur ?? ''}
                  onChange={(e) => set({ costeUnitarioEur: e.target.value === '' ? undefined : Number(e.target.value) })}
                />
              </div>
              <button className="boton-quitar" onClick={() => setPiezas(piezas.filter((_, j) => j !== i))}>Quitar</button>
            </div>
          );
        })}
        <button className="boton secundario" onClick={() => setPiezas([...piezas, { descripcion: '', sistema: 'Admisión', gama: 'standard', cantidad: 1 }])}>
          + Añadir pieza
        </button>
      </section>

      <section className="tarjeta" aria-live="polite">
        {p.avisos.map((a, i) => (
          <div key={i} className={`aviso ${a.nivel === 'error' ? 'error' : ''}`}>{a.mensaje}</div>
        ))}
        <table className="tabla" style={{ marginTop: '0.6rem' }}>
          <tbody>
            <tr><td>Base imponible</td><td className="num">{formatearEuros(p.baseImponibleCent)}</td></tr>
            <tr><td>IVA {REGLAS.moneda.iva * 100} %</td><td className="num">{formatearEuros(p.ivaCent)}</td></tr>
            <tr>
              <td><strong>Total{p.vinculante ? '' : ' · estimación no vinculante'}{p.totalProvisional ? ' (provisional)' : ''}</strong></td>
              <td className="num total">{formatearEuros(p.totalCent)}</td>
            </tr>
          </tbody>
        </table>
        <p className="nota-ambar">
          {p.vinculante ? 'Presupuesto firme' : 'Estimación orientativa'} · validez mínima {p.validezDiasHabiles} días hábiles (RD 1457/1986, art. 14).
        </p>
        <h3 style={{ marginTop: '1.2rem', fontSize: '1rem' }}>Advertencias transparentes</h3>
        <ul className="lista-mya">{p.advertenciasTransparentes.map((t) => <li key={t}>{t}</li>)}</ul>
      </section>
    </main>
  );
}
