import { NextRequest, NextResponse } from "next/server";

export const revalidate = 86400; // 24 ชม.

function extractTitle(html: string): string | null {
  // ลอง <title> tag ก่อน
  const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
  if (titleMatch) {
    const raw = titleMatch[1].trim();
    const m = raw.match(/^(.+?)\s*\|\s*programming\.in\.th\s*$/i);
    if (m) {
      const t = m[1].trim();
      // กรอง generic titles ออก
      if (
        t.toLowerCase() === "tasks" ||
        t.toLowerCase() === "404" ||
        t.toLowerCase() === "programming.in.th"
      ) {
        return null;
      }
      return t;
    }
  }

  // ลอง og:title
  const ogMatch = html.match(/<meta\s+property=["']og:title["']\s+content=["']([^"']+)["']/i);
  if (ogMatch) {
    const raw = ogMatch[1].trim();
    const m = raw.match(/^(.+?)\s*\|\s*programming\.in\.th\s*$/i);
    if (m) {
      const t = m[1].trim();
      if (t.toLowerCase() === "programming.in.th") return null;
      return t;
    }
  }

  return null;
}

async function fetchTaskTitle(id: string): Promise<string | null> {
  try {
    const res = await fetch(`https://programming.in.th/tasks/${id}`, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36",
        Accept: "text/html,application/xhtml+xml",
      },
      next: { revalidate: 86400 },
    });

    if (!res.ok) return null;
    const html = await res.text();
    return extractTitle(html);
  } catch {
    return null;
  }
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const idsParam = searchParams.get("ids");

  if (!idsParam) {
    return NextResponse.json({ error: "missing ids parameter" }, { status: 400 });
  }

  // รับสูงสุด 25 ID ต่อครั้ง
  const ids = idsParam
    .split(",")
    .map((s) => s.trim())
    .filter((s) => /^\d{4}$/.test(s))
    .slice(0, 25);

  if (ids.length === 0) {
    return NextResponse.json({ error: "no valid ids" }, { status: 400 });
  }

  const results = await Promise.all(
    ids.map(async (id) => {
      const title = await fetchTaskTitle(id);
      return { id, title };
    })
  );

  const map: Record<string, { title: string | null }> = {};
  for (const r of results) {
    map[r.id] = { title: r.title };
  }

  return NextResponse.json(
    { tasks: map },
    {
      headers: {
        "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=604800",
      },
    }
  );
}
