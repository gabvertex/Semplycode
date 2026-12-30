import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Guida d’uso",
  description:
    "Come usare Semplycode: analizzare codice nella chat, caricare file, ZIP e GitHub, leggere il report, applicare i fix, il cassetto delle note, l’estensione Chrome, piani e crediti.",
  alternates: { canonical: "/docs" },
};

export default function DocsLayout({ children }: { children: React.ReactNode }) {
  // .dark già nell'HTML: la guida è sempre scura, senza lampo bianco al caricamento.
  return <div className="dark bg-page text-ink">{children}</div>;
}
