import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ESME Forge",
  description: "Atelier de conception pédagogique d'ESME Executive Education",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fr" className="h-full antialiased">
      <body className="min-h-full">{children}</body>
    </html>
  );
}
