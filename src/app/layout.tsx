import type { Metadata } from "next";
import { Silkscreen } from "next/font/google";

const pixel = Silkscreen({
  weight: ["400", "700"],
  subsets: ["latin", "latin-ext"],
  variable: "--font-pixel",
});

export const metadata: Metadata = {
  title: "Quartier Général",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" className={pixel.variable}>
      <body>{children}</body>
    </html>
  );
}
