# programming.in.th Roulette 🎲

เว็บสุ่มโจทย์จาก [programming.in.th](https://programming.in.th/) ฝึกการเขียนโปรแกรมแข่งขัน

ดึง **รายชื่อข้อจริง** จากเว็บแบบ realtime — สุ่มได้แต่ข้อที่มีอยู่จริงเท่านั้น (ไม่สุ่มเลขมั่ว)

![Stack](https://img.shields.io/badge/Next.js-14-black) ![TS](https://img.shields.io/badge/TypeScript-5-blue) ![Tailwind](https://img.shields.io/badge/Tailwind-3-38B2AC)

## ✨ ฟีเจอร์

- 🎯 **สุ่ม 1 ข้อ** ต่อครั้ง พร้อม animation ticker
- 📚 **สุ่มชุดข้อสอบ** ปรับจำนวนได้ 2–20 ข้อ
- 🔍 **ค้นหาด้วยชื่อโจทย์หรือรหัส** เช่น "Grading", "0042"
- 🔢 **จำกัดช่วงรหัสข้อ** (optional)
- 🚫 **ไม่สุ่มซ้ำ** กับ 20 ข้อล่าสุด (ปิดได้)
- 📜 ประวัติการสุ่ม 50 ข้อล่าสุด เก็บใน localStorage
- 🌐 **Probe หา task IDs จริง** จาก programming.in.th — ไม่สุ่มเลขที่ไม่มี
- 🎨 Modern dark theme (Fraunces × Manrope × JetBrains Mono)

## 🏗️ สถาปัตยกรรม

```
ครั้งแรกเปิดเว็บ
   ↓
Frontend เรียก /api/task-list?from=0&to=999
   ↓ (ทำซ้ำหลายช่วง)
Server-side probe programming.in.th/tasks/<id> หลายข้อ parallel
   ↓
return list ของ ID ที่มีจริง (cached 7 วันที่ Vercel + localStorage)
   ↓
สุ่มจาก list นี้เท่านั้น

ตอนสุ่มได้ ID:
   ↓
Frontend เรียก /api/task-meta?ids=0001,0042
   ↓
Server fetch หน้า task → parse <title> → return ชื่อโจทย์
   ↓
แสดง "Grading #0001"
```

## 🚀 เริ่มใช้งาน (Local)

```bash
npm install
npm run dev   # http://localhost:3000
```

## ☁️ Deploy ลง Vercel

### วิธีที่ 1: Vercel CLI

```bash
npm i -g vercel
vercel --prod
```

### วิธีที่ 2: ผ่าน Dashboard

1. push ขึ้น GitHub
2. ไปที่ [vercel.com/new](https://vercel.com/new) → import repo
3. กด **Deploy**

> ✅ ไม่ต้องตั้งค่า env variable

## ⏱️ ครั้งแรกใช้เวลานานหน่อย

ครั้งแรกที่เปิดเว็บ จะใช้เวลา ~30-60 วิ ในการ probe หาข้อจริงทั้งหมด
หลังจากนั้น list จะ cache ที่:
- **Vercel Edge** 7 วัน (ทุกคนใช้ร่วมกัน)
- **localStorage ฝั่ง user** 7 วัน

ถ้ามีโจทย์ใหม่บนเว็บ → กดปุ่ม **↻ รีเฟรช list** เพื่อดึงใหม่ได้

## 📂 โครงสร้างไฟล์

```
programming-in-th-randomizer/
├── app/
│   ├── api/
│   │   ├── task-list/route.ts   # Probe หา task IDs จริง
│   │   └── task-meta/route.ts   # Fetch ชื่อโจทย์
│   ├── globals.css
│   ├── layout.tsx
│   └── page.tsx
├── lib/problems.ts
└── package.json
```

## 🛠️ ปรับแต่ง

### เพิ่มช่วงที่ probe

แก้ `lib/problems.ts`:
```ts
export const PROBE_RANGES = [
  [0, 999],
  [1000, 1999],
  [2000, 2999],
  [9000, 9999], // เพิ่มได้ตามที่เว็บมี
];
```

### เปลี่ยน cache duration

- **task-list** (รายชื่อ): `app/api/task-list/route.ts` → `revalidate = 604800` (7 วัน)
- **task-meta** (ชื่อโจทย์): `app/api/task-meta/route.ts` → `revalidate = 86400` (24 ชม.)

## 📝 License

โค้ดเว็บแจกฟรีสำหรับการศึกษา · โจทย์ทั้งหมดเป็นของ programming.in.th
