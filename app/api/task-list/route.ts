import { NextRequest, NextResponse } from "next/server";

// Cache 7 วัน — รายการ task ID เปลี่ยนน้อยมาก (จะมีโจทย์ใหม่นานๆ ครั้ง)
export const revalidate = 604800;
export const maxDuration = 60; // Vercel: เผื่อเวลา probe นาน

const BASE = "https://programming.in.th/tasks";

// Probe หนึ่ง ID ว่ามีจริงหรือเปล่า โดย fetch HEAD
async function checkTaskExists(id: string): Promise<boolean> {
  try {
    const res = await fetch(`${BASE}/${id}`, {
      method: "GET", // ใช้ GET เพราะ Next.js export ไม่รองรับ HEAD บางที
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36",
      },
      next: { revalidate: 604800 },
    });

    if (!res.ok) return false;

    // เช็คใน HTML ว่ามี title ที่ไม่ใช่ default หรือไม่
    // ถ้าไม่มีโจทย์จริง title จะเป็น "programming.in.th" หรือ generic
    const html = await res.text();
    const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
    if (!titleMatch) return false;

    const title = titleMatch[1].trim();
    // ถ้า title เป็นชื่อ task จริงจะมี format "ชื่อโจทย์ | programming.in.th"
    // ถ้าหน้า 404 หรือไม่มีข้อ จะเป็น generic
    if (
      title.toLowerCase() === "programming.in.th" ||
      title.toLowerCase() === "tasks | programming.in.th" ||
      title.toLowerCase() === "404 | programming.in.th" ||
      !title.includes("|")
    ) {
      return false;
    }

    return true;
  } catch {
    return false;
  }
}

// Probe เป็น batch ขนาน 20 IDs
async function probeBatch(ids: string[]): Promise<string[]> {
  const results = await Promise.all(
    ids.map(async (id) => ({ id, exists: await checkTaskExists(id) }))
  );
  return results.filter((r) => r.exists).map((r) => r.id);
}

// แบ่ง array เป็น chunks ขนาด n
function chunk<T>(arr: T[], n: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n));
  return out;
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);

  // รับ range: ?from=0&to=999 (default 0-999)
  const from = Math.max(0, Number(searchParams.get("from") ?? 0));
  const to = Math.min(9999, Number(searchParams.get("to") ?? 999));

  if (from > to) {
    return NextResponse.json({ error: "from > to" }, { status: 400 });
  }

  // สร้างรายการ ID ที่จะ probe
  const candidates: string[] = [];
  for (let i = from; i <= to; i++) {
    candidates.push(String(i).padStart(4, "0"));
  }

  // Probe เป็น batch ขนาด 20 (parallel)
  const validIds: string[] = [];
  const batches = chunk(candidates, 20);
  for (const batch of batches) {
    const found = await probeBatch(batch);
    validIds.push(...found);
  }

  return NextResponse.json(
    {
      from: String(from).padStart(4, "0"),
      to: String(to).padStart(4, "0"),
      count: validIds.length,
      ids: validIds,
    },
    {
      headers: {
        "Cache-Control": "public, s-maxage=604800, stale-while-revalidate=2592000",
      },
    }
  );
}
