import type { Metadata } from "next";
import { headers } from "next/headers";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const requestHeaders = await headers();
  const host = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host") ?? "localhost:3000";
  const protocol = requestHeaders.get("x-forwarded-proto") ?? (host.includes("localhost") ? "http" : "https");
  const origin = `${protocol}://${host}`;
  return {
    title: "Indra Traders Vehicle Price Desk",
    description: "Fast, accurate vehicle price lookup for the Indra Traders team.",
    icons: { icon: "/indra-logo.png", shortcut: "/indra-logo.png", apple: "/indra-logo.png" },
    openGraph: { title: "Indra Traders Vehicle Price Desk", description: "Fast. Accurate. Always current.", images: [`${origin}/og.png`] },
    twitter: { card: "summary_large_image", title: "Indra Traders Vehicle Price Desk", description: "Fast. Accurate. Always current.", images: [`${origin}/og.png`] },
  };
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
