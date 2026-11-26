import type { ReactNode } from "react";
import "./globals.css";

export const metadata = {
  title: "Haunted Office",
  description: "Your .kiro/ is a haunted city.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          background: "#1a1024",
          color: "#f3e6ff",
          fontFamily: "system-ui, sans-serif",
        }}
      >
        {children}
      </body>
    </html>
  );
}
