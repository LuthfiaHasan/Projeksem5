import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";

export const runtime = "nodejs";

// GET – riwayat terbaru
export async function GET() {
  try {
    const rows = await prisma.riwayatModal.findMany({
      orderBy: { tanggal: "desc" },
    });

    return NextResponse.json(rows);
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

// POST – tambah modal
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { tanggal, jumlah, keterangan } = body;

    if (!jumlah || jumlah === 0)
      return NextResponse.json({ error: "Jumlah tidak boleh 0" }, { status: 400 });

    const result = await prisma.$transaction(async (tx) => {
      // Tambah ke riwayat
      const created = await tx.riwayatModal.create({
        data: {
          tanggal: tanggal ? new Date(tanggal) : undefined,
          jumlah,
          keterangan,
        },
      });

      // Ambil saldo sekarang
      let modal = await tx.modalToko.findUnique({ where: { id: 1 } });

      if (!modal) {
        modal = await tx.modalToko.create({ data: { id: 1, saldo: 0 } });
      }

      // Update saldo → jumlah bisa + (masuk) atau – (keluar)
      await tx.modalToko.update({
        where: { id: 1 },
        data: { saldo: modal.saldo + jumlah },
      });

      return created;
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err: any) {
    console.log("ERROR POST riwayat modal:", err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

// PUT – edit riwayat
export async function PUT(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const id = Number(searchParams.get("id"));
    if (!id) return NextResponse.json({ error: "ID wajib" }, { status: 400 });

    const body = await req.json();
    const { tanggal, jumlah, keterangan } = body;

    const result = await prisma.$transaction(async (tx) => {
      // Riwayat lama
      const old = await tx.riwayatModal.findUnique({ where: { id } });
      if (!old) throw new Error("Data tidak ditemukan");

      const selisih = jumlah - old.jumlah;

      // Update riwayat
      const updated = await tx.riwayatModal.update({
        where: { id },
        data: {
          tanggal: tanggal ? new Date(tanggal) : old.tanggal,
          jumlah,
          keterangan,
        },
      });

      // Update saldo modal
      const modal = await tx.modalToko.findUnique({ where: { id: 1 } });
      if (!modal) throw new Error("ModalToko tidak ditemukan");

      await tx.modalToko.update({
        where: { id: 1 },
        data: { saldo: modal.saldo + selisih },
      });

      return updated;
    });

    return NextResponse.json(result);
  } catch (err: any) {
    console.log("ERROR PUT riwayat modal:", err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

// DELETE – hapus riwayat modal
export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const id = Number(searchParams.get("id"));

    if (!id) return NextResponse.json({ error: "ID wajib" }, { status: 400 });

    const result = await prisma.$transaction(async (tx) => {
      const data = await tx.riwayatModal.findUnique({ where: { id } });
      if (!data) throw new Error("Data riwayat tidak ditemukan");

      // Hapus riwayat
      await tx.riwayatModal.delete({ where: { id } });

      // Kurangi/rollback saldo
      const modal = await tx.modalToko.findUnique({ where: { id: 1 } });
      if (!modal) throw new Error("Modal toko tidak ditemukan");

      await tx.modalToko.update({
        where: { id: 1 },
        data: { saldo: modal.saldo - data.jumlah },
      });

      return data;
    });

    return NextResponse.json(result);
  } catch (err: any) {
    console.log("ERROR DELETE riwayat modal:", err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
