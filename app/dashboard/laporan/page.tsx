"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";


type TipeLaporan = "harian" | "mingguan" | "bulanan";
type KategoriLaporan = "transaksi" | "pembelian" | "produk";

function pad(n: number) {
  return String(n).padStart(2, "0");
}

function toIsoDate(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** hitung rentang (start,end) berdasarkan tipe dan tanggal yang dipilih
 *  sesuai logika backend-mu (mirip helper getRange di server)
 */
function getRange(tipe: TipeLaporan, dateStr: string) {
  const date = new Date(dateStr);
  if (tipe === "harian") {
    const start = new Date(date);
    const end = new Date(date);
    return { start: toIsoDate(start), end: toIsoDate(end) };
  }
  if (tipe === "mingguan") {
    // minggu dimulai dari hari Minggu (0)
    const start = new Date(date);
    start.setDate(start.getDate() - start.getDay());
    const end = new Date(start);
    end.setDate(end.getDate() + 6);
    return { start: toIsoDate(start), end: toIsoDate(end) };
  }
  // bulanan
  const year = date.getFullYear();
  const month = date.getMonth();
  const start = new Date(year, month, 1);
  const end = new Date(year, month + 1, 0);
  return { start: toIsoDate(start), end: toIsoDate(end) };
}

export default function LaporanPenjualan() {
  const [tipe, setTipe] = useState<TipeLaporan>("harian");
  const [tanggal, setTanggal] = useState<string>(
    new Date().toISOString().slice(0, 10)
  );
  const [isDownloading, setIsDownloading] = useState(false);

  const [kategori, setKategori] = useState<KategoriLaporan>("transaksi");
  const router = useRouter();

  const [previewLoading, setPreviewLoading] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [transaksiTerbaru, setTransaksiTerbaru] = useState<any[]>([]);
  const handleDownload = async () => {
    if (!tanggal) {
      alert("Silakan pilih tanggal terlebih dahulu");
      return;
    }

    setIsDownloading(true);

    // compute human-friendly filename parts using actual range
    const { start, end } = getRange(tipe, tanggal);
    const safeKategori = kategori;
    const safeTipe = tipe;

    // contoh filename: laporan-transaksi-harian-2025-12-09.pdf
    // atau laporan-pembelian-mingguan-2025-12-01_2025-12-07.pdf
    const filename =
      start === end
        ? `laporan-${safeKategori}-${safeTipe}-${start}.pdf`
        : `laporan-${safeKategori}-${safeTipe}-${start}_${end}.pdf`;

    // build request URL (include kategori so backend can generate appropriate doc)
    const url = `/api/laporan?tipe=${encodeURIComponent(
      tipe
    )}&tanggal=${encodeURIComponent(tanggal)}&kategori=${encodeURIComponent(
      kategori
    )}`;

    try {
      const res = await fetch(url, {
        method: "GET",
        headers: {
          Accept: "application/pdf",
        },
      });

      if (!res.ok) {
        // jika backend belum support kategori, berikan pesan error yang jelas
        const text = await res.text();
        throw new Error(
          `Gagal generate PDF: ${res.status} ${res.statusText} — ${text}`
        );
      }

      const blob = await res.blob();
      // validasi content-type (opsional)
      const ct = res.headers.get("content-type") || "";
      if (!ct.includes("pdf")) {
        // kemungkinan backend returned json error
        const txt = await blob.text();
        throw new Error(
          `Server tidak mengembalikan PDF. Pesan: ${txt || "(kosong)"}`
        );
      }

      // buat URL sementara dan trigger download
      const objectUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = objectUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(objectUrl);
    } catch (err: any) {
      console.error("Download error:", err);
      alert(
        `Gagal mengunduh laporan. ${
          err?.message ? "Detail: " + err.message : ""
        }`
      );
    } finally {
      setIsDownloading(false);
    }
  };
  const handlePreviewTransaksi = async () => {
  setPreviewLoading(true);
  try {
    const res = await fetch(
      `/api/laporan?tipe=${tipe}&tanggal=${tanggal}&kategori=transaksi&limit=10`
    );
    const data = await res.json();
    setTransaksiTerbaru(data.items ?? []);
    setShowPreview(true);
  } catch {
    alert("Gagal memuat transaksi terbaru");
  } finally {
    setPreviewLoading(false);
  }
};

  const labelTanggal = (() => {
    if (tipe === "harian") return "Pilih Tanggal";
    if (tipe === "mingguan") return "Pilih Salah Satu Hari di Minggu Tersebut";
    return "Pilih Salah Satu Hari di Bulan Tersebut";
  })();

  const kategoriOptions: { key: KategoriLaporan; label: string; desc: string }[] =
    [
      { key: "transaksi", label: "Transaksi", desc: "Data penjualan kasir" },
      { key: "pembelian", label: "Pembelian", desc: "Riwayat pembelian stok" },
      { key: "produk", label: "Produk", desc: "Daftar produk & pergerakan stok" },
    ];

  return (
    <div className="min-h-screen bg-gray-50 p-4 sm:p-6 lg:p-8">
      <div className="max-w-5xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-800">
            Laporan Penjualan
          </h1>
          <p className="text-gray-500 mt-2 text-sm sm:text-base">
            Generate laporan harian, mingguan, atau bulanan dalam bentuk PDF.
          </p>
        </div>

        {/* Box Pilihan Periode */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
          {(["harian", "mingguan", "bulanan"] as TipeLaporan[]).map((opt) => {
            const isActive = tipe === opt;
            const title =
              opt === "harian"
                ? "Harian"
                : opt === "mingguan"
                ? "Mingguan"
                : "Bulanan";
            const desc =
              opt === "harian"
                ? "Laporan 1 hari"
                : opt === "mingguan"
                ? "Laporan 1 minggu"
                : "Laporan 1 bulan";

            return (
              <button
                key={opt}
                type="button"
                onClick={() => setTipe(opt)}
                className={`rounded-2xl border p-4 text-left shadow-sm transition hover:shadow-md ${
                  isActive
                    ? "border-blue-500 bg-blue-50"
                    : "border-gray-200 bg-white"
                }`}
              >
                <div className="flex items-center justify-between">
                  <div>
                    <h2
                      className={`font-semibold text-lg ${
                        isActive ? "text-blue-600" : "text-gray-800"
                      }`}
                    >
                      {title}
                    </h2>
                    <p className="text-xs text-gray-500 mt-1">{desc}</p>
                  </div>
                  <span
                    className={`w-3 h-3 rounded-full ${
                      isActive ? "bg-blue-500" : "bg-gray-300"
                    }`}
                  />
                </div>
              </button>
            );
          })}
        </div>

        {/* Pilihan Jenis Laporan */}
        <div className="bg-white rounded-2xl shadow-md p-5 mb-8">
          <h3 className="text-base sm:text-lg font-semibold text-gray-800 mb-4">
            Jenis Laporan
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {kategoriOptions.map((opt) => {
              const active = kategori === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setKategori(opt.key)}
                  className={`rounded-xl border p-4 text-left shadow-sm transition hover:shadow-md ${
                    active ? "border-blue-500 bg-blue-50" : "border-gray-200 bg-white"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <h2
                        className={`font-semibold text-lg ${
                          active ? "text-blue-600" : "text-gray-800"
                        }`}
                      >
                        {opt.label}
                      </h2>
                      <p className="text-xs text-gray-500 mt-1">{opt.desc}</p>
                    </div>

                    <span
                      className={`w-3 h-3 rounded-full ${
                        active ? "bg-blue-500" : "bg-gray-300"
                      }`}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Filter Tanggal */}
        <div className="bg-white rounded-2xl shadow-md p-5 mb-10">
          <h3 className="text-base sm:text-lg font-semibold text-gray-800 mb-4">
            Filter Periode
          </h3>

          <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center">
            <div className="flex-1">
              <label className="block text-xs font-medium text-gray-500 mb-1">
                {labelTanggal}
              </label>
              <input
                type="date"
                value={tanggal}
                onChange={(e) => setTanggal(e.target.value)}
                className="w-full sm:w-auto px-3 py-2 rounded-lg border border-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-400 focus:border-blue-500 text-sm"
              />
              <p className="text-[11px] text-gray-400 mt-1">
                Untuk mingguan & bulanan, sistem akan otomatis menghitung
                rentang berdasarkan tanggal yang dipilih.
              </p>
            </div>

            <button
              type="button"
              onClick={handleDownload}
              disabled={isDownloading}
              className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-500 to-blue-700 text-white text-sm font-semibold shadow-md hover:opacity-90 disabled:opacity-60 disabled:cursor-not-allowed transition"
            >
              {isDownloading ? (
                <span className="flex items-center gap-2">
                  <span className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  Mengunduh...
                </span>
              ) : (
                "Download PDF"
              )}
            </button>
          </div>
        </div>
{/* ===== TRANSAKSI TERBARU ===== */}
<div className="bg-white rounded-2xl shadow-md p-5 mb-8">
  <div className="flex items-center justify-between mb-4">
    <h3 className="text-base sm:text-lg font-semibold text-gray-800">
      Transaksi Terbaru
    </h3>

    <button
  type="button"
  onClick={() => router.push("/dashboard/detailTrans")}
  className="px-4 py-2 rounded-lg border border-blue-500
    text-blue-600 text-sm font-semibold
    hover:bg-blue-50 transition"
>
  Lihat Semua Transaksi
</button>

  </div>

  {!showPreview && (
    <p className="text-sm text-gray-400">
      Klik tombol di atas untuk menampilkan maksimal 10 transaksi terbaru.
    </p>
  )}

  {showPreview && (
    <div className="space-y-4">
      {transaksiTerbaru.length === 0 ? (
        <p className="text-sm text-slate-400">
          Tidak ada transaksi pada periode ini.
        </p>
      ) : (
        transaksiTerbaru.map((t) => (
          <div
            key={t.id}
            className="rounded-xl border border-slate-200 bg-slate-50 p-4"
          >
            <div className="flex justify-between items-start mb-2">
              <div>
                <p className="font-semibold text-slate-800">
                  Transaksi #{t.id}
                </p>
                <p className="text-xs text-slate-500">
                  {new Date(t.tanggal).toLocaleString("id-ID")}
                </p>
              </div>

              <div className="text-right">
                <p className="font-bold text-blue-600 text-sm">
                  Rp {Number(t.total).toLocaleString("id-ID")}
                </p>
                <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-600 font-semibold">
                  {t.status || "LUNAS"}
                </span>
              </div>
            </div>

            <div className="text-xs text-slate-600 space-y-1 border-t border-slate-200 pt-2">
              {t.items?.map((it: any) => (
                <div key={it.id} className="flex justify-between">
                  <span>
                    {it.qty}× {it.produk?.nama || it.produkDigital?.nama}
                  </span>
                  <span>
                    Rp {Number(it.subtotal).toLocaleString("id-ID")}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ))
      )}
    </div>
  )}
</div>


        {/* (Opsional) Keterangan tambahan */}
        <div className="text-xs text-gray-400">
          PDF berisi: daftar produk yang terjual / pembelian / produk sesuai kategori,
          lengkap dengan ringkasan (total, jumlah transaksi, dan laba/rugi) untuk
          periode yang dipilih.
        </div>
      </div>
    </div>
  );
}
