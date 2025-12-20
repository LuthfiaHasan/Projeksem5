"use client";

import { useEffect, useState } from "react";
import { toast, Toaster } from "react-hot-toast";
import Link from "next/link";

type Produk = {
  id: number;
  nama: string;
  hargaBeliTerakhir?: number | null;
  hargaJualTerakhir?: number | null;
  stok?: number | null;
  image?: string | null;
};


type ModalMode = "create" | "edit" | "detail";

type ActiveTab = "fisik" | "digital";

type ProdukDigital = {
  id: number;
  nama: string;
  hargaBeli: number;
  hargaJual: number;
  stok: number;
  image?: string | null;
};


export default function ManajemenProduk() {
  const [produkList, setProdukList] = useState<Produk[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editProduk, setEditProduk] = useState<Produk | null>(null);
  const [formData, setFormData] = useState<Partial<Produk>>({});
  const [modalMode, setModalMode] = useState<ModalMode>("create");
  const [imageFile, setImageFile] = useState<File | null>(null);

  // PPOB state
  const [ppobSaldo, setPpobSaldo] = useState<number | null>(null);
  const [ppobLoading, setPpobLoading] = useState(false);

  // Topup modal state (fixes you requested)
  const [showTopupModal, setShowTopupModal] = useState(false);
  const [topupAmount, setTopupAmount] = useState<number | "">("");
  const [topupNote, setTopupNote] = useState<string>("");
  const [topupLoading, setTopupLoading] = useState(false);

  const isDetail = modalMode === "detail";

  // ===== TAB =====
const [activeTab, setActiveTab] = useState<ActiveTab>("fisik");

// ===== PRODUK DIGITAL STATE =====
const [produkDigital, setProdukDigital] = useState<ProdukDigital[]>([]);
const [digitalModalOpen, setDigitalModalOpen] = useState(false);
const [digitalForm, setDigitalForm] = useState<Partial<ProdukDigital>>({});
const [digitalEditId, setDigitalEditId] = useState<number | null>(null);

const fetchProdukDigital = async () => {
  try {
    const res = await fetch("/api/produk-digital");
    const data = await res.json();
    setProdukDigital(Array.isArray(data) ? data : []);
  } catch (err) {
    toast.error("Gagal memuat produk digital");
  }
};

  // ==== GET DATA ====
  const fetchPpob = async () => {
    try {
      setPpobLoading(true);
      const res = await fetch("/api/ppob");
      if (!res.ok) throw new Error("Gagal ambil saldo PPOB");
      const j = await res.json();
      setPpobSaldo(typeof j.saldo === "number" ? j.saldo : Number(j.saldo ?? 0));
    } catch (err) {
      console.error("fetchPpob error", err);
      setPpobSaldo(null);
      toast.error("Gagal mengambil saldo PPOB");
    } finally {
      setPpobLoading(false);
    }
  };

  const fetchProduk = async () => {
    try {
      const res = await fetch("/api/produk");
      const data = await res.json();
      setProdukList(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error("Gagal memuat produk", err);
      toast.error("Gagal memuat data produk");
    }
  };

  useEffect(() => {
    fetchProduk();
    fetchProdukDigital();
    fetchPpob();
  }, []);

  const openCreateModal = () => {
    setModalMode("create");
    setEditProduk(null);
    setFormData({});
    setImageFile(null);
    setIsModalOpen(true);
  };

  const openEditModal = (produk: Produk) => {
    setModalMode("edit");
    setEditProduk(produk);
    setFormData(produk);
    setImageFile(null);
    setIsModalOpen(true);
  };

  const openDetailModal = (produk: Produk) => {
    setModalMode("detail");
    setEditProduk(produk);
    setFormData(produk);
    setImageFile(null);
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setFormData({});
    setEditProduk(null);
    setImageFile(null);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;

    setFormData((prev) => ({
      ...prev,
      [name]: name === "nama" ? value : Number(value),
    }));
  };

  // ==== SUBMIT FORM (CREATE / UPDATE) ====
  const handleSubmit = async () => {
    if (isDetail) return;

    // ------ Perubahan: saat create -> hanya cek nama; hargaJual & stok diisi lewat pembelian ------
    if (modalMode === "create") {
      if (!formData.nama || !formData.nama.trim()) {
        toast.error("Nama produk wajib diisi!");
        return;
      }
    } else {
      // edit: tetap cek nama; jika admin ingin ubah harga/stok, biarkan seperti sebelumnya
      if (!formData.nama || !formData.nama.trim()) {
        toast.error("Nama produk wajib diisi!");
        return;
      }
      // jika kamu tetap ingin memaksa hargaJual/stok saat edit, bisa diaktifkan di sini.
    }

    try {
      const fd = new FormData();
      fd.append("nama", String(formData.nama || ""));

      // Hanya sertakan hargaJual & stok ketika sedang EDIT (agar tidak mengirimnya saat create)
      if (modalMode === "edit") {
        // fallback ke 0 kalau undefined — tapi biasanya editProduk mengisi nilai ini
        fd.append("hargaJual", String(formData.hargaJualTerakhir ?? 0));
        fd.append("stok", String(formData.stok ?? 0));
      }

      if (imageFile) {
        fd.append("image", imageFile);
      }

      let res: Response;

      if (modalMode === "edit" && editProduk) {
        res = await fetch(`/api/produk?id=${editProduk.id}`, {
          method: "PUT",
          body: fd,
        });
      } else {
        // create: hanya kirim nama (+ image jika ada)
        res = await fetch("/api/produk", {
          method: "POST",
          body: fd,
        });
      }

      if (!res.ok) throw new Error("Gagal menyimpan produk");

      toast.success(
        modalMode === "edit"
          ? "Produk berhasil diperbarui!"
          : "Produk berhasil ditambahkan!"
      );

      await fetchProduk();
      handleCloseModal();
    } catch (err) {
      console.error(err);
      toast.error("Terjadi kesalahan saat menyimpan produk");
    }
  };

  // ==== HAPUS ====
  const handleHapus = async (id: number) => {
    if (!confirm("Yakin ingin menghapus produk ini?")) return;

    try {
      const res = await fetch(`/api/produk?id=${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Gagal hapus");

      toast.success("Produk berhasil dihapus!");
      fetchProduk();
    } catch (err) {
      console.error(err);
      toast.error("Gagal menghapus produk");
    }
  };

  // ==== HANDLE TOPUP PPOB ====
  const handleTopup = async () => {
    try {
      setTopupLoading(true);

      const res = await fetch("/api/ppob", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "topup",    // WAJIB!
          amount: Number(topupAmount),
          note: topupNote || null,
        }),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.error);

      await fetchPpob(); // refresh saldo di UI

      setShowTopupModal(false);
      setTopupAmount("");
      setTopupNote("");

    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setTopupLoading(false);
    }
  };
  return (
    <>
      <div className="min-h-screen bg-gray-50 p-4 sm:p-6 lg:p-8">
        <Toaster position="top-right" />

        <div className="max-w-7xl mx-auto">
          {/* PPOB CARD — moved ABOVE the title */}
          <div className="mb-8">
            <div
              className="w-full rounded-2xl shadow-2xl p-6 flex items-center justify-between"
              style={{
                background:
                  "linear-gradient(90deg, #1e90ff 0%, #2563eb 40%, #1e40af 100%)",
                color: "white",
              }}
            >
              <div>
                <div className="text-sm uppercase tracking-wide opacity-90">
                  Saldo PPOB
                </div>
                <div className="mt-3 text-4xl font-extrabold leading-tight">
                  {ppobLoading ? "Memuat..." : ppobSaldo === null ? "—" : `Rp ${ppobSaldo.toLocaleString("id-ID")}`}
                </div>
                <div className="mt-1 text-sm opacity-90">
                  Saldo untuk transaksi pulsa, token, dan layanan PPOB.
                </div>
              </div>

              <div className="flex items-center gap-3">
                <button
                  onClick={fetchPpob}
                  className="px-3 py-2 rounded-md bg-white/20 hover:bg-white/30 text-sm font-medium"
                >
                  Refresh
                </button>

                <button
                  onClick={() => setShowTopupModal(true)}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white text-blue-700 font-semibold shadow hover:scale-[1.02] transition"
                >
                  + Tambah / Top Up PPOB
                </button>
              </div>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-10">

            {/* TOTAL PRODUK FISIK */}
            <div
              className="relative overflow-hidden rounded-3xl p-6
                        bg-gradient-to-br from-blue-500 via-blue-600 to-blue-700
                        text-white shadow-xl
                        hover:shadow-2xl hover:scale-[1.015]
                        transition-all duration-300"
            >
              {/* Decorative blur */}
              <div className="absolute -top-10 -right-10 w-32 h-32 bg-white/20 rounded-full blur-3xl" />

              <div className="relative flex items-center justify-between">
                <div>
                  <div className="text-sm uppercase tracking-widest opacity-90">
                    Total Produk Fisik
                  </div>

                  <div className="mt-3 text-4xl md:text-5xl font-extrabold leading-tight">
                    {produkList.length}
                  </div>

                  <div className="mt-1 text-xs opacity-80">
                    Produk tersimpan di gudang
                  </div>
                </div>

                <div
            className="w-14 h-14 rounded-2xl bg-white/20
                      flex items-center justify-center
                      backdrop-blur-sm"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="w-7 h-7 text-white"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={1.8}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-14l-8-4m8 4v14m0 0l8-4m-8 4l-8-4"
              />
            </svg>
          </div>

              </div>
            </div>

            {/* TOTAL PRODUK DIGITAL */}
            <div
              className="relative overflow-hidden rounded-3xl p-6
                        bg-gradient-to-br from-emerald-500 via-green-600 to-emerald-700
                        text-white shadow-xl
                        hover:shadow-2xl hover:scale-[1.015]
                        transition-all duration-300"
            >
              {/* Decorative blur */}
              <div className="absolute -bottom-10 -left-10 w-32 h-32 bg-white/20 rounded-full blur-3xl" />

              <div className="relative flex items-center justify-between">
                <div>
                  <div className="text-sm uppercase tracking-widest opacity-90">
                    Total Produk Digital
                  </div>

                  <div className="mt-3 text-4xl md:text-5xl font-extrabold leading-tight">
                    {produkDigital.length}
                  </div>

                  <div className="mt-1 text-xs opacity-80">
                    Produk non-fisik & layanan
                  </div>
                </div>

                <div
            className="w-14 h-14 rounded-2xl bg-white/20
                      flex items-center justify-center
                      backdrop-blur-sm"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="w-7 h-7 text-white"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={1.8}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M9 3v2m6-2v2M9 19v2m6-2v2M5 9H3m18 0h-2M5 15H3m18 0h-2M7 7h10v10H7V7z"
              />
            </svg>
          </div>

              </div>
            </div>

          </div>


          {/* Header (title + add product) — kept below card */}
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold text-gray-800">
                Manajemen Produk
              </h1>
              <p className="text-sm text-gray-500 mt-1">Kelola daftar produk & stok.</p>
            </div>

            <div className="flex items-center gap-3">
              {activeTab === "fisik" && (
              <button
                onClick={openCreateModal}
                className="bg-gradient-to-r from-blue-500 to-blue-700 text-white px-4 py-2 rounded-lg shadow-md hover:from-blue-600 hover:to-blue-800 transition duration-200 flex items-center gap-2"
              >
                <svg
                  className="w-5 h-5"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                    d="M12 4v16m8-8H4"
                  />
                </svg>
                Tambah Produk
              </button>
              )}
            </div>

          </div>
          <div className="flex gap-2 mb-6">
            <button
              onClick={() => setActiveTab("fisik")}
              className={`px-4 py-2 rounded-lg text-sm font-medium
                ${activeTab === "fisik"
                  ? "bg-blue-600 text-white"
                  : "bg-gray-200 text-gray-700 hover:bg-gray-300"}
              `}
            >
              Produk Fisik
            </button>

            <button
              onClick={() => setActiveTab("digital")}
              className={`px-4 py-2 rounded-lg text-sm font-medium
                ${activeTab === "digital"
                  ? "bg-blue-600 text-white"
                  : "bg-gray-200 text-gray-700 hover:bg-gray-300"}
              `}
            >
              Produk Digital
            </button>
          </div>


          {/* Tabel Fisik */}
          {activeTab === "fisik" && (
          <div className="bg-white rounded-xl shadow-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="bg-gray-100 text-gray-600 text-sm uppercase tracking-wide">
                    <th className="p-4 text-left font-semibold">No</th>
                    <th className="p-4 text-left font-semibold">Nama Produk</th>
                    <th className="p-4 text-left font-semibold">Harga Beli</th>
                    <th className="p-4 text-left font-semibold">Harga Jual</th>
                    <th className="p-4 text-left font-semibold">Stok</th>
                    <th className="p-4 text-left font-semibold">Gambar</th>
                    <th className="p-4 text-center font-semibold">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {produkList.map((produk, index) => (
                    <tr
                      key={produk.id}
                      className="border-b border-gray-200 hover:bg-gray-50 transition duration-150"
                    >
                      <td className="p-4 text-gray-700">{index + 1}</td>
                      <td className="p-4 text-gray-700">{produk.nama}</td>
                     <td className="p-4 text-gray-700">
                        {typeof produk.hargaBeliTerakhir === "number"
                          ? `Rp ${produk.hargaBeliTerakhir.toLocaleString("id-ID")}`
                          : <span className="text-xs text-gray-400 italic">Belum ada</span>}
                      </td>

                      <td className="p-4 text-gray-700">
                        {typeof produk.hargaJualTerakhir === "number"
                          ? `Rp ${produk.hargaJualTerakhir.toLocaleString("id-ID")}`
                          : <span className="text-xs text-gray-400 italic">Belum ada</span>}
                      </td>

                      <td className="p-4 text-gray-700">{produk.stok ?? 0}</td>
                      <td className="p-4 text-gray-700">
                        {produk.image ? (
                          <img
                            src={produk.image}
                            alt={produk.nama}
                            className="h-10 w-10 rounded object-cover border"
                          />
                        ) : (
                          <span className="text-xs text-gray-400 italic">
                            Tidak ada gambar
                          </span>
                        )}
                      </td>
                      <td className="p-4 text-center">
                        <div className="flex justify-center gap-2">
                          <button
                            onClick={() => openDetailModal(produk)}
                            className="bg-green-100 text-green-700 px-3 py-1 rounded-md hover:bg-green-200 text-sm transition duration-200"
                          >
                            Detail
                          </button>
                          <button
                            onClick={() => openEditModal(produk)}
                            className="bg-blue-100 text-blue-600 px-3 py-1 rounded-md hover:bg-blue-200 text-sm transition duration-200"
                          >
                            Edit
                          </button>
                          <button
                            onClick={() => handleHapus(produk.id)}
                            className="bg-red-100 text-red-600 px-3 py-1 rounded-md hover:bg-red-200 text-sm transition duration-200"
                          >
                            Hapus
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}

                  {produkList.length === 0 && (
                    <tr>
                      <td
                        colSpan={7}
                        className="p-6 text-center text-gray-500 text-sm"
                      >
                        Belum ada data produk.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
          )}
          {/* Tabel Digital */}
          {activeTab === "digital" && (
  <div className="bg-white rounded-xl shadow-lg overflow-hidden">
    {/* Header tombol (sama gaya dengan fisik) */}
    <div className="flex justify-end p-4">
      <button
        onClick={() => {
          setDigitalForm({});
          setDigitalEditId(null);
          setDigitalModalOpen(true);
        }}
        className="bg-gradient-to-r from-green-500 to-green-700
                   text-white px-4 py-2 rounded-lg shadow-md
                   hover:from-green-600 hover:to-green-800
                   transition duration-200 flex items-center gap-2"
      >
        + Tambah Produk Digital
      </button>
    </div>

    <div className="overflow-x-auto">
      <table className="w-full">
        <thead>
          <tr className="bg-gray-100 text-gray-600 text-sm uppercase tracking-wide">
            <th className="p-4 text-left font-semibold">No</th>
            <th className="p-4 text-left font-semibold">Nama Produk</th>
            <th className="p-4 text-left font-semibold">Harga Beli</th>
            <th className="p-4 text-left font-semibold">Harga Jual</th>
            <th className="p-4 text-center font-semibold">Aksi</th>
          </tr>
        </thead>

        <tbody>
          {produkDigital.map((p, i) => (
            <tr
              key={p.id}
              className="border-b border-gray-200 hover:bg-gray-50 transition duration-150"
            >
              <td className="p-4 text-gray-700">{i + 1}</td>
              <td className="p-4 text-gray-700">{p.nama}</td>
              <td className="p-4 text-gray-700">
                Rp {p.hargaBeli.toLocaleString("id-ID")}
              </td>
              <td className="p-4 text-gray-700">
                Rp {p.hargaJual.toLocaleString("id-ID")}
              </td>
              <td className="p-4 text-gray-700">{p.stok}</td>
              <td className="p-4 text-center">
                <button
                  onClick={() => {
                    setDigitalEditId(p.id);
                    setDigitalForm(p);
                    setDigitalModalOpen(true);
                  }}
                  className="bg-blue-100 text-blue-600 px-3 py-1 rounded-md
                             hover:bg-blue-200 text-sm transition duration-200"
                >
                  Edit
                </button>
              </td>
            </tr>
          ))}

          {/* EMPTY STATE — SAMA PERSIS */}
          {produkDigital.length === 0 && (
            <tr>
              <td
                colSpan={6}
                className="p-6 text-center text-gray-500 text-sm"
              >
                Belum ada data produk.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  </div>
)}



          {/* Modal Form / Detail */}
          {isModalOpen && (
            <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex justify-center items-center z-50 px-4">
              <div className="bg-white w-full max-w-md rounded-3xl shadow-xl p-7 relative animate-fadeIn">
                {/* Title */}
                <h2 className="text-2xl font-bold text-gray-800 text-center mb-6">
                  {modalMode === "detail"
                    ? "Detail Produk"
                    : modalMode === "edit"
                    ? "Edit Produk"
                    : "Tambah Produk"}
                </h2>

                {/* INPUT FORM */}
                <div className="space-y-4">
                  {/* Nama Produk */}
                  <input
                    type="text"
                    name="nama"
                    placeholder="Nama Produk"
                    value={formData.nama || ""}
                    onChange={handleChange}
                    disabled={isDetail}
                    className={`w-full px-4 py-3 rounded-xl bg-gray-100 text-gray-700 placeholder-gray-500
                      border border-transparent outline-none
                      ${
                        isDetail
                          ? "cursor-default opacity-90"
                          : "focus:border-blue-500 focus:ring-2 focus:ring-blue-300 focus:bg-white"
                      } transition`}
                  />

                  {/* Harga Jual */}
                  {/* Perubahan: saat create -> input disabled dan placeholder 'Diisi lewat pembelian'.
                      Saat edit -> input aktif (seperti sebelumnya). Saat detail -> disabled */}
                  <input
                    type="number"
                    name="hargaJual"
                    placeholder={modalMode === "create" ? "Diisi lewat pembelian" : "Harga Jual"}
                    value={formData.hargaJualTerakhir ?? (modalMode === "create" ? "" : "")}
                    onChange={handleChange}
                    disabled={isDetail || modalMode === "create"}
                    className={`w-full px-4 py-3 rounded-xl bg-gray-100 text-gray-700 placeholder-gray-500
                      border border-transparent outline-none
                      ${
                        isDetail || modalMode === "create"
                          ? "cursor-not-allowed opacity-80"
                          : "focus:border-blue-500 focus:ring-2 focus:ring-blue-300 focus:bg-white"
                      } transition`}
                  />

                  {/* Stok */}
                  <input
                    type="number"
                    name="stok"
                    placeholder={modalMode === "create" ? "Diisi lewat pembelian" : "Stok"}
                    value={formData.stok ?? (modalMode === "create" ? "" : "")}
                    onChange={handleChange}
                    disabled={isDetail || modalMode === "create"}
                    className={`w-full px-4 py-3 rounded-xl bg-gray-100 text-gray-700 placeholder-gray-500
                      border border-transparent outline-none
                      ${
                        isDetail || modalMode === "create"
                          ? "cursor-not-allowed opacity-80"
                          : "focus:border-blue-500 focus:ring-2 focus:ring-blue-300 focus:bg-white"
                      } transition`}
                  />

                  {/* Info Harga Beli (Detail Saja) */}
                  {isDetail && (
                    <div className="mt-2 text-sm text-gray-600">
                      <div className="flex justify-between">
                        <span>Harga Beli Terakhir</span>
                        <span className="font-semibold">
                          Rp{" "}
                          {editProduk?.hargaBeliTerakhir?.toLocaleString("id-ID") ?? "—"}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Upload / Preview Gambar */}
                  {isDetail ? (
                    <div className="flex flex-col items-center gap-2 mt-2">
                      {editProduk?.image ? (
                        <img
                          src={editProduk.image}
                          alt={editProduk.nama}
                          className="h-28 w-28 rounded-lg object-cover border"
                        />
                      ) : (
                        <span className="text-xs text-gray-400 italic">
                          Tidak ada gambar produk
                        </span>
                      )}
                    </div>
                  ) : (
                    <div className="flex items-center gap-4 p-3 bg-gray-100 rounded-2xl">
                      <label className="w-16 h-16 flex justify-center items-center bg-gray-200 rounded-xl cursor-pointer hover:bg-gray-300 transition">
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0] || null;
                            setImageFile(file);
                          }}
                        />
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          className="w-8 h-8 text-gray-500"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={1.5}
                            d="M3 16l5-5 4 4 8-8"
                          />
                        </svg>
                      </label>
                      <div className="flex flex-col">
                        <span className="text-gray-600 text-sm font-medium">
                          {imageFile
                            ? imageFile.name
                            : editProduk?.image
                            ? "Ganti gambar produk"
                            : "Gambar Produk"}
                        </span>
                        {editProduk?.image && !imageFile && (
                          <span className="text-xs text-gray-400">
                            Gambar saat ini sudah tersimpan.
                          </span>
                        )}
                      </div>
                    </div>
                  )}

                  {isDetail && (
                    <p className="text-xs text-gray-400 text-center mt-1">
                      Mode tampilan detail — data tidak dapat diubah.
                    </p>
                  )}
                </div>

                {/* BUTTONS */}
                <div className="flex justify-between mt-8">
                  <button
                    onClick={handleCloseModal}
                    className="px-5 py-3 rounded-xl bg-gray-300 text-gray-700 font-medium hover:bg-gray-400 transition"
                  >
                    {isDetail ? "Tutup" : "Batal"}
                  </button>

                  {!isDetail && (
                    <button
                      onClick={handleSubmit}
                      className="px-6 py-3 rounded-xl bg-gradient-to-r from-blue-500 to-blue-700 text-white font-semibold shadow-md hover:opacity-90 transition"
                    >
                      Simpan
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

        </div>
      </div>
      {digitalModalOpen && (
  <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex justify-center items-center z-50 px-4">
    <div className="bg-white w-full max-w-md rounded-3xl shadow-xl p-7 relative animate-fadeIn">

      {/* TITLE — SAMA */}
      <h2 className="text-2xl font-bold text-gray-800 text-center mb-6">
        {digitalEditId ? "Edit Produk Digital" : "Tambah Produk Digital"}
      </h2>

      {/* INPUT FORM — STYLE SAMA */}
      <div className="space-y-4">

        {/* Nama Produk */}
        <input
          type="text"
          placeholder="Nama Produk"
          value={digitalForm.nama || ""}
          onChange={(e) =>
            setDigitalForm({ ...digitalForm, nama: e.target.value })
          }
          className="w-full px-4 py-3 rounded-xl bg-gray-100 text-gray-700
                     border border-transparent outline-none
                     focus:border-blue-500 focus:ring-2
                     focus:ring-blue-300 focus:bg-white transition"
        />

        {/* Harga Beli */}
        <input
          type="number"
          placeholder="Harga Beli"
          value={digitalForm.hargaBeli ?? ""}
          onChange={(e) =>
            setDigitalForm({
              ...digitalForm,
              hargaBeli: Number(e.target.value),
            })
          }
          className="w-full px-4 py-3 rounded-xl bg-gray-100 text-gray-700
                     border border-transparent outline-none
                     focus:border-blue-500 focus:ring-2
                     focus:ring-blue-300 focus:bg-white transition"
        />

        {/* Harga Jual */}
        <input
          type="number"
          placeholder="Harga Jual"
          value={digitalForm.hargaJual ?? ""}
          onChange={(e) =>
            setDigitalForm({
              ...digitalForm,
              hargaJual: Number(e.target.value),
            })
          }
          className="w-full px-4 py-3 rounded-xl bg-gray-100 text-gray-700
                     border border-transparent outline-none
                     focus:border-blue-500 focus:ring-2
                     focus:ring-blue-300 focus:bg-white transition"
        />

        {/* Upload Gambar — SAMA */}
        <div className="flex items-center gap-4 p-3 bg-gray-100 rounded-2xl">
          <label className="w-16 h-16 flex justify-center items-center
                            bg-gray-200 rounded-xl cursor-pointer
                            hover:bg-gray-300 transition">
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0] || null;
                setImageFile(file);
              }}
            />
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="w-8 h-8 text-gray-500"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1.5}
                d="M3 16l5-5 4 4 8-8"
              />
            </svg>
          </label>

          <div className="flex flex-col">
            <span className="text-gray-600 text-sm font-medium">
              {imageFile ? imageFile.name : "Gambar Produk Digital"}
            </span>
          </div>
        </div>
      </div>

      {/* BUTTONS — SAMA */}
      <div className="flex justify-between mt-8">
        <button
          onClick={() => {
            setDigitalModalOpen(false);
            setDigitalForm({});
            setDigitalEditId(null);
            setImageFile(null);
          }}
          className="px-5 py-3 rounded-xl bg-gray-300
                     text-gray-700 font-medium hover:bg-gray-400 transition"
        >
          Batal
        </button>

        <button
          onClick={async () => {
            if (
              !digitalForm.nama ||
              !digitalForm.hargaBeli ||
              !digitalForm.hargaJual
            ) {
              toast.error("Lengkapi semua data produk digital");
              return;
            }

            const fd = new FormData();
            fd.append("nama", digitalForm.nama);
            fd.append("hargaBeli", String(digitalForm.hargaBeli));
            fd.append("hargaJual", String(digitalForm.hargaJual));

            if (imageFile) {
              fd.append("image", imageFile);
            }

            const res = await fetch(
              digitalEditId
                ? `/api/produk-digital?id=${digitalEditId}`
                : "/api/produk-digital",
              {
                method: digitalEditId ? "PUT" : "POST",
                body: fd,
              }
            );

            if (!res.ok) {
              toast.error("Gagal menyimpan produk digital");
              return;
            }

            toast.success("Produk digital berhasil disimpan");
            setDigitalModalOpen(false);
            setDigitalForm({});
            setDigitalEditId(null);
            setImageFile(null);
            fetchProdukDigital();
          }}
          className="px-6 py-3 rounded-xl bg-gradient-to-r
                     from-blue-500 to-blue-700 text-white
                     font-semibold shadow-md hover:opacity-90 transition"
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
                onClick={handleTopup}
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
