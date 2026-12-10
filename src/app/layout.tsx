import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Easy2Leads – AI-powered IT lead generation", template: "%s · Easy2Leads" },
  description: "An AI sales department that finds companies that need software development, researches them, qualifies leads and prepares outreach for your approval.",
};
export const viewport: Viewport = { themeColor: "#050b1a", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
