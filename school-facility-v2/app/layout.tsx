import type { Metadata } from "next";
import "@fontsource/sarabun/400.css";
import "@fontsource/sarabun/600.css";
import "@fontsource/sarabun/700.css";
import "./globals.css";
export const metadata: Metadata = {
  title: "ระบบอาคารสถานที่ | อนุบาลเคหะบางพลี",
  description: "แจ้งซ่อมและขอเตรียมสถานที่",
  robots: { index: false, follow: false },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="th">
      <body>{children}</body>
    </html>
  );
}
