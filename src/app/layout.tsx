import type { Metadata } from "next";
import { Geist_Mono, Google_Sans } from "next/font/google";
import "./globals.css";

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  display: "swap",
});

const googleSans = Google_Sans({
  variable: "--font-google-sans",
  subsets: ["latin"],
  display: "swap",
  weight: "variable",
  style: ["normal", "italic"],
  axes: ["opsz"],
  // Next 16.4.3 lacks Google Sans fallback metrics; keep a standard fallback.
  // This avoids repeated Turbopack warnings while preserving self-hosted Google Sans.
  fallback: ["Arial", "Helvetica", "sans-serif"],
  adjustFontFallback: false,
});

export const metadata: Metadata = {
  title: "SiteCare | Monitoramento de projetos",
  description:
    "Monitore builds, atividade e alertas de segurança dos seus repositórios GitHub.",
  robots: { index: false, follow: false },
};

const themeScript = `
  (function () {
    try {
      const saved = localStorage.getItem("sitecare-theme");
      const system = window.matchMedia("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light";
      document.documentElement.dataset.theme =
        saved === "light" || saved === "dark" ? saved : system;
    } catch {
      document.documentElement.dataset.theme = "light";
    }
  })();
`;

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR" className={`${googleSans.variable} ${geistMono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
