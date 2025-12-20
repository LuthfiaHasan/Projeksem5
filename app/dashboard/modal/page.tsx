"use client";

import { useEffect, useState } from "react";

type RiwayatModal = {
  id: number;
  tanggal: string;        // ISO string
  jumlah: number;
  keterangan: string | null;
};

type ModalSaldo = {
  id: number;
  saldo: number;
  updatedAt: string;
};

export default function ModalTokoPage() {
  const [saldo, setSaldo] = useState<number | null>(null);
  const [modalList, setModalList] = useState<RiwayatModal[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editData, setEditData] = useState<RiwayatModal | null>(null);
  const [formData, setFormData] = useState<Partial<RiwayatModal>>({});

  // --- GET saldo modal ---
  const fetchSaldo = async () => {
    try {
      const res = await fetch("/api/modal");
      const data: ModalSaldo = await res.json();
      setSaldo(data?.saldo ?? 0);
    } catch (err) {
      console.error("Gagal mengambil saldo modal", err);
    }
  };

  // --- GET riwayat modal ---
  const fetchRiwayat = async () => {
    try {
      const res = await fetch("/api/riwayat-modal");
      const data = await res.json();
      setModalList(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error("Gagal mengambil riwayat modal toko", err);
    }
  };

  useEffect(() => {
    fetchSaldo();
    fetchRiwayat();
  }, []);

  const handleOpenModal = (row?: RiwayatModal) => {
    if (row) {
      setEditData(row);
      const tgl = row.tanggal ? row.tanggal.slice(0, 10) : "";
      setFormData({
        id: row.id,
        tanggal: tgl,
        jumlah: row.jumlah,
        keterangan: row.keterangan ?? "",
      });
    } else {
      setEditData(null);
      setFormData({});
    }
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setFormData({});
    setEditData(null);
  };

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: name === "jumlah" ? Number(value) : value,
    }));
  };

  // --- CREATE / UPDATE RIWAYAT ---
  const handleSubmit = async () => {
    if (!formData.tanggal || !formData.jumlah || formData.keterangan === undefined)
      return;

    try {
      let res: Response;

      const payload = {
        tanggal: formData.tanggal,
        jumlah: formData.jumlah,
        keterangan: formData.keterangan,
      };

      if (editData) {
        res = await fetch(`/api/riwayat-modal?id=${editData.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
      } else {
        res = await fetch("/api/riwayat-modal", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
      }

      if (!res.ok) throw new Error();

      await Promise.all([fetchSaldo(), fetchRiwayat()]);
      handleCloseModal();
    } catch (err) {
      console.error("Gagal menyimpan data modal", err);
    }
  };

  // --- DELETE RIWAYAT ---
  const handleHapus = async (id: number) => {
    if (!confirm("Yakin ingin menghapus data ini?")) return;

    try {
      const res = await fetch(`/api/riwayat-modal?id=${id}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error();

      await Promise.all([fetchSaldo(), fetchRiwayat()]);
    } catch (err) {
      console.error("Gagal menghapus data modal", err);
    }
  };

  const formatTanggal = (iso: string) => iso.slice(0, 10);

  return (
    <div className="min-h-screen bg-gray-50 p-4 sm:p-6 lg:p-8">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Kartu saldo besar */}
        <div className="bg-gradient-to-r from-blue-500 to-blue-600 text-white rounded-2xl shadow-lg p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm uppercase tracking-wide opacity-80">
              Saldo Modal Toko
            </p>
            <p className="mt-2 text-4xl font-extrabold">
              Rp {Number(saldo ?? 0).toLocaleString("id-ID")}
            </p>
          </div>
          <button
            onClick={() => handleOpenModal()}
            className="mt-4 sm:mt-0 bg-white/10 hover:bg-white/20 border border-white/30 px-4 py-2 rounded-lg text-sm font-semibold flex items-center gap-2"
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
                strokeWidth={2}
                d="M12 4v16m8-8H4"
              />
            </svg>
            Tambah / Catat Modal
          </button>
        </div>

        {/* Tabel Riwayat Modal */}
        <div className="bg-white rounded-xl shadow-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-gray-100 text-gray-600 text-sm uppercase tracking-wide">
                  <th className="p-4 text-left font-semibold">No</th>
                  <th className="p-4 text-left font-semibold">Tanggal</th>
                  <th className="p-4 text-left font-semibold">Jumlah</th>
                  <th className="p-4 text-left font-semibold">Keterangan</th>
                  <th className="p-4 text-center font-semibold">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {modalList.map((row, index) => (
                  <tr
                    key={row.id}
                    className="border-b border-gray-200 hover:bg-gray-50 transition duration-150"
                  >
                    <td className="p-4 text-gray-700">{index + 1}</td>
                    <td className="p-4 text-gray-700">
                      {formatTanggal(row.tanggal)}
                    </td>
                    <td className="p-4 text-gray-700">
                      {/* jumlah bisa positif (masuk) atau negatif (keluar) */}
                      <span
                        className={
                          row.jumlah >= 0 ? "text-emerald-600" : "text-red-600"
                        }
                      >
                        {row.jumlah >= 0 ? "+" : "-"} Rp{" "}
                        {Math.abs(row.jumlah).toLocaleString("id-ID")}
                      </span>
                    </td>
                    <td className="p-4 text-gray-900">
                      {row.keterangan || "-"}
                    </td>
                    <td className="p-4 text-center">
                      <div className="flex justify-center gap-2">

                        {/* Jika keterangan berasal dari sistem, sembunyikan Edit */}
                        {row.keterangan?.toLowerCase().includes("pembelian stok") ? (
                          <span className="text-xs italic text-gray-400">Sistem</span>
                        ) : (
                          <button
                            onClick={() => handleOpenModal(row)}
                            className="bg-blue-50 text-blue-600 px-3 py-1 rounded-md hover:bg-blue-100 text-xs sm:text-sm transition duration-200"
                          >
                            Edit
                          </button>
                        )}

                      </div>
                    </td>
                  </tr>
                ))}

                {modalList.length === 0 && (
                  <tr>
                    <td
                      colSpan={5}
                      className="p-6 text-center text-gray-500 text-sm"
                    >
                      Belum ada riwayat modal.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Modal Form Input/Edit Riwayat */}
        {isModalOpen && (
          <div className="fixed inset-0 bg-black/40 flex justify-center items-center z-50">
            <div className="bg-white rounded-2xl shadow-xl w-[90%] max-w-md p-6">
              <h2 className="text-xl font-semibold mb-4 text-center text-gray-800">
                {editData ? "Edit Riwayat Modal" : "Tambah Riwayat Modal"}
              </h2>
              <div className="space-y-4">
                <input
                  type="date"
                  name="tanggal"
                  value={(formData.tanggal as string) || ""}
                  onChange={handleChange}
                  className="w-full p-2 rounded-lg bg-gray-100 border border-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-400"
                />
                <input
                  type="number"
                  name="jumlah"
                  placeholder="Jumlah (contoh: 500000 atau -200000)"
                  value={formData.jumlah ?? ""}
                  onChange={handleChange}
                  className="w-full p-2 rounded-lg bg-gray-100 border border-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-400"
                />
                <textarea
                  name="keterangan"
                  placeholder="Keterangan"
                  value={(formData.keterangan as string) || ""}
                  onChange={handleChange}
                  className="w-full p-2 rounded-lg bg-gray-100 border border-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-400 text-slate-500"
                  rows={3}
                />
                <p className="text-xs text-gray-400">
                  Gunakan nilai positif untuk penambahan modal, dan negatif
                  untuk pengurangan (misalnya penarikan modal).
                </p>
              </div>

              <div className="flex justify-between mt-6">
                <button
                  onClick={handleCloseModal}
                  className="bg-gray-300 text-gray-800 px-4 py-2 rounded-lg hover:bg-gray-400"
                >
                  Batal
                </button>
                <button
                  onClick={handleSubmit}
                  className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700"
                >
                  Simpan
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
