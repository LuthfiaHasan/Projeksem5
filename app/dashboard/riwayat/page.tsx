"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";

type Produk = {
  id: number;
  nama: string;
  hargaBeli: number;
  hargaJual?: number | null;
  stok?: number;
};

type ItemPembelian = {
  id: number;
  produkId: number;
  qty: number;
  hargaBeli: number;
  subtotal: number;
  produk: Produk | null;
};

type Pembelian = {
  id: number;
  tanggal: string; // ISO
  vendor?: { id: number; nama: string } | null;
  total: number;
  items: ItemPembelian[];
};

export default function RiwayatPembelianPage() {
  const [data, setData] = useState<Pembelian[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // filters
  const [q, setQ] = useState("");
  const [dateFrom, setDateFrom] = useState<string>("");
  const [dateTo, setDateTo] = useState<string>("");

  // modal detail
  const [selected, setSelected] = useState<Pembelian | null>(null);

  // pagination
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 10;

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch("/api/pembelian");
        if (!res.ok) {
          const txt = await res.text();
          throw new Error(txt || `HTTP ${res.status}`);
        }
        const json = (await res.json()) as Pembelian[];
        if (mounted) {
          // ensure tanggal in ISO string: leave as is
          setData(json || []);
        }
      } catch (err: any) {
        console.error("Gagal load riwayat pembelian:", err);
        if (mounted) setError(err.message || "Gagal memuat data");
      } finally {
        if (mounted) setLoading(false);
      }
    };

    load();
    return () => {
      mounted = false;
    };
  }, []);

  // derived filtered data
  const filtered = useMemo(() => {
    const qLower = q.trim().toLowerCase();

    return data.filter((row) => {
      // filter by search query: vendor name or product name(s) or id
      if (qLower) {
        const vendorName = row.vendor?.nama?.toLowerCase() ?? "";
        const idStr = String(row.id);
        const productNames = (row.items || [])
          .map((it) => it.produk?.nama?.toLowerCase() ?? "")
          .join(" ");

        const matches =
          vendorName.includes(qLower) ||
          productNames.includes(qLower) ||
          idStr.includes(qLower);

        if (!matches) return false;
      }

      // filter by date range if provided
      if (dateFrom) {
        const from = new Date(dateFrom);
        const t = new Date(row.tanggal);
        if (t < from) return false;
      }
      if (dateTo) {
        const to = new Date(dateTo);
        // include entire dateTo day
        to.setHours(23, 59, 59, 999);
        const t = new Date(row.tanggal);
        if (t > to) return false;
      }

      return true;
    });
  }, [data, q, dateFrom, dateTo]);

  // pagination
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  useEffect(() => {
    if (page > totalPages) setPage(1);
  }, [totalPages, page]);

  const pageData = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, page]);

  // helpers
  const fmtRp = (v: number) =>
    "Rp " + v.toLocaleString("id-ID", { maximumFractionDigits: 0 });

  return (
    <main className="min-h-screen bg-gray-50 p-4 sm:p-6 lg:p-8">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* header */}
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-gray-800">
              Riwayat Pembelian
            </h1>
            <p className="text-sm text-gray-500 mt-1">
              Daftar pembelian produk.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/dashboard/pembelian"
              className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-white border text-sm text-gray-700 shadow hover:bg-gray-50"
            >
              &larr; Kembali ke Pembelian
            </Link>
          </div>
        </div>

        {/* controls */}
        <div
  className="rounded-2xl shadow p-4 
             bg-gradient-to-r from-[#1E90FF] to-[#0A6CFF]
             text-white
             flex flex-col md:flex-row md:items-center md:justify-between gap-4"
>
  <div className="flex items-center gap-3 w-full md:w-auto">
    <input
      type="search"
      placeholder="Cari vendor, produk, atau ID..."
      value={q}
      onChange={(e) => {
        setQ(e.target.value);
        setPage(1);
      }}
      className="w-full md:w-80 rounded-lg 
                 border border-white/40 bg-white/10 
                 text-white placeholder-white/70
                 px-3 py-2 text-sm
                 focus:outline-none focus:ring-2 focus:ring-white/60"
    />

    <button
      onClick={() => {
        setQ("");
        setDateFrom("");
        setDateTo("");
        setPage(1);
      }}
      className="px-3 py-2 rounded-lg border border-white/60 
                 text-white text-sm hover:bg-white/20"
    >
      Reset
    </button>
  </div>

  <div className="flex items-center gap-3">
    <label className="text-xs text-white/80">Dari</label>
    <input
      type="date"
      value={dateFrom}
      onChange={(e) => {
        setDateFrom(e.target.value);
        setPage(1);
      }}
      className="rounded-lg border border-white/40 bg-white/10 
                 text-white placeholder-white/70
                 px-3 py-2 text-sm
                 focus:outline-none focus:ring-2 focus:ring-white/60"
    />

    <label className="text-xs text-white/80">Sampai</label>
    <input
      type="date"
      value={dateTo}
      onChange={(e) => {
        setDateTo(e.target.value);
        setPage(1);
      }}
      className="rounded-lg border border-white/40 bg-white/10 
                 text-white placeholder-white/70
                 px-3 py-2 text-sm
                 focus:outline-none focus:ring-2 focus:ring-white/60"
    />
  </div>
</div>


        {/* table */}
        <div className="bg-white rounded-2xl shadow overflow-hidden">
          <div className="overflow-x-auto">
            {loading ? (
              <div className="p-6 text-center text-gray-500">Memuat...</div>
            ) : error ? (
              <div className="p-6 text-center text-red-500">Error: {error}</div>
            ) : filtered.length === 0 ? (
              <div className="p-6 text-center text-gray-500">Tidak ada data.</div>
            ) : (
              <table className="w-full text-sm">
                <thead className="bg-blue-50 border-b">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">
                      ID
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">
                      Tanggal
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">
                      Vendor
                    </th>
                    <th className="px-4 py-3 text-right text-xs font-semibold text-gray-600 uppercase">
                      Item
                    </th>
                    <th className="px-4 py-3 text-right text-xs font-semibold text-gray-600 uppercase">
                      Total
                    </th>
                    <th className="px-4 py-3" />
                  </tr>
                </thead>
                <tbody>
                  {pageData.map((row, index) => (
                    <tr
                      key={row.id}
                      className="border-b last:border-b-0 hover:bg-gray-50 transition text-slate-400"
                    >
                      <td className="px-4 py-3">{index + 1}</td>
                      <td className="px-4 py-3">
                        {new Date(row.tanggal).toLocaleString("id-ID")}
                      </td>
                      <td className="px-4 py-3">
                        {row.vendor?.nama ?? "-"}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {row.items?.length ?? 0}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold">
                        {fmtRp(row.total)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          onClick={() => setSelected(row)}
                          className="bg-blue-100 text-blue-600 px-3 py-1 rounded-md hover:bg-blue-200 text-sm transition duration-200"
                        >
                          Lihat
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {/* pagination */}
          {filtered.length > 0 && (
            <div className="flex items-center justify-between px-4 py-3 border-t bg-white">
              <div className="text-xs text-gray-500">
                Menampilkan {Math.min((page - 1) * PAGE_SIZE + 1, filtered.length)}-
                {Math.min(page * PAGE_SIZE, filtered.length)} dari {filtered.length} hasil
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page === 1}
                  className="px-3 py-1 rounded-md bg-gray-100 text-sm disabled:opacity-50"
                >
                  Prev
                </button>
                <div className="text-sm text-gray-700">
                  {page} / {totalPages}
                </div>
                <button
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={page === totalPages}
                  className="px-3 py-1 rounded-md bg-gray-100 text-sm disabled:opacity-50"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="h-10" />
      </div>

      {/* modal detail */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center px-4">
          <div
            className="absolute inset-0 bg-black/40"
            onClick={() => setSelected(null)}
          />
          <div className="relative w-full max-w-2xl bg-white rounded-2xl shadow-xl overflow-hidden">
            <div className="p-6 border-b flex items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-semibold text-gray-800">
                  Detail Pembelian #{selected.id}
                </h2>
                <p className="text-sm text-gray-500">
                  {new Date(selected.tanggal).toLocaleString("id-ID")}
                </p>
              </div>
              <div className="text-right">
                <div className="text-sm text-gray-500">Total</div>
                <div className="text-lg font-bold text-slate-400">{fmtRp(selected.total)}</div>
              </div>
            </div>

            <div className="p-6 space-y-4">
              <div className="text-sm text-gray-600">Vendor: {selected.vendor?.nama ?? "-"}</div>

              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 border-b">
                    <tr>
                      <th className="px-4 py-2 text-left text-xs text-gray-600 uppercase">No</th>
                      <th className="px-4 py-2 text-left text-xs text-gray-600 uppercase">Produk</th>
                      <th className="px-4 py-2 text-right text-xs text-gray-600 uppercase">Qty</th>
                      <th className="px-4 py-2 text-right text-xs text-gray-600 uppercase">Harga Beli</th>
                      <th className="px-4 py-2 text-right text-xs text-gray-600 uppercase">Subtotal</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selected.items.map((it, idx) => (
                      <tr key={it.id} className="border-b last:border-b-0 text-slate-400">
                        <td className="px-4 py-2">{idx + 1}</td>
                        <td className="px-4 py-2">{it.produk?.nama ?? "—"}</td>
                        <td className="px-4 py-2 text-right">{it.qty}</td>
                        <td className="px-4 py-2 text-right">{fmtRp(it.hargaBeli)}</td>
                        <td className="px-4 py-2 text-right">{fmtRp(it.subtotal)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  onClick={() => setSelected(null)}
                  className="px-4 py-2 rounded-lg bg-gray-100 text-gray-700 hover:bg-gray-200"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
