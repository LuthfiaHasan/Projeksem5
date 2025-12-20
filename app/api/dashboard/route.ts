// app/api/dashboard/route.ts
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";

/**
 * GET /api/dashboard?tipe=harian|mingguan|bulanan&tanggal=YYYY-MM-DD
 *
 * - tipe (optional, default: harian)
 * - tanggal (optional, default: today server-local) — interpreted as calendar date for filter
 *
 * Response:
 * {
 *   start: "YYYY-MM-DD",
 *   end: "YYYY-MM-DD",
 *   salesTotal: number,
 *   modalTotal: number,
 *   profitTotal: number,
 *   transactionCount: number,
 *   chart: { label: string, value: number }[]   // labels depend on tipe
 * }
 */

function pad(n: number) {
  return String(n).padStart(2, "0");
}
function isoDateOnly(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// compute start/end date (server-local) from tipe + tanggal
function computeRange(tipe: string, tanggalParam?: string) {
  // parse tanggalParam or use today
  let base: Date;
  if (tanggalParam && /^\d{4}-\d{2}-\d{2}$/.test(tanggalParam)) {
    const [y, m, d] = tanggalParam.split("-").map(Number);
    base = new Date(y, m - 1, d, 0, 0, 0, 0);
  } else {
    const now = new Date();
    base = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  }

  if (tipe === "mingguan") {
    // start = Sunday of that week (consistent with existing code). If you prefer Monday, adjust.
    const start = new Date(base);
    start.setDate(base.getDate() - base.getDay()); // Sunday
    start.setHours(0, 0, 0, 0);
    const end = new Date(start);
    end.setDate(start.getDate() + 6);
    end.setHours(23, 59, 59, 999);
    return { start, end };
  }

  if (tipe === "bulanan") {
    const year = base.getFullYear();
    const month = base.getMonth();
    const start = new Date(year, month, 1, 0, 0, 0, 0);
    const end = new Date(year, month + 1, 0, 23, 59, 59, 999); // last day of month
    return { start, end };
  }

  // default harian
  const start = new Date(base.getFullYear(), base.getMonth(), base.getDate(), 0, 0, 0, 0);
  const end = new Date(base.getFullYear(), base.getMonth(), base.getDate(), 23, 59, 59, 999);
  return { start, end };
}

// build chart skeleton according to tipe+range
function buildChartSkeleton(tipe: string, start: Date, end: Date) {
  const skeleton: { label: string; key: string }[] = [];

  if (tipe === "harian") {
    // 24 hours labels 00:00..23:00, key = hour number as string
    for (let h = 0; h < 24; h++) {
      const label = `${pad(h)}:00`;
      skeleton.push({ label, key: String(h) });
    }
    return skeleton;
  }

  // for mingguan and bulanan -> per-day buckets YYYY-MM-DD
  const cur = new Date(start);
  while (cur <= end) {
    const key = isoDateOnly(cur);
    const labelParts = key.split("-");
    let label = `${labelParts[2]}/${labelParts[1]}`; // DD/MM
    skeleton.push({ label, key });
    cur.setDate(cur.getDate() + 1);
  }
  return skeleton;
}

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const tipeParam = (url.searchParams.get("tipe") || "harian").toLowerCase();
    if (!["harian", "mingguan", "bulanan"].includes(tipeParam)) {
      return NextResponse.json({ error: "Tipe harus salah satu dari: harian, mingguan, bulanan" }, { status: 400 });
    }
    const tanggalParam = url.searchParams.get("tanggal") ?? undefined;

    // compute range (server-local)
    const { start, end } = computeRange(tipeParam, tanggalParam);
    const startStr = isoDateOnly(start);
    const endStr = isoDateOnly(end);

    console.log("[DASHBOARD] tipe:", tipeParam, "window:", startStr, "->", endStr, "tanggalParam:", tanggalParam ?? "(none)");

    // 1) select transaksi ids in that calendar range using DATE(tanggal) to avoid timezone shift problems
    const rows: Array<{ id: number; tanggal: string }> = await prisma.$queryRaw`
      SELECT id, tanggal
      FROM Transaksi
      WHERE DATE(tanggal) BETWEEN ${startStr} AND ${endStr}
      ORDER BY tanggal ASC
    `;

    const ids = rows.map((r) => r.id);

    // prepare empty skeleton chart
    const skeleton = buildChartSkeleton(tipeParam, start, end);
    const chartMap: Record<string, number> = {};
    skeleton.forEach((s) => (chartMap[s.key] = 0));

    // quick zero-response if nothing
    if (ids.length === 0) {
      const chart = skeleton.map((s) => ({ label: s.label, value: 0 }));
      return NextResponse.json({
        start: startStr,
        end: endStr,
        salesTotal: 0,
        modalTotal: 0,
        profitTotal: 0,
        transactionCount: 0,
        chart,
      }, { status: 200 });
    }

    // 2) fetch full transaksi with items+produk
    const transInWindow = await prisma.transaksi.findMany({
  where: { id: { in: ids } },
  include: {
    items: {
      include: {
        produk: true,
        produkDigital: true, // ✅ WAJIB
      },
    },
  },
  orderBy: { tanggal: "asc" },
});


    // aggregate totals and fill chartMap
let salesTotal = 0;
let modalTotal = 0;
let transactionCount = 0;

// simple cache to avoid duplicate DB calls per (produkId, txDate)
const costCache = new Map<string, number>();

for (const t of transInWindow) {
  const totalT = Number(t.total ?? 0);
  salesTotal += totalT;
  transactionCount += 1;

  // per-item: cari harga beli yang berlaku pada tanggal transaksi
for (const it of t.items) {
  const qty = Number(it.qty ?? 0);

  // =====================
  // PRODUK DIGITAL
  // =====================
  if (it.produkType === "DIGITAL") {
    const unitCost = Number(it.produkDigital?.hargaBeli ?? 0);
    modalTotal += qty * unitCost;
    continue;
  }

  // =====================
  // PRODUK FISIK
  // =====================
  if (it.produkType === "FISIK" && it.produkId) {
    const produkId = it.produkId;
    const txDate = new Date(t.tanggal);

    const cacheKey = `${produkId}:${txDate.toISOString().slice(0, 10)}`;
    let unitCost: number;

    if (costCache.has(cacheKey)) {
      unitCost = costCache.get(cacheKey)!;
    } else {
      const lastPemb = await prisma.pembelianItem.findFirst({
        where: {
          produkId,
          pembelian: {
            tanggal: { lte: txDate },
          },
        },
        orderBy: { pembelian: { tanggal: "desc" } },
        select: { hargaBeli: true },
      });

      unitCost = Number(lastPemb?.hargaBeli ?? 0);
      costCache.set(cacheKey, unitCost);
    }

    modalTotal += qty * unitCost;
  }
}


  // determine bucket key and add to chartMap (existing behaviour)
  if (tipeParam === "harian") {
    const hour = new Date(t.tanggal).getHours();
    const key = String(hour);
    if (chartMap[key] === undefined) chartMap[key] = 0;
    chartMap[key] += totalT;
  } else {
    // Try to use server-local YYYY-MM-DD first
    let key = isoDateOnly(new Date(t.tanggal)); // server-local date
    if (chartMap[key] === undefined) {
      // fallback to UTC date if needed
      key = new Date(t.tanggal).toISOString().slice(0, 10);
    }
    if (chartMap[key] !== undefined) {
      chartMap[key] += totalT;
    }
  }
}

const profitTotal = salesTotal - modalTotal;


    // build chart array respecting skeleton order
    const chart = skeleton.map((s) => ({ label: s.label, value: chartMap[s.key] ?? 0 }));


    return NextResponse.json({
      start: startStr,
      end: endStr,
      salesTotal,
      modalTotal,
      profitTotal,
      transactionCount,
      chart,
    }, { status: 200 });
  } catch (err) {
    console.error("API /api/dashboard error:", err);
    return NextResponse.json({ error: "Gagal mengambil data dashboard" }, { status: 500 });
  }
}
