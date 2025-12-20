"use client";

import { useEffect, useState } from "react";

type Produk = {
  id: number;
  nama: string;
  hargaJual: number;
  stok: number;
  // hargaBeli kadang tersedia di API (dipakai untuk perhitungan PPOB)
  hargaBeli?: number;
  type: "FISIK" | "DIGITAL";
};

type CartItem = {
  produk: Produk;
  qty: number;
};

type TransaksiItem = {
  id: number;
  qty: number;
  hargaSatuan: number;
  subtotal: number;
  produk: Produk;
  produkDigital?: {
    id: number;
    nama: string;
  };
};

type Transaksi = {
  id: number;
  tanggal: string;
  total: number;
  metodeBayar: string | null;
  status: string | null;
  items: TransaksiItem[];
};

export default function TransaksiPage() {
  const [produkList, setProdukList] = useState<Produk[]>([]);
  const [selectedProdukKey, setSelectedProdukKey] = useState<string>("");
  const [qty, setQty] = useState<number>(1);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [metodeBayar, setMetodeBayar] = useState<string>("TUNAI");
  const [transaksiList, setTransaksiList] = useState<Transaksi[]>([]);
  const [loading, setLoading] = useState(false);

 const fetchProduk = async () => {
  try {
    const [fisikRes, digitalRes] = await Promise.all([
      fetch("/api/produk"),
      fetch("/api/produk-digital"),
    ]);

    const fisik = await fisikRes.json();
    const digital = await digitalRes.json();

    const normalizedFisik = fisik.map((p: any) => ({
  id: p.id,
  nama: p.nama,
  hargaJual: p.hargaJualTerakhir ?? 0, // ✅ AMBIL FIELD YANG BENAR
  stok: p.stok ?? 0,
  type: "FISIK",
}));


    const normalizedDigital = digital.map((d: any) => ({
      id: d.id,
      nama: d.nama,
      hargaJual: d.hargaJual,
      hargaBeli: d.hargaBeli,
      type: "DIGITAL",
    }));

    setProdukList([...normalizedFisik, ...normalizedDigital]);
  } catch (err) {
    console.error("Gagal ambil produk", err);
  }
};



const fetchTransaksi = async () => {
  try {
    const res = await fetch("/api/transaksi");
    const data = await res.json();
    const normalized = Array.isArray(data) ? data.map((t: any) => ({
      ...t,
      total: typeof t.total === "number" ? t.total : 0,
      items: Array.isArray(t.items) ? t.items.map((it: any) => ({
        ...it,
        hargaSatuan: typeof it.hargaSatuan === "number" ? it.hargaSatuan : 0,
        subtotal: typeof it.subtotal === "number" ? it.subtotal : 0,
        produk: {
          ...it.produk,
          hargaJual: typeof it.produk?.hargaJual === "number" ? it.produk.hargaJual : 0,
          stok: typeof it.produk?.stok === "number" ? it.produk.stok : 0,
        }
      })) : [],
    })) : [];
    setTransaksiList(normalized);
  } catch (err) {
    console.error("Gagal ambil transaksi", err);
  }
};


  useEffect(() => {
    fetchProduk();
    fetchTransaksi();
  }, []);

const selectedProduk = produkList.find(
  (p) => `${p.type}-${p.id}` === selectedProdukKey
);

  // --- Tambah ke keranjang ---
  const handleAddToCart = () => {
    if (!selectedProduk || qty <= 0) return;

    setCart((prev) => {
      const existing = prev.find(
        (c) =>
          c.produk.id === selectedProduk.id &&
          c.produk.type === selectedProduk.type
      );

      if (existing) {
        return prev.map((c) =>
          c.produk.id === selectedProduk.id &&
          c.produk.type === selectedProduk.type
            ? { ...c, qty: c.qty + qty }
            : c
        );

      }
      return [...prev, { produk: selectedProduk, qty }];
    });

    setSelectedProdukKey("");

    setQty(1);
  };

  const handleRemoveCartItem = (id: number, type: "FISIK" | "DIGITAL") => {
  setCart((prev) =>
    prev.filter((c) => !(c.produk.id === id && c.produk.type === type))
  );
};


  const totalBayar = cart.reduce(
    (sum, item) => sum + item.produk.hargaJual * item.qty,
    0
  );
  const hasDigital = cart.some(c => c.produk.type === "DIGITAL");

  // if (hasDigital && metodeBayar !== "PPOB") {
  //   alert("Produk digital hanya bisa dibayar menggunakan PPOB");
  //   setLoading(false);
  //   return;
  // }


  // ===========================
  // HANDLE SUBMIT TRANSAKSI (DENGAN PPOB SUPPORT)
  // ===========================
  const handleSubmitTransaksi = async () => {
  if (cart.length === 0) {
    alert("Keranjang kosong");
    return;
  }

  // guard double submit
  if (loading) return;

  setLoading(true);
  try {
    // prepare items payload
    const itemsPayload = cart.map((c) => ({
      type: c.produk.type,        // <== BARU
      produkId: c.produk.id,
      qty: c.qty,
    }));


   

    // lanjut simpan transaksi (server akan menyimpan items, update stok sesuai aturan server)
    const payload = {
      metodeBayar,
      status: "LUNAS",
      items: itemsPayload,
    };

    const res = await fetch("/api/transaksi", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const errBody = await res.json().catch(() => null);
      console.error("Gagal simpan transaksi:", errBody);
      alert(errBody?.error || "Gagal menyimpan transaksi");
      return;
    }

    // berhasil
    const saved = await res.json();
    console.log("Transaksi tersimpan:", saved);
    alert("Transaksi berhasil disimpan!");

    setCart([]);
    setMetodeBayar("TUNAI");
    fetchTransaksi();
  } catch (err) {
    console.error("Error simpan transaksi", err);
    alert((err as any)?.message || "Terjadi kesalahan");
  } finally {
    setLoading(false);
  }
};

 // terima number | undefined | null dan kembalikan string aman
const formatRupiah = (n?: number | null) => {
  if (typeof n !== "number" || !Number.isFinite(n)) {
    return "Rp 0";
    // atau return "—" jika ingin menampilkan tanda kosong: return "—";
  }
  return n.toLocaleString("id-ID", { style: "currency", currency: "IDR" });
};

const formatTanggal = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleString("id-ID", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }) : "—";


  return (
    <main className="min-h-screen bg-gray-50 p-4 sm:p-6 lg:p-8">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-2">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-gray-800">
              Transaksi Penjualan
            </h1>
            <p className="text-sm text-gray-500">
              Kasir dapat menambah transaksi dan melihat riwayat.
            </p>
          </div>
        </div>

        {/* ----------------- FORM TRANSAKSI / KASIR ----------------- */}
        <section className="grid md:grid-cols-3 gap-6">
          {/* Pilih Produk */}
          <div className="md:col-span-2 bg-white rounded-2xl shadow-md border border-slate-100 p-5 space-y-4">
            <h2 className="text-lg font-semibold text-gray-800 mb-2">
              Tambah Item
            </h2>

            <div className="grid sm:grid-cols-3 gap-3 items-end">
              {/* Select produk */}
              <div className="sm:col-span-2">
                <label className="text-xs font-semibold text-slate-500 uppercase">
                  Produk
                </label>
                <select
  value={selectedProdukKey}
  onChange={(e) => setSelectedProdukKey(e.target.value)}
  className="
    mt-1 w-full rounded-lg
    border border-slate-300
    bg-white
    px-3 py-2
    text-slate-800 text-sm
    focus:outline-none
    focus:ring-2 focus:ring-blue-300
  "
>


                  <option value="" disabled>
  Pilih produk...
</option>

                  {produkList.map((p) => (
                    <option key={`${p.type}-${p.id}`} value={`${p.type}-${p.id}`}>
                      [{p.type}] {p.nama} — {formatRupiah(p.hargaJual)}
                      {p.type === "FISIK" ? ` (Stok: ${p.stok})` : ""}
                    </option>

                  ))}
                </select>
              </div>

              {/* Qty */}
              <div>
                <label className="text-xs font-semibold text-slate-500 uppercase">
                  Qty
                </label>
                <input
                  type="number"
                  min={1}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300"
                  value={qty}
                  onChange={(e) => setQty(Number(e.target.value))}
                />
              </div>
            </div>

            <button
              type="button"
              onClick={handleAddToCart}
              className="bg-gradient-to-r from-blue-500 to-blue-700 text-white px-4 py-2 rounded-lg shadow-md hover:from-blue-600 hover:to-blue-800 transition duration-200 flex items-center gap-6"
            >
              + Tambah ke Keranjang
            </button>

            {/* Keranjang */}
            <div className="mt-4 border-t border-slate-100 pt-4">
              <h3 className="text-sm font-semibold text-slate-700 mb-2">
                Keranjang
              </h3>

              {cart.length === 0 ? (
                <p className="text-sm text-slate-400">
                  Belum ada item. Pilih produk dan klik tambah.
                </p>
              ) : (
                <div className="space-y-2">
                  {cart.map((item) => (
                    <div
                      key={`${item.produk.type}-${item.produk.id}`}
                      className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-sm"
                    >
                      <div>
                        <p className="font-medium text-slate-800">
                          {item.produk.nama}
                        </p>
                        <p className="text-xs text-slate-500">
                          {item.qty} x {formatRupiah(item.produk.hargaJual)}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-semibold text-blue-600">
                          {formatRupiah(item.produk.hargaJual * item.qty)}
                        </p>
                        <button
                          type="button"
                          onClick={() => handleRemoveCartItem(item.produk.id, item.produk.type)}
                          className="mt-1 text-[11px] text-red-500 hover:underline"
                        >
                          Hapus
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Ringkasan & Metode Bayar */}
          <div className="bg-white rounded-2xl shadow-md border border-slate-100 p-5 space-y-4">
            <h2 className="text-lg font-semibold text-gray-800 mb-2">
              Ringkasan Pembayaran
            </h2>

            <div>
              <label className="text-xs font-semibold text-slate-500 uppercase">
                Metode Bayar
              </label>
              <select
                className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50  text-slate-500 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300"
                value={metodeBayar}
                onChange={(e) => setMetodeBayar(e.target.value)}
              >
                <option value="TUNAI">Tunai</option>
                <option value="TRANSFER">Transfer</option>
                <option value="QRIS">QRIS</option>
              </select>
            </div>

            <div className="mt-2 border-t border-slate-100 pt-4 flex justify-between items-center">
              <span className="text-sm text-slate-500">Total Bayar</span>
              <span className="text-xl font-extrabold text-blue-600">
                {formatRupiah(totalBayar)}
              </span>
            </div>

            <button
              type="button"
              disabled={loading || cart.length === 0}
              onClick={handleSubmitTransaksi}
              className={`w-full mt-2 py-2.5 rounded-lg text-sm font-semibold text-white shadow-md
                ${
                  loading || cart.length === 0
                    ? "bg-slate-300 cursor-not-allowed"
                    : "bg-gradient-to-r from-blue-500 to-blue-700 hover:opacity-90"
                }`}
            >
              {loading ? "Menyimpan..." : "Simpan Transaksi"}
            </button>
          </div>
        </section>

        {/* ----------------- RIWAYAT TRANSAKSI -----------------
        <section className="bg-white rounded-2xl shadow-md border border-slate-100 p-5">
          <h2 className="text-lg font-semibold text-gray-800 mb-3">
            Transaksi Terbaru
          </h2>

          {transaksiList.length === 0 ? (
            <p className="text-sm text-slate-400">
              Belum ada transaksi tercatat.
            </p>
          ) : (
            <div className="space-y-3">
              {transaksiList.map((t) => (
                <div
                  key={t.id}
                  className="rounded-xl border border-slate-100 bg-slate-50/60 px-4 py-3 text-sm"
                >
                  <div className="flex justify-between items-center mb-1.5">
                    <div>
                      <p className="font-semibold text-slate-800">
                        #{t.id} — {formatRupiah(t.total)}
                      </p>
                      <p className="text-xs text-slate-500">
                        {formatTanggal(t.tanggal)}
                      </p>
                    </div>
                    <span className="text-xs px-2 py-1 rounded-full bg-emerald-50 text-emerald-600 font-semibold">
                      {t.status || "LUNAS"}
                    </span>
                  </div>
                  <div className="text-xs text-slate-600">
                    {t.items.map((it) => (
                      <div key={it.id}>
                        {it.qty}x {it.produk?.nama || it.produkDigital?.nama} @{" "}
                        {formatRupiah(it.hargaSatuan)} ={" "}
                        {formatRupiah(it.subtotal)}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section> */}
      </div>
    </main>
  );
}
