/**
 * Aritmética monetaria exacta en céntimos (enteros) con redondeo half-up.
 * Evita los errores de coma flotante de JavaScript (0,1 + 0,2 ≠ 0,3).
 */

const ESCALA = 6; // decimales de precisión para factores (horas, porcentajes)

/** Convierte un número decimal a entero escalado sin pasar por flotantes. */
function aEscalado(valor: number, escala = ESCALA): bigint {
  if (!Number.isFinite(valor)) throw new Error(`Valor no numérico: ${valor}`);
  const negativo = valor < 0;
  const [entero, frac = ''] = Math.abs(valor).toFixed(escala).split('.');
  const res = BigInt(entero + frac.padEnd(escala, '0').slice(0, escala));
  return negativo ? -res : res;
}

/** División entera con redondeo half-up (alejado de cero en el .5). */
function dividirHalfUp(a: bigint, b: bigint): bigint {
  const negativo = (a < 0n) !== (b < 0n);
  const absA = a < 0n ? -a : a;
  const absB = b < 0n ? -b : b;
  const q = (absA * 2n + absB) / (absB * 2n);
  return negativo ? -q : q;
}

/** Euros (número) → céntimos (entero), half-up. */
export function aCentimos(euros: number): number {
  return Number(dividirHalfUp(aEscalado(euros), 10n ** BigInt(ESCALA - 2)));
}

/** Multiplica céntimos por un factor decimal (horas, 1,30, 0,21…) con half-up. */
export function multiplicar(centimos: number, factor: number): number {
  if (!Number.isInteger(centimos)) throw new Error('Los céntimos deben ser enteros');
  return Number(dividirHalfUp(BigInt(centimos) * aEscalado(factor), 10n ** BigInt(ESCALA)));
}

/** Formato español con separador de miles siempre: 1.141,03 € */
export function formatearEuros(centimos: number): string {
  const negativo = centimos < 0;
  const abs = Math.abs(Math.round(centimos));
  const entero = Math.floor(abs / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const dec = (abs % 100).toString().padStart(2, '0');
  return `${negativo ? '-' : ''}${entero},${dec} €`;
}
