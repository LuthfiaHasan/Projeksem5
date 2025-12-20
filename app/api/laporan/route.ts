// app/api/laporan/route.ts
import { NextRequest, NextResponse } from "next/server";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import prisma from "@/lib/prisma";

type RangeType = "harian" | "mingguan" | "bulanan";

type DateRange = {
  start: Date;
  end: Date;
};

function getRange(type: RangeType, dateStr: string): DateRange {
  const date = new Date(dateStr);

  if (type === "harian") {
    const start = new Date(date);
    start.setHours(0, 0, 0, 0);
    const end = new Date(date);
    end.setHours(23, 59, 59, 999);
    return { start, end };
  }

  if (type === "mingguan") {
    const start = new Date(date);
    start.setDate(start.getDate() - start.getDay());
    start.setHours(0, 0, 0, 0);

    const end = new Date(start);
    end.setDate(end.getDate() + 6);
    end.setHours(23, 59, 59, 999);

    return { start, end };
  }

  if (type === "bulanan") {
    const year = date.getFullYear();
    const month = date.getMonth();

    const start = new Date(year, month, 1);
    const end = new Date(year, month + 1, 0);

    start.setHours(0, 0, 0, 0);
    end.setHours(23, 59, 59, 999);

    return { start, end };
  }

  throw new Error("Tipe laporan tidak valid");
}

function fmtRp(n: number) {
  return `Rp ${n.toLocaleString("id-ID")}`;
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);

    const tipeParam = searchParams.get("tipe");
    const tanggal = searchParams.get("tanggal");
    const kategoriParam = (searchParams.get("kategori") || "transaksi").toLowerCase();

    if (!tipeParam || !tanggal) {
      return NextResponse.json(
        { error: "Parameter tidak lengkap" },
        { status: 400 }
      );
    }

    if (
      tipeParam !== "harian" &&
      tipeParam !== "mingguan" &&
      tipeParam !== "bulanan"
    ) {
      return NextResponse.json(
        { error: "Tipe laporan tidak valid" },
        { status: 400 }
      );
    }

    if (!["transaksi", "pembelian", "produk"].includes(kategoriParam)) {
      return NextResponse.json(
        { error: "Kategori laporan tidak valid" },
        { status: 400 }
      );
    }

    const tipe: RangeType = tipeParam as RangeType;
    const { start, end } = getRange(tipe, tanggal);
    const kategori = kategoriParam as "transaksi" | "pembelian" | "produk";
    
    // === Ambil data sesuai kebutuhan (semua yang mungkin dipakai) ===
   const transaksi =
  kategori === "transaksi"
    ? await prisma.transaksi.findMany({
        where: { tanggal: { gte: start, lte: end } },
        include: {
          items: {
            include: {
              produk: true,
              produkDigital: true, // ✅ WAJIB
            },
          },
        },
        orderBy: { tanggal: "asc" },
      })
    : [];


    const pembelian =
      kategori === "pembelian"
        ? await prisma.pembelian.findMany({
            where: { tanggal: { gte: start, lte: end } },
            include: { vendor: true, items: { include: { produk: true } } },
            orderBy: { tanggal: "asc" },
          })
        : [];
    const topupPpob =
    kategori === "pembelian"
      ? await prisma.pPOBTransaksi.findMany({
          where: {
            tipe: "TOPUP",
            status: "COMPLETED",
            createdAt: { gte: start, lte: end },
          },
          orderBy: { createdAt: "asc" },
        })
      : [];


    // produk selalu diambil karena kadang ditampilkan juga
    const produkList = await prisma.produk.findMany({
      orderBy: { nama: "asc" },
    });

    // Hitung stok & harga tanpa stockLot: pakai pembelianItem & transaksiItem
const stokRows = await Promise.all(
  produkList.map(async (p) => {
    const produkId = p.id;

    // total masuk dari pembelian (sum qty)
    const inAgg = await prisma.pembelianItem.aggregate({
      where: { produkId },
      _sum: { qty: true },
    });
    const masuk = Number(inAgg._sum.qty ?? 0);

    // total keluar dari transaksi (sum qty), kecualikan transaksi berstatus "BATAL"
    const outAgg = await prisma.transaksiItem.aggregate({
      where: {
        produkId,
        transaksi: {
          NOT: { status: "BATAL" },
        },
      },
      _sum: { qty: true },
    });
    const keluar = Number(outAgg._sum.qty ?? 0);

    const stok = Math.max(0, masuk - keluar);

    // ambil pembelianItem terakhir (berdasarkan pembelian.tanggal) untuk harga terakhir
    const lastPembItem = await prisma.pembelianItem.findFirst({
      where: { produkId },
      orderBy: { pembelian: { tanggal: "desc" } },
      select: { hargaBeli: true, hargaJual: true },
    });

    const hargaBeli = lastPembItem?.hargaBeli ?? 0;
    const hargaJual = lastPembItem?.hargaJual ?? 0;


    return {
      nama: p.nama,
      stok,
      hargaBeli,
      hargaJual,
      total: stok * (hargaBeli ?? 0),
    };
  })
);


    // === Siapkan ringkasan & detail per kategori ===
    let title = "LAPORAN";
    let summaryRows: { label: string; value: string }[] = [];
    let detailHeader: string[] = [];
    let detailRows: Array<string[]> = [];

    if (kategori === "transaksi") {
      title = "LAPORAN TRANSAKSI";
     let totalPenjualan = 0;
let totalModal = 0;
const totalTransaksi = transaksi.length;


for (const t of transaksi) {
  totalPenjualan += Number(t.total ?? 0);

  for (const it of t.items) {
    const qty = Number(it.qty ?? 0);

    // =====================
    // PRODUK DIGITAL
    // =====================
    if (it.produkType === "DIGITAL") {
      const unitCost = Number(it.produkDigital?.hargaBeli ?? 0);
      totalModal += qty * unitCost;
      continue;
    }

    // =====================
    // PRODUK FISIK
    // =====================
    if (it.produkType === "FISIK" && it.produkId) {
      const lastPemb = await prisma.pembelianItem.findFirst({
        where: {
          produkId: it.produkId,
          pembelian: {
            tanggal: { lte: new Date(t.tanggal) },
          },
        },
        orderBy: { pembelian: { tanggal: "desc" } },
        select: { hargaBeli: true },
      });

      totalModal += qty * Number(lastPemb?.hargaBeli ?? 0);
    }
  }
}

const laba = totalPenjualan - totalModal;


      summaryRows = [
        {
          label: "Periode",
          value: `${start.toLocaleDateString("id-ID")} - ${end.toLocaleDateString(
            "id-ID"
          )}`,
        },
        { label: "Total Transaksi", value: `${totalTransaksi}` },
        { label: "Total Penjualan", value: fmtRp(totalPenjualan) },
        { label: "Laba Bersih", value: fmtRp(laba) },
      ];

      detailHeader = ["No", "Tanggal", "Produk", "Qty", "Harga", "Subtotal"];
      transaksi.forEach((t, tIdx) => {
        t.items.forEach((it, itIdx) => {
          detailRows.push([
            `${tIdx + 1}`,
            new Date(t.tanggal).toLocaleString("id-ID"),
            it.produk?.nama ?? "-",
            `${it.qty}`,
            fmtRp(it.hargaSatuan ?? 0),
            fmtRp(it.subtotal ?? 0),
          ]);
        });
      });
    } // … di bagian else if (kategori === "pembelian") {  replace existing pembelian block with:
else if (kategori === "pembelian") {
  title = "LAPORAN PEMBELIAN";
  let totalPembelian = 0;
  const jumlahPembelian = pembelian.length;

  pembelian.forEach((p) => {
    totalPembelian += Number(p.total ?? 0);
  });
  let totalTopupPpob = 0;

  topupPpob.forEach((t) => {
    totalTopupPpob += Number(t.amount ?? 0);
  });


  // --- HITUNG SISA MODAL AWAL & AKHIR MENGGUNAKAN riwayatModal ---
  // modalAwal = SUM(jumlah) untuk semua riwayat sebelum periode (tanggal < start)
  // modalAkhir = SUM(jumlah) untuk semua riwayat sampai akhir periode (tanggal <= end)
  const aggBefore = await prisma.riwayatModal.aggregate({
    where: { tanggal: { lt: start } },
    _sum: { jumlah: true },
  });
  const aggUpToEnd = await prisma.riwayatModal.aggregate({
    where: { tanggal: { lte: end } },
    _sum: { jumlah: true },
  });

  const modalAwal = Number(aggBefore._sum.jumlah ?? 0);
  const modalAkhir = Number(aggUpToEnd._sum.jumlah ?? 0);
  const perubahanPeriode = modalAkhir - modalAwal;

  summaryRows = [
  {
    label: "Periode",
    value: `${start.toLocaleDateString("id-ID")} - ${end.toLocaleDateString("id-ID")}`,
  },
  { label: "Jumlah Pembelian", value: `${jumlahPembelian}` },
  { label: "Total Pembelian Barang", value: fmtRp(totalPembelian) },
  { label: "Top Up Saldo PPOB", value: fmtRp(totalTopupPpob) },
  {
    label: "Total Pengeluaran",
    value: fmtRp(totalPembelian + totalTopupPpob),
  },
  { label: "Sisa Modal", value: fmtRp(modalAkhir) },
];


 detailHeader = [
  "No",
  "Tanggal",
  "Jenis",
  "Keterangan",
  "Qty",
  "Harga",
  "Subtotal",
];


  let rowNo = 1;

pembelian.forEach((p) => {
  p.items.forEach((it) => {
    detailRows.push([
      `${rowNo++}`,
      new Date(p.tanggal).toLocaleString("id-ID"),
      "Pembelian Barang",
      `${p.vendor?.nama ?? "-"} - ${it.produk?.nama ?? "-"}`,
      `${it.qty}`,
      fmtRp(it.hargaBeli ?? 0),
      fmtRp(it.subtotal ?? 0),
    ]);
  });
});
topupPpob.forEach((t) => {
  detailRows.push([
    `${rowNo++}`,
    new Date(t.createdAt).toLocaleString("id-ID"),
    "Top Up PPOB",
    "Top up saldo PPOB",
    "-",
    fmtRp(Number(t.amount)),
    fmtRp(Number(t.amount)),
  ]);
});
detailRows.sort((a, b) => {
  const da = new Date(a[1]).getTime();
  const db = new Date(b[1]).getTime();
  return da - db;
});




    } else {
      // kategori === "produk"
      title = "LAPORAN PRODUK";
      const totalNilai = stokRows.reduce((s, r) => s + (r.total ?? 0), 0);
      summaryRows = [
        {
          label: "Periode",
          value: `${start.toLocaleDateString("id-ID")} - ${end.toLocaleDateString(
            "id-ID"
          )}`,
        },
        { label: "Jumlah Produk", value: `${produkList.length}` },
        { label: "Total Nilai Stok", value: fmtRp(totalNilai) },
      ];

      detailHeader = [
        "No",
        "Produk",
        "Stok",
        "Harga Beli",
        "Harga Jual",
        "Total Nilai",
      ];

      stokRows.forEach((r, idx) => {
        detailRows.push([
          `${idx + 1}`,
          r.nama,
          `${r.stok}`,
          fmtRp(r.hargaBeli),
          fmtRp(r.hargaJual),
          fmtRp(r.total),
        ]);
      });
    }

    // === GENERATE PDF ===
    const pdf = await PDFDocument.create();
    let page = pdf.addPage();
    const { width, height } = page.getSize();
    const marginX = 40;
    let y = height - 40;

    const font = await pdf.embedFont(StandardFonts.Helvetica);
    const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
    const lineHeight = 18;

    const write = (
      text: string,
      options: { size?: number; bold?: boolean; color?: ReturnType<typeof rgb> } = {}
    ) => {
      const size = options.size ?? 12;
      const usedFont = options.bold ? bold : font;
      const color = options.color ?? rgb(0, 0, 0);

      if (y < 60) {
        page = pdf.addPage();
        y = page.getSize().height - 60;
      }

      page.drawText(text, {
        x: marginX,
        y,
        size,
        font: usedFont,
        color,
      });
      y -= lineHeight;
    };

    // ===== HEADER GRADIENT SOFT =====
    const headerHeight = 90;
    const topColor = { r: 0.16, g: 0.4, b: 0.92 }; // biru lebih gelap
    const bottomColor = { r: 0.72, g: 0.83, b: 0.98 }; // biru muda soft
    const steps = 40;

    for (let i = 0; i < steps; i++) {
      const t = i / (steps - 1);
      const r = topColor.r + (bottomColor.r - topColor.r) * t;
      const g = topColor.g + (bottomColor.g - topColor.g) * t;
      const b = topColor.b + (bottomColor.b - topColor.b) * t;

      const stripeHeight = headerHeight / steps;
      const yStripe = height - headerHeight + i * stripeHeight;

      page.drawRectangle({
        x: 0,
        y: yStripe,
        width,
        height: stripeHeight + 1,
        color: rgb(r, g, b),
      });
    }

    // Judul
    page.drawText(title, {
      x: marginX,
      y: height - 40,
      size: 22,
      font: bold,
      color: rgb(1, 1, 1),
    });

    const periodeText = `Periode: ${tipe.toUpperCase()} (${start.toLocaleDateString(
      "id-ID"
    )} - ${end.toLocaleDateString("id-ID")})`;

    page.drawText(periodeText, {
      x: marginX,
      y: height - 62,
      size: 11,
      font,
      color: rgb(0.96, 0.98, 1),
    });

    // Garis bawah header
    page.drawLine({
      start: { x: 0, y: height - headerHeight },
      end: { x: width, y: height - headerHeight },
      thickness: 1,
      color: rgb(0.82, 0.87, 0.98),
    });

    y = height - headerHeight - 30;

    // ===== BOX RINGKASAN =====
    const summaryWidth = width - marginX * 2;
    const summaryHeight = Math.max(3, summaryRows.length) * lineHeight + 35;
    const summaryY = y - summaryHeight + 10;

    page.drawRectangle({
      x: marginX,
      y: summaryY,
      width: summaryWidth,
      height: summaryHeight,
      color: rgb(0.985, 0.987, 0.995),
      borderColor: rgb(0.82, 0.87, 0.98),
      borderWidth: 1,
    });

    y = summaryY + summaryHeight - 24;

    page.drawText("Ringkasan", {
      x: marginX + 16,
      y,
      size: 13,
      font: bold,
      color: rgb(0.18, 0.35, 0.75),
    });

    y -= lineHeight + 6;

    const labelX = marginX + 18;
    const valueX = marginX + summaryWidth / 2 + 24;

    summaryRows.forEach((r) => {
      page.drawText(r.label, {
        x: labelX,
        y,
        size: 11.5,
        font,
        color: rgb(0.3, 0.3, 0.3),
      });

      page.drawText(r.value, {
        x: valueX,
        y,
        size: 11.5,
        font: bold,
        color: rgb(0.08, 0.08, 0.08),
      });

      y -= lineHeight;
    });

    y = summaryY - 30;

    // ===== JUDUL TABEL DETAIL =====
    const tableTitle = (() => {
      if (kategori === "transaksi") return "Transaksi (detail per item)";
      if (kategori === "pembelian") return "Pembelian (detail per item)";
      return "Daftar Produk & Stok";
    })();

    write(tableTitle, { size: 14, bold: true });

    // ===== GENERIC TABLE RENDER =====
    const tableLeft = marginX;
    const tableRight = width - marginX;
    const rowHeight = 20;
    const cols = detailHeader.length || 1;
    const colWidth = (tableRight - tableLeft) / cols;

    y -= 8;
    let yTop = y;

    // header background
    page.drawRectangle({
      x: tableLeft,
      y: yTop - rowHeight,
      width: tableRight - tableLeft,
      height: rowHeight,
      color: rgb(0.94, 0.96, 1),
    });

    const headerColor = rgb(0.16, 0.35, 0.78);
    const headerTextY = yTop - 6;

    for (let i = 0; i < detailHeader.length; i++) {
      const tx = tableLeft + i * colWidth + 6;
      page.drawText(detailHeader[i], {
        x: tx,
        y: headerTextY,
        size: 10,
        font: bold,
        color: headerColor,
      });
    }

    yTop -= rowHeight;

    // garis bawah header
    page.drawLine({
      start: { x: tableLeft, y: yTop },
      end: { x: tableRight, y: yTop },
      thickness: 0.5,
      color: rgb(0.82, 0.86, 0.95),
    });

    // rows
    detailRows.forEach((r, index) => {
      if (yTop < 60) {
        // new page and re-render header
        page = pdf.addPage();
        const pageSize = page.getSize();
        yTop = pageSize.height - 80;

        page.drawRectangle({
          x: tableLeft,
          y: yTop - rowHeight,
          width: tableRight - tableLeft,
          height: rowHeight,
          color: rgb(0.94, 0.96, 1),
        });
        const headerYNew = yTop - 6;
        for (let i = 0; i < detailHeader.length; i++) {
          const tx = tableLeft + i * colWidth + 6;
          page.drawText(detailHeader[i], { x: tx, y: headerYNew, size: 10, font: bold, color: headerColor });
        }
        yTop -= rowHeight;
        page.drawLine({
          start: { x: tableLeft, y: yTop },
          end: { x: tableRight, y: yTop },
          thickness: 0.5,
          color: rgb(0.82, 0.86, 0.95),
        });
      }

      // zebra
      if (index % 2 === 0) {
        page.drawRectangle({
          x: tableLeft,
          y: yTop - rowHeight,
          width: tableRight - tableLeft,
          height: rowHeight,
          color: rgb(0.985, 0.985, 0.995),
        });
      }

      const textY = yTop - 6;
      for (let c = 0; c < r.length; c++) {
        const tx = tableLeft + c * colWidth + 6;
        page.drawText(String(r[c] ?? ""), {
          x: tx,
          y: textY,
          size: 9.5,
          font,
          color: rgb(0.12, 0.12, 0.12),
        });
      }

      yTop -= rowHeight;
    });

    // OPTIONAL: For transaksi, juga tampilkan ringkasan stok di bawah (sekarang sudah di produk)
    // Untuk produk kategori, detailRows already is stokRows so nothing extra needed.

    const pdfBytes = await pdf.save();
    const pdfArrayBuffer = pdfBytes.buffer as ArrayBuffer;

    // make filename readable using start/end
    const pad = (n: number) => String(n).padStart(2, "0");
    const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const startIso = iso(start);
    const endIso = iso(end);
    const filename =
      startIso === endIso
        ? `laporan-${kategori}-${tipe}-${startIso}.pdf`
        : `laporan-${kategori}-${tipe}-${startIso}_${endIso}.pdf`;

    return new NextResponse(pdfArrayBuffer, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (err) {
    console.error(err);
    return NextResponse.json(
      { error: "Gagal membuat PDF" },
      { status: 500 }
    );
  }
}
