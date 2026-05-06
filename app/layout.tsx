import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "programming.in.th Roulette · สุ่มข้อสอบฝึกทักษะ",
  description:
    "เครื่องมือสุ่มโจทย์จาก programming.in.th ทั้ง 814 ข้อ สำหรับฝึกการเขียนโปรแกรมแข่งขัน",
};

export const viewport: Viewport = {
  themeColor: "#050507",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="th">
      <body className="grain min-h-screen overflow-x-hidden">{children}</body>
    </html>
  );
}
