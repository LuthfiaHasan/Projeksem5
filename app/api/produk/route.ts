// app/api/produk/route.ts
import prisma from "@/lib/prisma";
import { NextRequest, NextResponse } from "next/server";
import { writeFile, mkdir } from "fs/promises";
import path from "path";

export const runtime = "nodejs"; // penting supaya bisa pakai fs

// Simpan file gambar ke /public/uploads dan kembalikan path nya
async function saveImage(file: any): Promise<string | null> {
  try {
    if (!file || typeof file.arrayBuffer !== "function") return null;

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    const uploadDir = path.join(process.cwd(), "public", "uploads");
    await mkdir(uploadDir, { recursive: true });

    const safeName = String(file.name || "image").replace(/\s+/g, "-");
    const filename = `${Date.now()}-${safeName}`;
    const filepath = path.join(uploadDir, filename);

    await writeFile(filepath, buffer);

    // path ini yang dipakai di <img src="...">
    return `/uploads/${filename}`;
  } catch (err) {
    console.error("saveImage error:", err);
    return null;
  }
}

/**
 * PARSE FORM PRODUK
 * Sekarang TIDAK lagi mengembalikan hargaBeli.
 * Harga beli akan dikelola dari pembelian.
 */
async function parseProdukForm(
  req: NextRequest,
  existingImage?: string | null
) {
  const form = await req.formData();

  const nama = String(form.get("nama") || "");
  const file = form.get("image"); // bisa File atau null

  // jika file valid, simpan; kalau tidak, pakai existingImage
  const imagePath = await saveImage(file);

  return {
    nama,
    image: imagePath ?? existingImage ?? null,
  };
}

// helper: hitung nilai yang berasal dari pembelian/transaksi untuk satu produk
async function computeFromPembelian(produkId: number) {
  // harga beli/jual terakhir: ambil pembelianItem terakhir berdasarkan pembelian.tanggal
  const lastPembItem = await prisma.pembelianItem.findFirst({
    where: { produkId },
    orderBy: { pembelian: { tanggal: "desc" } },
    include: { pembelian: true },
  });

  // total masuk dari pembelian
  const inAgg = await prisma.pembelianItem.aggregate({
    where: { produkId },
    _sum: { qty: true },
  });

  // total keluar dari transaksi (exclude transaksi yang dibatalkan)
  const outAgg = await prisma.transaksiItem.aggregate({
  where: {
    produkId,
    transaksi: {
      NOT: { status: "BATAL" },
    },
  },
  _sum: { qty: true },
});

const terjual = Number(outAgg._sum.qty ?? 0);


  const masuk = Number(inAgg._sum.qty ?? 0);
  const keluar = Number(outAgg._sum.qty ?? 0);
  const stok = masuk - keluar;

  return {
    hargaBeliTerakhir: lastPembItem ? lastPembItem.hargaBeli : null,
    hargaJualTerakhir: lastPembItem ? lastPembItem.hargaJual : null,
    stok,
    terjual,
  };
}

// GET: tanpa id = ambil semua, dengan id = ambil satu
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");

    if (id) {
      const produkId = Number(id);
      const produk = await prisma.produk.findUnique({
        where: { id: produkId },
      });

      if (!produk) {
        return NextResponse.json(
          { error: "Produk tidak ditemukan" },
          { status: 404 }
        );
      }

      const computed = await computeFromPembelian(produkId);

      // gabungkan product data asli dengan fields yang dihitung dari pembelian
      return NextResponse.json({
        ...produk,
        hargaBeliTerakhir: computed.hargaBeliTerakhir,
        hargaJualTerakhir: computed.hargaJualTerakhir,
        stok: computed.stok,
        terjual: computed.terjual,
      });
    }

    // ambil semua produk dulu
    const semua = await prisma.produk.findMany();

    // untuk performa: parallel compute untuk masing-masing produk
    const semuaWithComputed = await Promise.all(
      semua.map(async (p) => {
        const c = await computeFromPembelian(p.id);
        return {
          ...p,
          hargaBeliTerakhir: c.hargaBeliTerakhir,
          hargaJualTerakhir: c.hargaJualTerakhir,
          stok: c.stok,
          terjual: c.terjual, 
        };
      })
    );

    return NextResponse.json(semuaWithComputed);
  } catch (e: any) {
    console.error("GET /api/produk error:", e);
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

// POST: tambah produk (dengan gambar)
// POST: tambah produk (dengan gambar)
export async function POST(req: NextRequest) {
  try {
    const parsed = await parseProdukForm(req);

    const created = await prisma.produk.create({
      data: {
        ...parsed,
        // jangan menambahkan hargaBeli/hargaJual/stok karena tidak ada di schema Produk
      },
    });

    return NextResponse.json(created);
  } catch (e: any) {
    console.error("POST /api/produk error:", e);
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}


// PUT: update produk (boleh ganti gambar, boleh tidak)
// TIDAK mengubah hargaBeli
export async function PUT(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json(
        { error: "ID harus diberikan" },
        { status: 400 }
      );
    }

    const existing = await prisma.produk.findUnique({
      where: { id: Number(id) },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Produk tidak ditemukan" },
        { status: 404 }
      );
    }

    const parsed = await parseProdukForm(req, existing.image);

    const updated = await prisma.produk.update({
      where: { id: Number(id) },
      data: {
        ...parsed,
        // hargaBeli tidak diset di sini -> tetap nilai lama / hasil pembelian
      },
    });

    return NextResponse.json(updated);
  } catch (e: any) {
    console.error("PUT /api/produk error:", e);
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

/**
 * DELETE: hapus produk
 *
 * Behavior:
 *  - tanpa query param `force` -> cek referensi; jika ada referensi, return 400 dengan jumlah ref
 *  - dengan `?force=true` -> hapus dependensi transaksiItem & pembelianItem terlebih dahulu (dalam transaction),
 *    lalu hapus produk. Mengembalikan jumlah baris yang dihapus.
 *
 * NOTE: operasi force delete akan menghapus data historis. Gunakan hati-hati.
 */
export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const idStr = searchParams.get("id");

    if (!idStr) {
      return NextResponse.json({ error: "ID harus diberikan" }, { status: 400 });
    }

    const id = Number(idStr);
    if (Number.isNaN(id) || id <= 0) {
      return NextResponse.json({ error: "ID tidak valid" }, { status: 400 });
    }

    // cek apakah produk ada
    const produk = await prisma.produk.findUnique({ where: { id } });
    if (!produk) {
      return NextResponse.json({ error: "Produk tidak ditemukan" }, { status: 404 });
    }

    // hitung referensi di tabel lain
    const [countTransaksiItems, countPembelianItems] = await Promise.all([
      prisma.transaksiItem.count({ where: { produkId: id } }),
      prisma.pembelianItem.count({ where: { produkId: id } }),
    ]);

    const force = String(searchParams.get("force") || "").toLowerCase() === "true";

    if ((countTransaksiItems > 0 || countPembelianItems > 0) && !force) {
      // kembalikan info agar UI bisa menampilkan pesan dan opsi (mis. soft-delete atau hapus dependensi dulu)
      return NextResponse.json(
        {
          error: "Produk tidak bisa dihapus karena masih digunakan pada transaksi atau pembelian.",
          refs: {
            transaksiItems: countTransaksiItems,
            pembelianItems: countPembelianItems,
          },
          hint:
            "Jika Anda yakin ingin menghapus produk beserta data terkait, panggil endpoint ini lagi dengan query ?force=true. " +
            "PERINGATAN: operasi ini akan menghapus item-item transaksi/pembelian yang merujuk produk ini.",
        },
        { status: 400 }
      );
    }

    if (force) {
      // lakukan penghapusan dependensi + produk dalam satu transaction
      const result = await prisma.$transaction(async (tx) => {
        const delTransaksiItems = await tx.transaksiItem.deleteMany({
          where: { produkId: id },
        });

        const delPembelianItems = await tx.pembelianItem.deleteMany({
          where: { produkId: id },
        });

        // optional: kalau mau juga hapus pembelian (header) yang jadi kosong setelah delete pembelianItem,
        // bisa ditambahkan di sini — tapi saya tidak otomatis menghapus pembelian header.

        const delProduk = await tx.produk.delete({ where: { id } });

        return {
          deletedTransaksiItems: delTransaksiItems.count,
          deletedPembelianItems: delPembelianItems.count,
          deletedProdukId: delProduk.id,
        };
      });

      return NextResponse.json({
        message: "Produk dan referensi terkait dihapus (force).",
        deleted: result,
      });
    }

    // jika sampai sini, berarti tidak ada referensi -> aman dihapus
    await prisma.produk.delete({ where: { id } });

    return NextResponse.json({ message: "Produk dihapus" });
  } catch (e: any) {
    console.error("ERROR DELETE /api/produk:", e);

    // jika error referential integrity tetap terjadi, tangani khusus
    if (e?.code === "P2003" || (typeof e.message === "string" && e.message.toLowerCase().includes("referential"))) {
      return NextResponse.json(
        { error: "Gagal menghapus produk karena constraint referensial (masih ada referensi di tabel lain)" },
        { status: 400 }
      );
    }

    return NextResponse.json({ error: e.message || "Gagal menghapus produk" }, { status: 500 });
  }
}

// PATCH: update sebagian (misalnya hanya hargaJual)
// export async function PATCH(req: NextRequest) {
//   try {
//     const body = await req.json();
//     const { id, hargaJual } = body as { id?: number; hargaJual?: number };

//     if (!id || hargaJual === undefined) {
//       return NextResponse.json(
//         { error: "id dan hargaJual wajib diisi" },
//         { status: 400 }
//       );
//     }

//     const updated = await prisma.produk.update({
//       where: { id },
//       data: { hargaJual },
//     });

//     return NextResponse.json(updated);
//   } catch (e: any) {
//     console.error("ERROR PATCH /api/produk:", e);
//     return NextResponse.json({ error: e.message }, { status: 500 });
//   }
// }
