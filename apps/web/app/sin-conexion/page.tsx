export const metadata = { title: 'Sin conexión · Fusión App MYA' };

export default function SinConexion() {
  return (
    <main className="contenido">
      <h1>Sin conexión</h1>
      <div className="barra-verde" />
      <p>
        No hay conexión con el servidor. Los datos del taller se consultan siempre en vivo, así que vuelve a intentarlo
        cuando tengas red.
      </p>
    </main>
  );
}
