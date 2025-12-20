"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "react-hot-toast";

type Produk = {
  id: number;
  nama: string;
  hargaBeli: number;
  hargaJual: number;
};

type Vendor = {
  id: number;
  nama: string;
};

type ModalSaldo = {
  id: number;
  saldo: number;
  updatedAt: string;
};

type PPOBBalanceResp = {
  saldo: number;
  updatedAt?: string | null;
};

// tambahkan hargaJual di ItemPembelian
type ItemPembelian = {
  produkId: number | "";
  qty: number | "";
  hargaBeli: number | "";
  hargaJual?: number | ""; // <-- baru: harga jual per item
};

export default function PembelianPage() {
  const [produkList, setProdukList] = useState<Produk[]>([]);
  const [vendorList, setVendorList] = useState<Vendor[]>([]);
  const [vendorId, setVendorId] = useState<number | "">("");
  const [items, setItems] = useState<ItemPembelian[]>([
    { produkId: "", qty: "", hargaBeli: "", hargaJual: "" },
  ]);
  const [saldo, setSaldo] = useState<number>(0);
  const [isSaving, setIsSaving] = useState(false);

  // --- state untuk tambah produk baru dari halaman pembelian ---
  const [showTambahProdukModal, setShowTambahProdukModal] = useState(false);
  const [newProdukNama, setNewProdukNama] = useState("");

  // --- state PPOB topup ---
  const [ppobSaldo, setPpobSaldo] = useState<number | null>(null);
  const [showTopupModal, setShowTopupModal] = useState(false);
  const [topupAmount, setTopupAmount] = useState<number | "">("");
  const [topupNote, setTopupNote] = useState<string>("");
  const [topupLoading, setTopupLoading] = useState(false);

  // load produk, vendor, saldo modal, ppob saldo
  useEffect(() => {
    const load = async () => {
      try {
        const [pRes, vRes, mRes, ppobRes] = await Promise.all([
          fetch("/api/produk"),
          fetch("/api/vendor"),
          fetch("/api/modal"),
          fetch("/api/ppob"), // expects GET /api/ppob returning { saldo, ... }
        ]);

        const p = await pRes.json();
        setProdukList(Array.isArray(p) ? p : []);

        if (vRes.ok) {
          const v = await vRes.json();
          setVendorList(Array.isArray(v) ? v : []);
        }

        if (mRes.ok) {
          const m: ModalSaldo = await mRes.json();
          setSaldo(m?.saldo ?? 0);
        }

        if (ppobRes.ok) {
          const pb: PPOBBalanceResp = await ppobRes.json();
          setPpobSaldo(pb?.saldo ?? 0);
        } else {
          setPpobSaldo(null);
        }
      } catch (err) {
        console.error("Gagal load data pembelian:", err);
        setPpobSaldo(null);
      }
    };
    load();
  }, []);

  const handleItemChange = (
  index: number,
  field: keyof ItemPembelian,
  value: string
) => {
  setItems((prev) =>
    prev.map((it, i) =>
      i === index
        ? {
            ...it,
            // pastikan kita *selalu* menyimpan "" atau Number(...) — tidak pernah undefined
            [field]:
              field === "produkId" || field === "qty" || field === "hargaBeli" || field === "hargaJual"
                ? value === ""
                  ? ""
                  : Number(value)
                : value,
          }
        : it
    )
  );
};

const handleProdukSelect = (index: number, value: string) => {
  const produkId = value === "" ? "" : Number(value);
  const produk = produkList.find((p) => p.id === produkId);

  // ambil default harga dari produk jika ada, kalau tidak -> ""
  const defaultHargaBeli =
    produk && typeof (produk as any).hargaBeli === "number"
      ? (produk as any).hargaBeli
      : "";
  const defaultHargaJual =
    produk && typeof (produk as any).hargaJual === "number"
      ? (produk as any).hargaJual
      : "";

  setItems((prev) =>
    prev.map((it, i) =>
      i === index
        ? {
            ...it,
            produkId,
            // jika item sebelumnya kosong atau 0, isi default; kalau tidak, biarkan nilai yang sudah diisi user
            hargaBeli:
              produk && (it.hargaBeli === "" || it.hargaBeli === 0)
                ? defaultHargaBeli
                : it.hargaBeli ?? "",
            hargaJual:
              produk && (it.hargaJual === "" || it.hargaJual === 0)
                ? defaultHargaJual
                : it.hargaJual ?? "",
          }
        : it
    )
  );
};

  const addRow = () => {
    setItems((prev) => [...prev, { produkId: "", qty: "", hargaBeli: "", hargaJual: "" }]);
  };

  const removeRow = (index: number) => {
    setItems((prev) => prev.filter((_, i) => i !== index));
  };

  const total = items.reduce((sum, it) => {
    const q = Number(it.qty) || 0;
    const h = Number(it.hargaBeli) || 0;
    return sum + q * h;
  }, 0);

  // --- submit pembelian ---
  const handleSubmit = async () => {
    const cleanItems = items
      .filter(
        (it) => it.produkId !== "" && it.qty !== "" && it.hargaBeli !== ""
      )
      .map((it) => ({
        produkId: it.produkId as number,
        qty: Number(it.qty),
        hargaBeli: Number(it.hargaBeli),
        // sertakan hargaJual per item (bisa undefined atau 0 jika belum diisi)
        hargaJual: it.hargaJual === "" || it.hargaJual === undefined ? 0 : Number(it.hargaJual),
      }));

    if (cleanItems.length === 0) {
      alert("Minimal 1 item pembelian harus diisi");
      return;
    }

    if (total > saldo) {
      const lanjut = confirm(
        `Total pembelian (Rp ${total.toLocaleString(
          "id-ID"
        )}) lebih besar dari saldo modal (Rp ${saldo.toLocaleString(
          "id-ID"
        )}). Tetap lanjut?`
      );
      if (!lanjut) return;
    }

    setIsSaving(true);
    try {
      const res = await fetch("/api/pembelian", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          vendorId: vendorId === "" ? null : vendorId,
          items: cleanItems,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        alert(data.error || "Gagal menyimpan pembelian");
        throw new Error(data.error || "Gagal menyimpan pembelian");
      }

      // pembelian sukses — tidak lagi ada popup harga jual
      alert("Pembelian berhasil disimpan!");

      // reset form pembelian
      setItems([{ produkId: "", qty: "", hargaBeli: "", hargaJual: "" }]);
      setVendorId("");

      // update saldo modal
      const modalRes = await fetch("/api/modal");
      if (modalRes.ok) {
        const m: ModalSaldo = await modalRes.json();
        setSaldo(m?.saldo ?? 0);
      }

      // refresh list produk (biar hargaBeli & stok update)
      const pRes = await fetch("/api/produk");
      const p = await pRes.json();
      setProdukList(Array.isArray(p) ? p : []);
    } catch (err) {
      console.error(err);
    } finally {
      setIsSaving(false);
    }
  };

  const fetchPpob = async () => {
    try {
      const res = await fetch("/api/ppob");
      if (!res.ok) throw new Error("Gagal ambil saldo PPOB");

      const data = await res.json();
      setPpobSaldo(data?.saldo ?? 0);
    } catch (err) {
      console.error("fetchPpob error:", err);
      setPpobSaldo(null);
    }
  };

  // ganti handleTopup lama dengan ini
  const handleTopup = async () => {
    if (topupLoading) return;
    setTopupLoading(true);
    try {
      const res = await fetch("/api/pembelian", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          vendorId: null,
          topup: { amount: Number(topupAmount), note: topupNote || null },
        }),
      });

      const json = await res.json();
      if (!res.ok) {
        // tampilkan pesan dari server
        alert(json.error || "Gagal menyimpan topup sebagai pembelian");
        throw new Error(json.error || "Gagal topup");
      }

      // kalau sukses, pembelian (riwayat) sudah tersimpan
      // reload modal saldo & data pembelian jika perlu
      const modalRes = await fetch("/api/modal");
      if (modalRes.ok) {
        const m = await modalRes.json();
        setSaldo(m?.saldo ?? 0);
      }

      // refresh ppob balance (opsional)
      const ppobRes = await fetch("/api/ppob");
      if (ppobRes.ok) {
        const pb = await ppobRes.json();
        setPpobSaldo(pb?.saldo ?? 0);
      }

      // reset form & tutup modal
      setShowTopupModal(false);
      setTopupAmount("");
      setTopupNote("");

      alert("Topup tercatat di riwayat pembelian.");
    } catch (err: any) {
      console.error("Topup error:", err);
      alert(err?.message || "Terjadi kesalahan");
    } finally {
      setTopupLoading(false);
    }
  };

  // --- tambah produk baru (dari halaman pembelian) ---
  const handleCreateProduk = async () => {
    if (!newProdukNama.trim()) {
      alert("Nama produk wajib diisi");
      return;
    }

    try {
      // gunakan FormData karena /api/produk kamu pakai form-data
      const fd = new FormData();
      fd.append("nama", newProdukNama);
      fd.append("hargaBeli", "0"); // nanti diisi oleh pembelian
      fd.append("hargaJual", "0"); // 0 dulu → dianggap belum di-set
      fd.append("stok", "0"); // stok akan naik saat pembelian

      const res = await fetch("/api/produk", {
        method: "POST",
        body: fd,
      });

      const data = await res.json();
      if (!res.ok) {
        alert(data.error || "Gagal menambah produk");
        return;
      }

      // refresh list produk & auto pilih produk baru di baris terakhir
      const pRes = await fetch("/api/produk");
      const p = await pRes.json();
      setProdukList(Array.isArray(p) ? p : []);

      setItems((prev) => {
        const copy = [...prev];
        const lastIndex = copy.length - 1;
        copy[lastIndex] = {
          ...copy[lastIndex],
          produkId: data.id as number,
          hargaBeli: "",
          hargaJual: "",
        };
        return copy;
      });

      setNewProdukNama("");
      setShowTambahProdukModal(false);
    } catch (err) {
      console.error(err);
      alert("Terjadi kesalahan saat menambah produk");
    }
  };

  // --- total subtotal ---
  return (
    <>
      <div className="min-h-screen bg-gray-50 p-4 sm:p-6 lg:p-8">
        <div className="max-w-6xl mx-auto space-y-6">
          {/* Judul halaman */}
          <div className="flex flex-col gap-1">
            <h1 className="text-2xl sm:text-3xl font-bold text-gray-800">
              Pembelian Stok
            </h1>
            <p className="text-sm text-gray-500">
              Catat pembelian barang dari vendor dan update stok produk.
            </p>
          </div>

          {/* Kartu saldo modal */}
          <div className="bg-gradient-to-r from-emerald-500 to-emerald-600 text-white rounded-2xl shadow-lg p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs sm:text-sm uppercase tracking-wide opacity-90">
                Saldo Modal Toko
              </p>
              <p className="mt-2 text-3xl sm:text-4xl font-extrabold">
                Rp {saldo.toLocaleString("id-ID")}
              </p>
            </div>
            <div className="flex flex-col items-start sm:items-end gap-2">
              <div className="flex gap-2">
                <Link
                  href="/dashboard/riwayat"
                  className="inline-flex items-center gap-2 px-3 py-2 rounded-lg 
                      bg-white/20 backdrop-blur-sm border border-white/30 
                      text-sm font-medium text-white shadow 
                      hover:bg-white/30 transition"
                >
                  Riwayat Pembelian
                </Link>

                {/* tombol Top Up PPOB */}
                <button
                  type="button"
                  onClick={() => setShowTopupModal(true)}
                  className="inline-flex items-center gap-2 px-3 py-2 rounded-lg 
                      bg-white/20 backdrop-blur-sm border border-white/30 
                      text-sm font-medium text-white shadow 
                      hover:bg-white/30 transition"
                >
                  Top Up PPOB
                </button>
              </div>

              <div className="text-xs sm:text-sm opacity-90 max-w-xs sm:text-right">
                Total pembelian yang disimpan di bawah akan mengurangi saldo ini
                secara otomatis.
              </div>
            </div>
          </div>

          {/* Form pembelian */}
          <div className="bg-white rounded-2xl shadow-md p-6 space-y-5">
            {/* Baris vendor + total + tombol tambah produk */}
            <div className="flex flex-col gap-4">
              <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-end justify-between">
                <div className="flex-1">
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Vendor (opsional)
                  </label>
                  <select
                    value={vendorId}
                    onChange={(e) =>
                      setVendorId(
                        e.target.value === "" ? "" : Number(e.target.value)
                      )
                    }
                    className="w-full sm:w-80 border border-gray-400 bg-white rounded-lg px-3 py-2 text-sm text-gray-800
                               focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  >
                    <option value="">- Tanpa vendor -</option>
                    {vendorList.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.nama}
                      </option>
                    ))}
                  </select>
                  <p className="mt-1 text-xs text-gray-400">
                    Pilih vendor jika pembelian dilakukan dari pemasok
                    tertentu.
                  </p>
                </div>

                <div className="flex flex-col items-start sm:items-end gap-2">
                  <div className="text-sm text-gray-600">
                    <span className="mr-1">Total:</span>
                    <span className="text-lg font-semibold text-blue-600">
                      Rp {total.toLocaleString("id-ID")}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowTambahProdukModal(true)}
                    className="inline-flex items-center gap-2 text-xs sm:text-sm px-3 py-1.5 rounded-lg border border-dashed border-blue-400 text-blue-600 hover:bg-blue-50"
                  >
                    + Tambah Produk Baru
                  </button>
                </div>
              </div>
            </div>

            {/* Tabel item pembelian */}
            <div className="overflow-x-auto mt-2">
              <table className="w-full text-sm border border-gray-200 rounded-xl overflow-hidden">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-semibold tracking-wide text-gray-700 uppercase">
                      Produk
                    </th>
                    <th className="px-4 py-3 text-right text-xs font-semibold tracking-wide text-gray-700 uppercase">
                      Qty
                    </th>
                    <th className="px-4 py-3 text-right text-xs font-semibold tracking-wide text-gray-700 uppercase">
                      Harga Beli
                    </th>

                    {/* kolom baru: Harga Jual per item */}
                    <th className="px-4 py-3 text-right text-xs font-semibold tracking-wide text-gray-700 uppercase">
                      Harga Jual
                    </th>

                    <th className="px-4 py-3 text-right text-xs font-semibold tracking-wide text-gray-700 uppercase">
                      Subtotal
                    </th>
                    <th className="px-4 py-3" />
                  </tr>
                </thead>
                <tbody>
                  {items.map((it, i) => {
                    const qty = Number(it.qty) || 0;
                    const hb = Number(it.hargaBeli) || 0;
                    const sub = qty * hb;

                    return (
                      <tr
                        key={i}
                        className="border-t border-gray-100 hover:bg-gray-50 transition"
                      >
                        <td className="px-4 py-2">
                          <select
                            value={it.produkId}
                            onChange={(e) =>
                              handleProdukSelect(i, e.target.value)
                            }
                            className="w-full border border-gray-300 bg-white rounded-lg px-2 py-1.5 text-sm text-gray-800
                                       focus:outline-none focus:ring-1 focus:ring-blue-400 focus:border-blue-400"
                          >
                            <option value="">Pilih produk</option>
                            {produkList.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.nama}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-4 py-2 text-right">
                          <input
                            type="number"
                            min={0}
                            className="w-20 border border-gray-300 bg-white rounded-lg px-2 py-1.5 text-right text-sm text-gray-800
                                       focus:outline-none focus:ring-1 focus:ring-blue-400 focus:border-blue-400"
                            value={it.qty}
                            onChange={(e) =>
                              handleItemChange(i, "qty", e.target.value)
                            }
                          />
                        </td>
                        <td className="px-4 py-2 text-right">
                          <input
                            type="number"
                            min={0}
                            className="w-28 border border-gray-300 bg-white rounded-lg px-2 py-1.5 text-right text-sm text-gray-800
                                       focus:outline-none focus:ring-1 focus:ring-blue-400 focus:border-blue-400"
                            value={it.hargaBeli}
                            onChange={(e) =>
                              handleItemChange(i, "hargaBeli", e.target.value)
                            }
                          />
                        </td>

                        {/* input harga jual per item */}
                        <td className="px-4 py-2 text-right">
                          <input
                            type="number"
                            min={0}
                            className="w-28 border border-gray-300 bg-white rounded-lg px-2 py-1.5 text-right text-sm text-gray-800
                                       focus:outline-none focus:ring-1 focus:ring-blue-400 focus:border-blue-400"
                            value={it.hargaJual ?? ""}
                            onChange={(e) =>
                              handleItemChange(i, "hargaJual", e.target.value)
                            }
                          />
                        </td>

                        <td className="px-4 py-2 text-right text-gray-700">
                          Rp {sub.toLocaleString("id-ID")}
                        </td>
                        <td className="px-4 py-2 text-center">
                          {items.length > 1 && (
                            <button
                              type="button"
                              onClick={() => removeRow(i)}
                              className="text-xs text-red-500 hover:underline"
                            >
                              Hapus
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}

                  {items.length === 0 && (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-4 py-6 text-center text-gray-400 text-xs"
                      >
                        Belum ada baris item. Klik &quot;Tambah baris&quot; untuk
                        mulai mengisi pembelian.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Tombol tambah baris */}
            <button
              type="button"
              onClick={addRow}
              className="mt-3 text-sm text-blue-600 hover:underline"
            >
              + Tambah baris
            </button>

            {/* Tombol submit */}
            <div className="flex justify-end mt-4">
              <button
                disabled={isSaving}
                onClick={handleSubmit}
                className="bg-gradient-to-r from-blue-500 to-blue-700 text-white px-4 py-2 rounded-lg shadow-md hover:from-blue-600 hover:to-blue-800 transition duration-200 flex items-center gap-2 disabled:cursor-not-allowed"
              >
                {isSaving ? "Menyimpan..." : "Simpan Pembelian"}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Modal: tambah produk baru */}
      {showTambahProdukModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 px-4">
          <div className="bg-white w-full max-w-sm rounded-2xl shadow-xl p-6">
            <h2 className="text-lg font-semibold text-gray-800 mb-3">
              Tambah Produk Baru
            </h2>
            <p className="text-xs text-gray-500 mb-4">
              Produk baru akan dibuat dengan harga beli 0 dan harga jual 0.
              Harga beli akan mengikuti transaksi pembelian, dan harga jual
              bisa diatur nanti.
            </p>
            <input
              type="text"
              value={newProdukNama}
              onChange={(e) => setNewProdukNama(e.target.value)}
              placeholder="Nama produk"
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm mb-4
                         focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                className="px-4 py-2 rounded-lg text-sm bg-gray-200 text-gray-700 hover:bg-gray-300"
                onClick={() => {
                  setShowTambahProdukModal(false);
                  setNewProdukNama("");
                }}
              >
                Batal
              </button>
              <button
                type="button"
                className="px-4 py-2 rounded-lg text-sm bg-blue-600 text-white hover:bg-blue-700"
                onClick={handleCreateProduk}
              >
                Simpan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Top Up PPOB */}
      {showTopupModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 px-4">
          <div className="bg-white w-full max-w-md rounded-2xl shadow-xl p-6">
            <h2 className="text-lg font-semibold text-gray-800 mb-3">
              Top Up Saldo PPOB
            </h2>
            <p className="text-sm text-gray-500 mb-4">
              Top up saldo PPOB akan tercatat juga di riwayat pembelian.
            </p>

            <label className="block text-xs text-gray-600 mb-1">Nominal (Rp)</label>
            <input
              type="number"
              min={1}
              value={topupAmount}
              onChange={(e) => setTopupAmount(e.target.value === "" ? "" : Number(e.target.value))}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm mb-3 focus:outline-none"
              placeholder="Contoh: 100000"
            />

            <label className="block text-xs text-gray-600 mb-1">Catatan (opsional)</label>
            <input
              type="text"
              value={topupNote}
              onChange={(e) => setTopupNote(e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm mb-4 focus:outline-none"
              placeholder="Mis. Topup kas harian"
            />

            <div className="flex justify-end gap-2">
              <button
                className="px-4 py-2 rounded-lg bg-gray-200 text-gray-700"
                onClick={() => {
                  setShowTopupModal(false);
                  setTopupAmount("");
                  setTopupNote("");
                }}
              >
                Batal
              </button>

              <button
                disabled={topupLoading}
                onClick={() => {
                  if (!topupLoading) handleTopup(); // 🔒 guard tambahan
                }}
                className="px-4 py-2 rounded-lg bg-yellow-500 text-white disabled:opacity-60"
              >
                {topupLoading ? "Memproses..." : "Top Up & Simpan Riwayat"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
