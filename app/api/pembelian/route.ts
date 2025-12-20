// app/api/pembelian/route.ts
import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";

export const runtime = "nodejs";

type ItemReq = {
  produkId: number;
  qty: number;
  hargaBeli: number;
  hargaJual?: number; // <-- tambahan: harga jual per item (opsional)
};

type TopupReq = {
  amount: number;
  note?: string | null;
};

type BodyPembelian = {
  vendorId?: number | null;
  items?: ItemReq[];
  topup?: TopupReq;
};

function toInt(n: unknown) {
  return typeof n === "number" ? Math.round(n) : Number(n || 0);
}

export async function GET() {
  try {
    const pembelian = await prisma.pembelian.findMany({
      orderBy: { tanggal: "desc" },
      take: 50,
      include: {
        vendor: true,
        items: {
          include: {
            produk: true,
          },
        },
      },
    });

    return NextResponse.json(pembelian);
  } catch (err: any) {
    console.error("ERROR GET /api/pembelian:", err);
    return NextResponse.json(
      { error: err.message || "Gagal mengambil data pembelian" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as BodyPembelian;
    const vendorId = body.vendorId ?? null;
    const items = Array.isArray(body.items) ? (body.items as ItemReq[]) : [];
    const topup = body.topup;

    // --- HANDLE TOPUP flow (prioritas jika ada topup) ---
    if (topup && typeof topup.amount !== "undefined") {
      const amount = toInt(topup.amount);
      const note = topup.note ? String(topup.note) : `Topup PPOB`;

      if (amount <= 0) {
        return NextResponse.json({ error: "Topup amount harus > 0" }, { status: 400 });
      }

      const result = await prisma.$transaction(async (tx) => {
        // pastikan ModalToko id=1 ada
        let modal = await tx.modalToko.findUnique({ where: { id: 1 } });
        if (!modal) {
          modal = await tx.modalToko.create({
            data: { id: 1, saldo: 0 },
          });
        }

        if (modal.saldo < amount) {
          throw new Error(
            `Saldo modal tidak mencukupi untuk topup. Saldo: Rp ${modal.saldo.toLocaleString(
              "id-ID"
            )}, nominal topup: Rp ${amount.toLocaleString("id-ID")}`
          );
        }

        // Buat pembelian sebagai header/topup record (TANPA items)
        const pembelian = await tx.pembelian.create({
          data: {
            vendorId: vendorId ?? null,
            total: amount,
            // items: tidak dibuat -> items akan kosong
          },
          include: {
            vendor: true,
            items: { include: { produk: true } }, // items kosong
          },
        });

        // kurangi saldo modal
        await tx.modalToko.update({
          where: { id: 1 },
          data: { saldo: modal.saldo - amount },
        });

        // catat riwayat modal (keluar uang)
        await tx.riwayatModal.create({
          data: {
            jumlah: -amount,
            keterangan: `Topup PPOB via pembelian #${pembelian.id} ${note ? `- ${note}` : ""}`,
          },
        });

        return pembelian;
      });

      return NextResponse.json({ ok: true, pembelian: result }, { status: 201 });
    }

    // --- REGULAR PURCHASE flow ---
    if (!items || items.length === 0) {
      return NextResponse.json(
        { error: "Item pembelian tidak boleh kosong" },
        { status: 400 }
      );
    }

    // validate items (hargaJual tidak wajib)
    for (const it of items) {
      if (!it.produkId || it.qty <= 0 || it.hargaBeli <= 0) {
        return NextResponse.json(
          { error: "Produk, qty, dan harga beli wajib diisi dan > 0" },
          { status: 400 }
        );
      }
      // note: hargaJual boleh 0/undefined — kamu bisa tetap menyimpannya di PembelianItem
    }

    const result = await prisma.$transaction(async (tx) => {
      // pastikan ModalToko id=1 ada
      let modal = await tx.modalToko.findUnique({ where: { id: 1 } });
      if (!modal) {
        modal = await tx.modalToko.create({
          data: { id: 1, saldo: 0 },
        });
      }

      // --- NEW: validation that all produk exist (fetch once) ---
      const produkIds = Array.from(new Set(items.map((i) => i.produkId)));
      const produkRows = await tx.produk.findMany({
        where: { id: { in: produkIds } },
        select: { id: true, nama: true }, // cukup select minimal
      });

      if (produkRows.length !== produkIds.length) {
        const foundIds = new Set(produkRows.map((p) => p.id));
        const missing = produkIds.filter((id) => !foundIds.has(id));
        throw new Error(`Produk tidak ditemukan: ${missing.join(", ")}`);
      }

      // hitung total & siapkan data item (sertakan hargaJual jika ada, default 0)
      let total = 0;
      const itemData = items.map((i) => {
        const subtotal = i.qty * i.hargaBeli;
        total += subtotal;
        return {
          produkId: i.produkId,
          qty: i.qty,
          hargaBeli: i.hargaBeli,
          hargaJual: typeof i.hargaJual === "number" ? i.hargaJual : 0,
          subtotal,
        };
      });

      if (modal.saldo < total) {
        throw new Error(
          `Saldo modal tidak mencukupi. Saldo: Rp ${modal.saldo.toLocaleString(
            "id-ID"
          )}, total pembelian: Rp ${total.toLocaleString("id-ID")}`
        );
      }

      // simpan pembelian (header + item)
      const pembelian = await tx.pembelian.create({
        data: {
          vendorId: vendorId ?? null,
          total,
          items: { create: itemData },
        },
        include: {
          vendor: true,
          items: { include: { produk: true } },
        },
      });

      // --- REMOVED: tx.produk.update(...) karena produk tidak lagi punya field stok/hargaBeli ---
      // Tidak melakukan update pada table produk di sini.
      // Sumber kebenaran harga/stok adalah tabel PembelianItem / TransaksiItem.

      // kurangi saldo modal
      await tx.modalToko.update({
        where: { id: 1 },
        data: { saldo: modal.saldo - total },
      });

      // catat riwayat modal (keluar uang)
      await tx.riwayatModal.create({
        data: {
          jumlah: -total, // negatif = pengeluaran
          keterangan: `Pembelian stok #${pembelian.id}${
            vendorId ? ` (vendor ID: ${vendorId})` : ""
          }`,
        },
      });

      return pembelian;
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err: any) {
    console.error("ERROR POST /api/pembelian:", err);

    if (typeof err.message === "string") {
      if (err.message.includes("Saldo modal tidak mencukupi")) {
        return NextResponse.json({ error: err.message }, { status: 400 });
      }
    }

    return NextResponse.json(
      { error: err.message || "Gagal menyimpan pembelian" },
      { status: 500 }
    );
  }
}
