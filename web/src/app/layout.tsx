import type { ReactNode } from "react";
import "./globals.css";

export const metadata = {
  title: "Haunted Office",
  description: "Your .kiro/ is a haunted city.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
