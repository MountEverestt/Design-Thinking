# programming.in.th Roulette 🎲

เว็บสุ่มโจทย์จาก [programming.in.th](https://programming.in.th/) สำหรับฝึกการเขียนโปรแกรม

สุ่มจาก **โจทย์ 50 ข้อแรก** (#0000–#0049) — โหลดชื่อโจทย์จริงจากเว็บอัตโนมัติ

![Stack](https://img.shields.io/badge/Next.js-14-black) ![TS](https://img.shields.io/badge/TypeScript-5-blue) ![Tailwind](https://img.shields.io/badge/Tailwind-3-38B2AC)

## ✨ ฟีเจอร์

- 🎯 **สุ่ม 1 ข้อ** ต่อครั้ง พร้อม animation ticker
- 📚 **สุ่มชุดข้อสอบ** ปรับจำนวนได้ 2–20 ข้อ
- 🔍 **ค้นหาด้วยชื่อโจทย์หรือรหัส** (เช่น "Grading", "0042")
- 🚫 **ไม่สุ่มซ้ำ** กับ 20 ข้อล่าสุด
- 📜 ประวัติการสุ่ม 50 ข้อล่าสุด เก็บใน localStorage
- 🌐 **ดึงชื่อโจทย์จริงจาก programming.in.th** — โหลดทั้งหมด 50 ข้อในครั้งเดียว
- 🎨 Modern dark theme (Fraunces × Manrope × JetBrains Mono)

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

## 📂 โครงสร้างไฟล์

```
programming-in-th-randomizer/
├── app/
│   ├── api/task-meta/route.ts   # Fetch ชื่อโจทย์จาก programming.in.th
│   ├── globals.css
│   ├── layout.tsx
│   └── page.tsx                 # Main UI
├── lib/problems.ts              # Task IDs (0000-0049)
└── package.json
```

## 🛠️ ปรับแต่ง

### เปลี่ยนจำนวนข้อที่สุ่มได้

แก้ `lib/problems.ts`:
```ts
export const TOTAL_TASKS = 50;  // เปลี่ยนเป็นจำนวนที่ต้องการ
```

### เปลี่ยน cache duration ของชื่อโจทย์

แก้ `app/api/task-meta/route.ts`:
```ts
export const revalidate = 86400;  // วินาที (default = 24 ชม.)
```

## 📝 License

โค้ดเว็บแจกฟรีสำหรับการศึกษา · โจทย์ทั้งหมดเป็นของ programming.in.th
