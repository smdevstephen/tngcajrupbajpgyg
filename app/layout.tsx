import type { Metadata } from "next";
import { Outfit } from "next/font/google";
import "./globals.css";

const outfit = Outfit({
  subsets: ["latin"],
  variable: "--font-outfit",
});

export const metadata: Metadata = {
  title: "Email Sender Bot",
  description: "Send email, manage SMTP accounts, and edit templates.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body className={`${outfit.variable} min-h-screen bg-ax-canvas font-sans text-ax-ink antialiased`}>
        {children}
      </body>
    </html>
  );
}