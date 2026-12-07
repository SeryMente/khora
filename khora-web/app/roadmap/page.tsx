import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export default function RoadmapPage() {
  return (
    <main className="bg-cora-bg min-h-screen flex flex-col">
      <header className="flex items-center gap-4 border-b border-cora-silver/20 p-6">
        <Link href="/" aria-label="Inicio" className="p-2 rounded-full hover:bg-cora-surface"><ArrowLeft className="w-5 h-5" /></Link>
        <h1 className="font-semibold text-cora-text">Roadmap</h1>
      </header>
      <section className="max-w-2xl p-6">
        <h2 className="text-lg font-medium text-cora-text">Gestión por expedientes OCP</h2>
        <p className="mt-3 text-cora-silver">El tablero anterior está retirado. El estado de los trabajos se consulta en sus expedientes OCP. Esta pantalla no replica ni presenta datos de un proveedor externo.</p>
      </section>
    </main>
  );
}
