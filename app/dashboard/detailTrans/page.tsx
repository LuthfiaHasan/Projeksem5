"use client";

import { useEffect, useState } from "react";

import { useRouter } from "next/navigation";

export default function DetailTransPage() {
  const router = useRouter();
  const [data, setData] = useState<any[]>([]);
  const [filterTanggal, setFilterTanggal] = useState("");
const [filterStatus, setFilterStatus] = useState("");
const [selectedTransaksi, setSelectedTransaksi] = useState<any | null>(null);
const [filterMetode, setFilterMetode] = useState("");



  useEffect(() => {
    fetch("/api/transaksi")
      .then((res) => res.json())
      .then(setData);
  }, []);

  const filteredData = data.filter((t) => {
  const matchTanggal = filterTanggal
    ? new Date(t.tanggal).toISOString().slice(0, 10) === filterTanggal
    : true;

  const matchMetode = filterMetode
    ? t.metodeBayar === filterMetode
    : true;

  return matchTanggal && matchMetode;
});


  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-4xl mx-auto">
        <div className="flex justify-between items-center mb-4">
          <h1 className="text-2xl font-bold">
            Daftar Transaksi
          </h1>
          {/* FILTER */}
<div className="bg-white rounded-xl p-4 mb-4 grid sm:grid-cols-3 gap-3">
  <div>
    <label className="text-xs text-gray-500">Tanggal</label>
    <input
      type="date"
      value={filterTanggal}
      onChange={(e) => setFilterTanggal(e.target.value)}
      className="w-full border rounded-lg px-3 py-2 text-sm"
    />
  </div>

  <div>
  <label className="text-xs text-gray-500">Metode Bayar</label>
  <select
    value={filterMetode}
    onChange={(e) => setFilterMetode(e.target.value)}
    className="w-full border rounded-lg px-3 py-2 text-sm"
  >
    <option value="">Semua</option>
    <option value="TUNAI">Tunai</option>
    <option value="QRIS">QRIS</option>
    <option value="TRANSFER">Transfer</option>
  </select>
</div>

</div>


          <button
            onClick={() => router.back()}
            className="text-sm text-blue-600 hover:underline"
          >
            ← Kembali
          </button>
        </div>

        {data.length === 0 ? (
          <p className="text-sm text-gray-400">
            Belum ada transaksi
          </p>
        ) : (
          <div className="space-y-3">
            {filteredData.map((t) => (

              <div
                key={t.id}
                className="bg-white border rounded-xl p-4"
              >
                <div className="flex justify-between">
                  <div>
                    <p className="font-semibold">
                      Transaksi #{t.id}
                    </p>
                    <p className="text-xs text-gray-500">
                      {new Date(t.tanggal).toLocaleString("id-ID")}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-bold text-blue-600">
                      Rp {Number(t.total).toLocaleString("id-ID")}
                    </p>
                    <span className={`
  text-xs px-2 py-0.5 rounded font-semibold
  ${t.metodeBayar === "TUNAI" ? "bg-blue-100 text-blue-700" : ""}
  ${t.metodeBayar === "QRIS" ? "bg-purple-100 text-purple-700" : ""}
  ${t.metodeBayar === "TRANSFER" ? "bg-orange-100 text-orange-700" : ""}
`}>
  {t.metodeBayar}
</span>

                  </div>
                </div>
                 <button
  onClick={() => setSelectedTransaksi(t)}
  className="mt-2 text-xs text-blue-600 hover:underline"
>
  Lihat Detail
</button>
              </div>
            ))}
          </div>
        )}
       
{selectedTransaksi && (
  <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
    <div className="bg-white rounded-xl w-full max-w-lg p-5">
      <div className="flex justify-between items-center mb-3">
        <h2 className="font-semibold text-lg">
          Detail Transaksi #{selectedTransaksi.id}
        </h2>
        <button
          onClick={() => setSelectedTransaksi(null)}
          className="text-sm text-red-500"
        >
          Tutup
        </button>
      </div>

      <div className="space-y-2 text-sm">
        {selectedTransaksi.items?.map((it: any) => (
          <div
            key={it.id}
            className="flex justify-between border-b pb-1"
          >
            <span>
              {it.qty}× {it.produk?.nama || it.produkDigital?.nama}
            </span>
            <span>
              Rp {Number(it.subtotal).toLocaleString("id-ID")}
            </span>
          </div>
        ))}
      </div>

      <div className="mt-4 text-right font-bold text-blue-600">
        Total: Rp {Number(selectedTransaksi.total).toLocaleString("id-ID")}
      </div>
      <div className="text-xs text-gray-500 mb-2">
  Metode Bayar:{" "}
  <span className="font-semibold">
    {selectedTransaksi.metodeBayar}
  </span>
</div>

    </div>
  </div>
)}

      </div>
    </div>
  );
}
