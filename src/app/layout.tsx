import type { Metadata } from "next";
import { Inter, Geist_Mono } from "next/font/google";
import { Toaster } from "sonner";
import { LaunchSplash } from "@/components/shell/launch-splash";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const mono = Geist_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-geist-mono", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Nirmaan One", template: "%s · Nirmaan One" },
  description: "One lifelong ID for every Nirmaan beneficiary across School Adoption, Skilling and Impact Hiring.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${mono.variable}`}>
      <body>
        <LaunchSplash />
        {children}
        <Toaster
          position="bottom-center"
          toastOptions={{ style: { fontFamily: "var(--font-inter)", borderRadius: 10, border: "none", background: "#181d26", color: "#fff", boxShadow: "0 12px 32px -12px rgba(24,29,38,0.4)" } }}
        />
      </body>
    </html>
  );
}
