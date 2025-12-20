"use client";
import { useEffect, useState } from "react";

type Vendor = {
  id: number;
  nama: string;
  kontak: string;
  alamat: string;
};

export default function KelolaVendor() {
  const [vendorList, setVendorList] = useState<Vendor[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editVendor, setEditVendor] = useState<Vendor | null>(null);
  const [formData, setFormData] = useState<Partial<Vendor>>({});

  // ---- GET DATA DARI API ----
  const fetchVendor = async () => {
    try {
      const res = await fetch("/api/vendor");
      const data = await res.json();
      setVendorList(data);
    } catch (err) {
      console.error("Gagal mengambil data vendor", err);
    }
  };

  useEffect(() => {
    fetchVendor();
  }, []);

  const handleOpenModal = (vendor?: Vendor) => {
    if (vendor) {
      setEditVendor(vendor);
      setFormData(vendor);
    } else {
      setEditVendor(null);
      setFormData({});
    }
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setFormData({});
    setEditVendor(null);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  // ---- CREATE / UPDATE ----
  const handleSubmit = async () => {
    if (!formData.nama || !formData.kontak || !formData.alamat) return;

    try {
      let res: Response;

      if (editVendor) {
        // Update vendor
        res = await fetch(`/api/vendor?id=${editVendor.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(formData),
        });
      } else {
        // Tambah vendor
        res = await fetch("/api/vendor", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(formData),
        });
      }

      if (!res.ok) throw new Error();

      await fetchVendor();
      handleCloseModal();
    } catch (err) {
      console.error("Gagal menyimpan vendor", err);
    }
  };

  // ---- DELETE ----
  const handleHapus = async (id: number) => {
    if (!confirm("Yakin ingin menghapus vendor ini?")) return;

    try {
      const res = await fetch(`/api/vendor?id=${id}`, {
        method: "DELETE",
      });

      if (!res.ok) throw new Error();

      await fetchVendor();
    } catch (err) {
      console.error("Gagal menghapus vendor", err);
    }
  };

  return (
    
    <div className="min-h-screen bg-gray-50 p-4 sm:p-6 lg:p-8">
      <div className="max-w-7xl mx-auto">

       {/* SUMMARY CARD */}
<div className="mb-8">

  <div
    className="relative w-full overflow-hidden rounded-3xl p-6
               bg-gradient-to-r from-sky-500 via-blue-600 to-blue-700
               text-white shadow-xl"
  >
    {/* Decorative blur */}
    <div className="absolute -top-20 -right-20 w-56 h-56 bg-white/20 rounded-full blur-3xl" />

    <div className="relative flex items-center justify-between">
      <div>
        <div className="text-xs uppercase tracking-widest opacity-90">
          Total Vendor
        </div>

        <div className="mt-3 text-5xl font-extrabold">
          {vendorList.length}
        </div>

        <div className="mt-1 text-sm opacity-80">
          Vendor terdaftar di sistem
        </div>
      </div>

      <div className="w-16 h-16 rounded-2xl bg-white/20
                      flex items-center justify-center
                      backdrop-blur-sm">
        <svg
          xmlns="http://www.w3.org/2000/svg"
          className="w-8 h-8 text-white"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={1.8}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M17 20h5v-2a4 4 0 00-5-4M9 20H4v-2a4 4 0 015-4m8-4a4 4 0 11-8 0 4 4 0 018 0z"
        />
        </svg>
      </div>
    </div>
  </div>

</div>

        {/* Header */}
        <div className="flex flex-col sm:flex-row justify-between items-center mb-6">
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-800 mb-4 sm:mb-0">
            Kelola Vendor
          </h1>
          <button
            onClick={() => handleOpenModal()}
            className="bg-gradient-to-r from-blue-500 to-blue-700 text-white px-4 py-2 rounded-lg shadow-md hover:from-blue-600 hover:to-blue-800 transition duration-200 flex items-center gap-6"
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
            Tambah Vendor
          </button>
        </div>

        {/* Tabel Vendor */}
        <div className="bg-white rounded-xl shadow-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-gray-100 text-gray-600 text-sm uppercase tracking-wide">
                  <th className="p-4 text-left font-semibold">No</th>
                  <th className="p-4 text-left font-semibold">Nama Vendor</th>
                  <th className="p-4 text-left font-semibold">Kontak</th>
                  <th className="p-4 text-left font-semibold">Alamat</th>
                  <th className="p-4 text-center font-semibold">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {vendorList.map((vendor, index) => (
                  <tr
                    key={vendor.id}
                    className="border-b border-gray-200 hover:bg-gray-50 transition duration-150"
                  >
                    <td className="p-4 text-gray-700">{index + 1}</td>
                    <td className="p-4 text-gray-700">{vendor.nama}</td>
                    <td className="p-4 text-gray-700">{vendor.kontak}</td>
                    <td className="p-4 text-gray-700">{vendor.alamat}</td>
                    <td className="p-4 text-center">
                      <div className="flex justify-center gap-2">
                        <button
                          onClick={() => handleOpenModal(vendor)}
                          className="bg-blue-100 text-blue-600 px-3 py-1 rounded-md hover:bg-blue-200 transition duration-200"
                        >
                          Edit
                        </button>
                        <button
                          onClick={() => handleHapus(vendor.id)}
                          className="bg-red-100 text-red-600 px-3 py-1 rounded-md hover:bg-red-200 transition duration-200"
                        >
                          Hapus
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}

                {vendorList.length === 0 && (
                  <tr>
                    <td
                      colSpan={5}
                      className="p-6 text-center text-gray-500 text-sm"
                    >
                      Belum ada data vendor.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Modal Form */}
        {isModalOpen && (
          <div className="fixed inset-0 bg-black bg-opacity-40 flex justify-center items-center z-50">
            <div className="bg-gray-200 rounded-lg shadow-lg w-[90%] sm:w-[400px] p-6">
              <h2 className="text-xl font-semibold mb-4 text-center text-gray-700">
                {editVendor ? "Edit Vendor" : "Tambah Vendor"}
              </h2>
              <div className="space-y-4">
                <input
                  type="text"
                  name="nama"
                  placeholder="Nama Vendor"
                  value={formData.nama || ""}
                  onChange={handleChange}
                  className="w-full p-2 rounded bg-gray-300 placeholder-gray-500 focus:outline-none"
                />
                <input
                  type="text"
                  name="kontak"
                  placeholder="Kontak"
                  value={formData.kontak || ""}
                  onChange={handleChange}
                  className="w-full p-2 rounded bg-gray-300 placeholder-gray-500 focus:outline-none"
                />
                <input
                  type="text"
                  name="alamat"
                  placeholder="Alamat"
                  value={formData.alamat || ""}
                  onChange={handleChange}
                  className="w-full p-2 rounded bg-gray-300 placeholder-gray-500 focus:outline-none"
                />
              </div>

              <div className="flex justify-between mt-6">
                <button
                  onClick={handleCloseModal}
                  className="bg-gray-400 text-white px-4 py-2 rounded hover:bg-gray-500"
                >
                  Batal
                </button>
                <button
                  onClick={handleSubmit}
                  className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700"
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
