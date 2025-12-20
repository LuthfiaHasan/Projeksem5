// app/api/modal/route.ts
import prisma from "@/lib/prisma";
import { NextResponse } from "next/server";

export const runtime = "nodejs";

// GET: ambil saldo modal toko (selalu 1 baris, id = 1)
export async function GET() {
  try {
    // cari baris saldo
    let modal = await prisma.modalToko.findUnique({ where: { id: 1 } });

    // kalau belum ada, buat default 0
    if (!modal) {
      modal = await prisma.modalToko.create({
        data: { id: 1, saldo: 0 },
      });
    }

    return NextResponse.json(modal);
  } catch (e: any) {
    console.error("ERROR GET /api/modal:", e);
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
