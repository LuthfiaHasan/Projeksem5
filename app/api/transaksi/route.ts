import prisma from "@/lib/prisma";
import { NextRequest, NextResponse } from "next/server";

// ===============================
// helper fisik (TIDAK DIUBAH)
// ===============================
async function computeStok(tx: any, produkId: number) {
  const inAgg = await tx.pembelianItem.aggregate({
    where: { produkId },
    _sum: { qty: true },
  });
  const outAgg = await tx.transaksiItem.aggregate({
    where: {
      produkId,
      transaksi: { NOT: { status: "BATAL" } },
    },
    _sum: { qty: true },
  });

  return Number(inAgg._sum.qty ?? 0) - Number(outAgg._sum.qty ?? 0);
}

async function getHargaTerakhir(tx: any, produkId: number) {
  const pembelian = await tx.pembelianItem.findFirst({
    where: { produkId },
    orderBy: { pembelianId: "desc" },
  });

  return {
    hargaBeli: pembelian?.hargaBeli ?? 0,
    hargaJual: pembelian?.hargaJual ?? 0,
  };
}

// ===============================
// GET TRANSAKSI (➕ DIGITAL)
// ===============================
export async function GET() {
  const transaksi = await prisma.transaksi.findMany({
    orderBy: { tanggal: "desc" },
    take: 20,
    include: {
      items: {
        include: {
          produk: true,
          produkDigital: true, // ➕ DITAMBAH
        },
      },
    },
  });

  return NextResponse.json(transaksi);
}

// ===============================
// POST TRANSAKSI
// ===============================
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    // 🔁 DIUBAH: items punya type
    const { metodeBayar, status, items } = body as {
      metodeBayar?: string;
      status?: string;
      items: {
        type: "FISIK" | "DIGITAL";
        produkId: number;
        qty: number;
      }[];
    };

    if (!items || !items.length) {
      return NextResponse.json(
        { error: "Item transaksi tidak boleh kosong" },
        { status: 400 }
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      // ===============================
      // ➕ DITAMBAH: pisahkan ID fisik & digital
      // ===============================
      const fisikIds = items
        .filter(i => i.type === "FISIK")
        .map(i => i.produkId);

      const digitalIds = items
        .filter(i => i.type === "DIGITAL")
        .map(i => i.produkId);

      // ===============================
      // ➕ DITAMBAH: ambil 2 tabel
      // ===============================
      const [produkFisik, produkDigital] = await Promise.all([
        fisikIds.length
          ? tx.produk.findMany({ where: { id: { in: fisikIds } } })
          : [],
        digitalIds.length
          ? tx.produkDigital.findMany({ where: { id: { in: digitalIds } } })
          : [],
      ]);

      
      

      let total = 0;
      let totalDigital = 0;
      let totalCostForPpob = 0;
      const itemData: any[] = [];

      for (const i of items) {

  // ===== FISIK =====
  if (i.type === "FISIK") {
    const produk = produkFisik.find(p => p.id === i.produkId);
    if (!produk) throw new Error("Produk fisik tidak ditemukan");

    const stokSaatIni = await computeStok(tx, i.produkId);
    if (stokSaatIni < i.qty) {
      throw new Error(
        `Stok produk '${produk.nama}' tidak mencukupi (stok: ${stokSaatIni})`
      );
    }

    const { hargaJual } = await getHargaTerakhir(tx, i.produkId);

    const subtotal = hargaJual * i.qty;
    total += subtotal;

    itemData.push({
      produkId: i.produkId,
      produkType: "FISIK",
      qty: i.qty,
      hargaSatuan: hargaJual,
      subtotal,
      namaSnapshot: produk.nama,
    });
  }

  // ===== DIGITAL =====
  if (i.type === "DIGITAL") {
    const digital = produkDigital.find(d => d.id === i.produkId);
    if (!digital) throw new Error("Produk digital tidak ditemukan");

    const subtotal = digital.hargaJual * i.qty;

    total += subtotal;
    totalDigital += subtotal; // ⬅️ INI YANG PENTING

    itemData.push({
      produkDigitalId: i.produkId,
      produkType: "DIGITAL",
      qty: i.qty,
      hargaSatuan: digital.hargaJual,
      subtotal,
      namaSnapshot: digital.nama,
    });
  }
}

      // ===============================
      // PPOB (LOGIC LAMA, TIDAK DIUBAH)
      // ===============================
      if (String(metodeBayar).toUpperCase() === "PPOB") {
        let saldoRow = await tx.pPOBSaldo.findUnique({ where: { id: 1 } });
        if (!saldoRow) {
          saldoRow = await tx.pPOBSaldo.create({ data: { id: 1, saldo: 0 } });
        }

        if (saldoRow.saldo < totalCostForPpob) {
          const err: any = new Error("Saldo PPOB tidak cukup");
          err.code = "PPOB_INSUFFICIENT";
          throw err;
        }

        await tx.pPOBSaldo.update({
          where: { id: 1 },
          data: { saldo: { decrement: totalCostForPpob } as any },
        });

        await tx.pPOBTransaksi.create({
          data: {
            tipe: "CHARGE",
            amount: totalCostForPpob,
            fee: 0,
            status: "COMPLETED",
            meta: { note: "Charge transaksi kasir" },
          },
        });
      }

      // ===============================
// PPOB → BERDASARKAN DIGITAL
// ===============================
if (totalDigital > 0) {
  let saldoRow = await tx.pPOBSaldo.findUnique({ where: { id: 1 } });
  if (!saldoRow) {
    saldoRow = await tx.pPOBSaldo.create({ data: { id: 1, saldo: 0 } });
  }

  if (saldoRow.saldo < totalDigital) {
    const err: any = new Error("Saldo PPOB tidak cukup");
    err.code = "PPOB_INSUFFICIENT";
    throw err;
  }

  await tx.pPOBSaldo.update({
    where: { id: 1 },
    data: { saldo: { decrement: totalDigital } as any },
  });

  await tx.pPOBTransaksi.create({
    data: {
      tipe: "CHARGE",
      amount: totalDigital,
      fee: 0,
      status: "COMPLETED",
      meta: { note: "Charge produk digital dari transaksi kasir" },
    },
  });
}
// ===============================
// VALIDASI METODE BAYAR
// ===============================
const allowedMetode = ["TUNAI", "QRIS", "TRANSFER"];

const finalMetodeBayar = allowedMetode.includes(
  String(metodeBayar).toUpperCase()
)
  ? String(metodeBayar).toUpperCase()
  : "TUNAI";


      // ===============================
      // CREATE TRANSAKSI (➕ include digital)
      // ===============================
      return tx.transaksi.create({
        data: {
    total,
    metodeBayar: finalMetodeBayar,
    status: status || "LUNAS",
    items: { create: itemData },
  },
        include: {
          items: {
            include: {
              produk: true,
              produkDigital: true, // ➕
            },
          },
        },
      });
    });

    return NextResponse.json(result);
  } catch (e: any) {
    if (e?.code === "PPOB_INSUFFICIENT") {
      return NextResponse.json({ error: e.message }, { status: 402 });
    }

    return NextResponse.json({ error: e.message }, { status: 400 });
  }
}
