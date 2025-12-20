// app/api/ppob/route.ts
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";

function toNumber(b: bigint | number | null | undefined) {
  if (typeof b === "bigint") return Number(b);
  if (typeof b === "number") return b;
  return 0;
}

export async function GET() {
  try {
    const saldoRow = await prisma.pPOBSaldo.findUnique({ where: { id: 1 } });
    const recent = await prisma.pPOBTransaksi.findMany({
      orderBy: { createdAt: "desc" },
      take: 20,
    });

    return NextResponse.json({
      saldo: toNumber(saldoRow?.saldo),
      updatedAt: saldoRow?.updatedAt ?? null,
      recent: recent.map(r => ({
        id: r.id,
        tipe: r.tipe,
        amount: toNumber(r.amount),
        fee: toNumber((r as any).fee),
        status: r.status,
        meta: r.meta ?? null,
        createdAt: r.createdAt,
      })),
    });
  } catch (err) {
    console.error("GET /api/ppob error:", err);
    return NextResponse.json({ error: "Gagal mengambil data PPOB" }, { status: 500 });
  }
}

/**
 * POST body:
 * {
 *   type: "topup" | "charge",
 *   amount: number,
 *   note?: string,
 *   fundedFromModal?: boolean  // optional: jika topup diambil dari ModalToko (kurangi modal toko)
 * }
 */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const type = String(body.type || "").toLowerCase();
    const amountNum = Number(body.amount ?? 0);
    const note = body.note ?? null;
    const fundedFromModal = !!body.fundedFromModal;

    if (!["topup", "charge"].includes(type)) {
      return NextResponse.json({ error: "type harus 'topup' atau 'charge'" }, { status: 400 });
    }
    if (!amountNum || amountNum <= 0) {
      return NextResponse.json({ error: "amount harus > 0" }, { status: 400 });
    }

    const amountBig = BigInt(Math.round(amountNum));

   if (type === "topup") {
  const result = await prisma.$transaction(async (tx) => {
    // pastikan ModalToko id=1 sudah ada
    let modal = await tx.modalToko.findUnique({ where: { id: 1 } });
    if (!modal) {
      modal = await tx.modalToko.create({
        data: { id: 1, saldo: 0 },
      });
    }

    // CEK SALDO MODAL — WAJIB CUKUP
    if (modal.saldo < amountNum) {
      throw new Error(
        `Saldo modal toko tidak cukup (saldo: ${modal.saldo}, butuh: ${amountNum})`
      );
    }

    // 1. Catat transaksi PPOB
    const txRec = await tx.pPOBTransaksi.create({
      data: {
        tipe: "TOPUP",
        amount: amountBig,
        fee: BigInt(0),
        status: "COMPLETED",
        meta: note ? { note } : undefined,
      },
    });

    // 2. Tambah saldo PPOB
    const saldoRow = await tx.pPOBSaldo.upsert({
      where: { id: 1 },
      create: { id: 1, saldo: amountBig },
      update: { saldo: { increment: amountBig as any } },
    });

    // 3. Kurangi Modal Toko
    await tx.modalToko.update({
      where: { id: 1 },
      data: {
        saldo: modal.saldo - amountNum,
      },
    });

    // 4. Catat Riwayat Modal (pengeluaran)
    await tx.riwayatModal.create({
      data: {
        jumlah: -amountNum,
        keterangan: `Topup PPOB: ${note ?? ""}`,
      },
    });

    return { txRec, newSaldo: saldoRow.saldo };
  });

  return NextResponse.json({
    ok: true,
    action: "topup",
    tx: {
      id: result.txRec.id,
      tipe: result.txRec.tipe,
      amount: Number(result.txRec.amount),
      status: result.txRec.status,
      createdAt: result.txRec.createdAt,
    },
    newSaldo: Number(result.newSaldo),
  });
}


    // CHARGE = pakai saldo PPOB (misal saat pelanggan beli pulsa)
    // Pastikan saldo cukup lalu kurangi secara atomik
    const rowsAffected = await prisma.$executeRaw`
      UPDATE pPOBSaldo
      SET saldo = saldo - ${amountBig}
      WHERE id = 1 AND saldo >= ${amountBig}
    `;

    if (typeof rowsAffected === "number" && rowsAffected === 0) {
      return NextResponse.json({ error: "Saldo PPOB tidak cukup" }, { status: 402 });
    }

    // catat transaksi CHARGE
    const txCharge = await prisma.pPOBTransaksi.create({
      data: {
        tipe: "CHARGE",
        amount: amountBig,
        fee: BigInt(0),
        status: "COMPLETED",
        meta: note ? { note } : undefined,
      },
    });

    const newSaldoRow = await prisma.pPOBSaldo.findUnique({ where: { id: 1 } });

    return NextResponse.json({
      ok: true,
      action: "charge",
      tx: {
        id: txCharge.id,
        tipe: txCharge.tipe,
        amount: Number(txCharge.amount),
        status: txCharge.status,
        createdAt: txCharge.createdAt,
      },
      newSaldo: Number(newSaldoRow?.saldo ?? 0),
    });
  } catch (err: any) {
    console.error("POST /api/ppob error:", err);
    return NextResponse.json({ error: err.message || "Gagal memproses request PPOB" }, { status: 500 });
  }
}
