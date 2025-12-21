"use client";

import React, { useMemo, useRef, useEffect } from "react";
import {
  Chart as ChartJS,
  BarElement,
  CategoryScale,
  LinearScale,
  Tooltip,
  Legend,
  ChartOptions,
  ChartData,
} from "chart.js";
import { Bar } from "react-chartjs-2";
import { Inter } from "next/font/google";

ChartJS.register(BarElement, CategoryScale, LinearScale, Tooltip, Legend);

// load Inter via next/font (automatic optimization)
const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "600", "700", "800"],
  variable: "--font-inter",
});

/** Simple product type */
type Product = {
  id: number;
  nama: string;
  stok?: number;        // optional
  terjual: number;
  kategori?: string;
  image?: string | null;
  type: "FISIK" | "DIGITAL";
};




export default function Page() {
  // produk state
  const [produkList, setProdukList] = React.useState<Product[]>([]);
  const [produkLoading, setProdukLoading] = React.useState(true);
  const [produkError, setProdukError] = React.useState<string | null>(null);

  // dashboard state (flexible keys)
  const [salesValue, setSalesValue] = React.useState<number | null>(null);
  const [profitValue, setProfitValue] = React.useState<number | null>(null);
  const [transactionCountValue, setTransactionCountValue] = React.useState<number | null>(null);
  // chartRaw will hold whatever API returned (array of {date,total} or {label,value})
  const [chartRaw, setChartRaw] = React.useState<any[] | null>(null);

  const [dashboardLoading, setDashboardLoading] = React.useState(true);
  const [dashboardError, setDashboardError] = React.useState<string | null>(null);

  // ref to access canvas/chart area for gradient fallback
  const chartRef = useRef<any>(null);

  // ================================
  // 🔹 STATE & FUNGSI EXPORT LAPORAN
  // ================================
  const [tipe, setTipe] = React.useState<"harian"|"mingguan"|"bulanan">("mingguan");
  const today = new Date().toISOString().slice(0,10);
  const [tanggal, setTanggal] = React.useState(today);
  const [loading, setLoading] = React.useState(false);

  const handleExport = async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams({ tipe, tanggal });

      const res = await fetch(`/api/laporan?${params.toString()}`);

      if (!res.ok) {
        alert("Gagal export laporan");
        return;
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);

      const a = document.createElement("a");
      a.href = url;
      a.download = `laporan-${tipe}-${tanggal}.pdf`;
      a.click();

      URL.revokeObjectURL(url);

    } catch (err) {
      console.error(err);
      alert("Terjadi kesalahan saat export");
    } finally {
      setLoading(false);
    }
  };

  // ================================
  // Fetch produk from server API
  // ================================
 useEffect(() => {
  const ac = new AbortController();

  const load = async () => {
    try {
      setProdukLoading(true);
      setProdukError(null);

      const [fisikRes, digitalRes] = await Promise.all([
        fetch("/api/produk", { signal: ac.signal }),
        fetch("/api/produk-digital", { signal: ac.signal }),
      ]);

      if (!fisikRes.ok || !digitalRes.ok) {
        throw new Error("Gagal mengambil produk");
      }

      const fisik = await fisikRes.json();
      const digital = await digitalRes.json();

      const normalizedFisik = fisik.map((p: any) => ({
        ...p,
        type: "FISIK",
        terjual: p.terjual ?? 0,
        stok: p.stok ?? 0,
      }));

      const normalizedDigital = digital.map((d: any) => ({
        ...d,
        type: "DIGITAL",
        stok: undefined, // digital tidak punya stok
        terjual: d.terjual ?? 0,
      }));

      setProdukList([...normalizedFisik, ...normalizedDigital]);
    } catch (err: any) {
      if (err.name === "AbortError") return;
      console.error(err);
      setProdukError(err.message || "Gagal memuat produk");
      setProdukList([]);
    } finally {
      // 🔥 INI KUNCI
      setProdukLoading(false);
    }
  };

  load();
  return () => ac.abort();
}, []);


  // ================================
  // Fetch dashboard metrics (reacts to tipe & tanggal)
  // ================================
  useEffect(() => {
    const ac = new AbortController();
    const load = async () => {
      try {
        setDashboardLoading(true);
        setDashboardError(null);

        const params = new URLSearchParams({ tipe, tanggal });
        const res = await fetch(`/api/dashboard?${params.toString()}`, { signal: ac.signal });
        if (!res.ok) {
          const txt = await res.text().catch(() => null);
          throw new Error(`HTTP ${res.status} ${txt ?? ""}`);
        }
        const json = await res.json();

        // flexible extraction
        const sales = typeof json.salesToday === "number" ? json.salesToday : (typeof json.salesTotal === "number" ? json.salesTotal : 0);
        const profit = typeof json.profitToday === "number" ? json.profitToday : (typeof json.profitTotal === "number" ? json.profitTotal : 0);
        const txCount = typeof json.transactionCountToday === "number" ? json.transactionCountToday : (typeof json.transactionCount === "number" ? json.transactionCount : 0);

        // chart can be under chart7 or chart; normalize to array
        const rawChart = Array.isArray(json.chart7) ? json.chart7 : (Array.isArray(json.chart) ? json.chart : (Array.isArray(json.chart7) ? json.chart7 : []));

        setSalesValue(sales);
        setProfitValue(profit);
        setTransactionCountValue(txCount);
        setChartRaw(Array.isArray(rawChart) ? rawChart : []);
      } catch (err: any) {
        if (err.name === "AbortError") return;
        console.error("Failed to fetch dashboard:", err);
        setDashboardError(String(err?.message ?? err));
        setSalesValue(0);
        setProfitValue(0);
        setTransactionCountValue(0);
        setChartRaw([]);
      } finally {
        setDashboardLoading(false);
      }
    };

    load();
    return () => ac.abort();
  }, [tipe, tanggal]); // <-- refetch when filter changes

  // chart data derived from chartRaw (supports both {date,total} and {label,value})
  const chartData: ChartData<"bar"> = useMemo(() => {
    // transform chartRaw into labels[] and values[]
    let labels: string[] = [];
    let values: number[] = [];

    if (!chartRaw || chartRaw.length === 0) {
      labels = ["-", "-", "-", "-", "-", "-", "-"];
      values = [0,0,0,0,0,0,0];
    } else {
      // detect shape
      const first = chartRaw[0];
      if (first && typeof first.date === "string" && (typeof first.total === "number" || typeof first.total === "string")) {
        // items like { date: 'YYYY-MM-DD', total: number }
        labels = (chartRaw as any[]).map((d) => {
          const parts = String(d.date).split("-");
          if (parts.length === 3) return `${parts[2]}/${parts[1]}`; // DD/MM
          return String(d.date);
        });
        values = (chartRaw as any[]).map((d) => Number(d.total ?? 0));
      } else if (first && (typeof first.label === "string") && (typeof first.value === "number" || typeof first.value === "string")) {
        // items like { label: '09/12' or '09 Dec', value: number }
        labels = (chartRaw as any[]).map((d) => String(d.label));
        values = (chartRaw as any[]).map((d) => Number(d.value ?? 0));
      } else if (first && (typeof first.label === "string") && (typeof first.total === "number" || typeof first.total === "string")) {
        // sometimes label + total
        labels = (chartRaw as any[]).map((d) => String(d.label));
        values = (chartRaw as any[]).map((d) => Number(d.total ?? 0));
      } else {
        // fallback: map index
        labels = chartRaw.map((_, i) => String(i + 1));
        values = chartRaw.map((d) => Number((d && (d.total ?? d.value)) ?? 0));
      }
    }

    return {
      labels,
      datasets: [
        {
          label: "Penjualan (Rp)",
          data: values,
          backgroundColor: (context: any) => {
            const chart = context.chart;
            const { ctx, chartArea } = chart;
            if (!chartArea) {
              return "rgba(80,150,255,0.95)";
            }
            const gradient = ctx.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
            gradient.addColorStop(0, "rgba(147,199,255,1)");
            gradient.addColorStop(1, "rgba(59,130,246,0.98)");
            return gradient;
          },
          borderRadius: 14,
          borderSkipped: false,
          barPercentage: 0.6,
          categoryPercentage: 0.7,
          hoverBackgroundColor: "rgba(255,255,255,0.12)",
        },
      ],
    };
  }, [chartRaw]);

  // chart options - typography tuned to Inter + smooth interactions
  const chartOptions: ChartOptions<"bar"> = {
    responsive: true,
    maintainAspectRatio: false,
    animation: {
      duration: 800,
      easing: "easeOutCubic",
    },
    plugins: {
      legend: { display: false },
      tooltip: {
        enabled: true,
        backgroundColor: "rgba(8,20,40,0.95)",
        titleColor: "#ffffff",
        bodyColor: "#e6f0ff",
        bodyFont: { family: "Inter, system-ui, -apple-system, sans-serif", weight: "600" as any },
        titleFont: { family: "Inter, system-ui, -apple-system, sans-serif", weight: "700" as any },
        padding: 10,
        cornerRadius: 8,
        callbacks: {
          label: function (context: any) {
            const v = Number(context.parsed.y ?? context.raw ?? 0);
            if (v >= 1_000_000) return `Rp ${(v / 1_000_000).toFixed(1)}M`;
            if (v >= 1_000) return `Rp ${(v / 1_000).toFixed(0)}K`;
            return `Rp ${v}`;
          },
        },
      },
    },
    scales: {
      x: {
        grid: { display: false },
        ticks: {
          color: "rgba(255,255,255,0.95)",
          font: { family: "Inter, system-ui, -apple-system, sans-serif", weight: "600" as any, size: 13 },
        },
      },
      y: {
        beginAtZero: true,
        grid: { color: "rgba(255,255,255,0.06)" },
        ticks: {
          color: "rgba(255,255,255,0.9)",
          font: { family: "Inter, system-ui, -apple-system, sans-serif", weight: "500" as any, size: 12 },
          callback: function (value: any) {
            const v = Number(value);
            if (isNaN(v)) return String(value);
            if (v >= 1_000_000) return `Rp ${(v / 1_000_000).toFixed(1)}M`;
            if (v >= 1_000) return `Rp ${(v / 1_000).toFixed(0)}K`;
            return `Rp ${v}`;
          },
        },
      },
    },
  };

  const bestSeller = useMemo(() => {
  return [...produkList]
    .filter(p => p.terjual > 0)
    .sort((a, b) => b.terjual - a.terjual)
    .slice(0, 4);
}, [produkList]);

const lowStock = useMemo(() => {
  return produkList.filter(
    p => p.type === "FISIK" && (p.stok ?? 0) < 3
  );
}, [produkList]);



  // small number formatter for display
  const fmtRp = (n: number | null) => {
    if (n == null) return "Rp 0";
    return `Rp ${n.toLocaleString("id-ID")}`;
  };

  return (
    <main className={`${inter.className} min-h-screen bg-[radial-gradient(ellipse_at_top_left,_#dff6ff,_#cfe9ff_30%,_#b8deff_70%)]`}>
      <div className="max-w-7xl mx-auto px-6 lg:px-12 py-12 space-y-8">
        {/* Header */}
        <header className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl md:text-4xl font-extrabold text-slate-900 drop-shadow-sm">Dashboard Penjualan</h1>
            <p className="mt-1 text-sm text-slate-600">Lihat pergerakan penjualan.</p>
          </div>

          <div className="flex items-center gap-3">
            <select
              value={tipe}
              onChange={(e) => setTipe(e.target.value as any)}
              className="bg-transparent outline-none text-sm font-medium text-slate-800"
            >
              <option value="harian">Harian</option>
              <option value="mingguan">Mingguan</option>
              <option value="bulanan">Bulanan</option>
            </select>

            <input
              type="date"
              value={tanggal}
              onChange={(e) => setTanggal(e.target.value)}
              className="bg-white px-2 py-1 rounded"
            />

            <button
              onClick={handleExport}
              disabled={loading}
              className="px-4 py-2 rounded-lg bg-white text-slate-800 font-semibold shadow hover:scale-[1.02] transition disabled:opacity-50"
            >
              {loading ? "Mengolah..." : "Export"}
            </button>
          </div>
        </header>

        {/* KPI row */}
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-6">
          <div className="rounded-2xl p-6 bg-white/70 backdrop-blur border border-white/30 shadow-lg transform hover:-translate-y-0.5 transition">
            <div className="text-xs text-slate-500 font-semibold uppercase tracking-wide">Penjualan</div>
            <div className="mt-4 text-4xl md:text-5xl font-extrabold text-sky-700">
              {dashboardLoading ? "Memuat..." : fmtRp(salesValue)}
            </div>
            <div className="mt-1 text-sm text-slate-500">Performa sesuai filter</div>
          </div>

          <div className="rounded-2xl p-6 bg-white/70 backdrop-blur border border-white/30 shadow-lg transform hover:-translate-y-0.5 transition flex items-center justify-between">
            <div>
              <div className="text-xs text-slate-500 font-semibold uppercase tracking-wide">Laba / Rugi</div>
              <div
                className="mt-2 text-2xl font-bold"
                style={{ color: profitValue != null && profitValue >= 0 ? "rgb(16,185,129)" : "rgb(239,68,68)" }}
              >
                {dashboardLoading ? "—" : profitValue != null ? `${((profitValue / (salesValue || 1)) * 100).toFixed(1)}%` : "—"}
              </div>
              <div className="text-sm text-slate-500 mt-1">{dashboardLoading ? "" : fmtRp(profitValue)}</div>
            </div>
            <div className="hidden sm:block text-sm text-slate-400">•</div>
          </div>

          <div className="rounded-2xl p-6 bg-white/70 backdrop-blur border border-white/30 shadow-lg transform hover:-translate-y-0.5 transition">
            <div className="text-xs text-slate-500 font-semibold uppercase tracking-wide">Jumlah Transaksi</div>
            <div className="mt-4 text-4xl md:text-5xl font-extrabold text-slate-800">
              {dashboardLoading ? "—" : transactionCountValue ?? 0}
            </div>
            <div className="mt-1 text-sm text-slate-500">Sesuai filter</div>
          </div>
        </section>

        {/* Chart */}
        <section className="rounded-3xl p-6 md:p-8 bg-white/40 backdrop-blur-[6px] border border-white/20 shadow-inner">
          <h2 className="text-2xl md:text-3xl font-semibold text-slate-900 mb-4">Penjualan</h2>
          <div className="w-full h-[360px] md:h-[420px] px-2 py-3">
            <Bar ref={chartRef} data={chartData} options={chartOptions} />
          </div>
        </section>

        {/* Produk Terlaris & Stok */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-2xl p-6 bg-white/60 backdrop-blur border border-white/20 shadow-lg">
            <h3 className="text-2xl font-bold text-slate-900 mb-4">Produk Terlaris</h3>
            <div className="space-y-4">
              {produkLoading ? (
                <div className="text-slate-600">Memuat produk...</div>
              ) : produkError ? (
                <div className="text-rose-600">Gagal memuat produk: {produkError}</div>
              ) : bestSeller.length === 0 ? (
                <div className="text-slate-600">Tidak ada produk</div>
              ) : (
                bestSeller.map((p) => (
                  <div key={p.id} className="rounded-xl overflow-hidden bg-white/50 border border-white/10">
                    <div className="px-3 py-2 bg-white/30 text-[12px] font-semibold text-slate-700">
  Terjual: {p.terjual}
</div>

                    <div className="flex items-center gap-4 p-4">
                      <div className="h-14 w-14 rounded-lg bg-white flex items-center justify-center overflow-hidden border">
                        <img src={p.image ?? "/images/placeholder.png"} alt={p.nama} className="h-10 w-10 object-contain" />
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="text-xs text-slate-500">
  {p.kategori ?? "—"}
</div>

                        <div className="text-lg font-semibold text-slate-900 truncate">{p.nama}</div>
                      </div>

                      <div className="text-right">
                        <div className="text-xs text-slate-500">Terjual</div>
                        <div className="text-sm font-semibold text-sky-700">
  {p.terjual} unit
</div>

                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="rounded-2xl p-6 bg-white/60 backdrop-blur border border-white/20 shadow-lg">
            <h3 className="text-2xl font-bold text-rose-600 mb-4">Stok Perlu Diperbarui</h3>

            <div className="space-y-4">
              {produkLoading ? (
                <div className="text-slate-600">Memuat produk...</div>
              ) : produkError ? (
                <div className="text-rose-600">Gagal memuat produk: {produkError}</div>
              ) : lowStock.length > 0 ? (
                lowStock.map((p) => (
                  <div key={p.id} className="rounded-xl overflow-hidden bg-white/50 border border-white/10">
                    <div className="px-3 py-2 bg-rose-50/40 text-[12px] font-semibold text-rose-600">Stok: Kurang</div>
                    <div className="flex items-center gap-4 p-4">
                      <div className="h-14 w-14 rounded-lg bg-white flex items-center justify-center overflow-hidden border">
                        <img src={p.image ?? "/images/placeholder.png"} alt={p.nama} className="h-10 w-10 object-contain" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-xs text-slate-500">{p.kategori}</div>
                        <div className="text-lg font-semibold text-slate-900 truncate">{p.nama}</div>
                      </div>
                      <div className="text-right">
                        <div className="text-xs text-slate-500">Sisa</div>
                        <div className="text-sm font-extrabold text-rose-600">
  {p.stok} unit
</div>


                      </div>
                    </div>
                  </div>
                ))
              ) : (
                <div className="text-slate-600">Semua stok aman 👍</div>
              )}
            </div>
          </div>
        </section>

        {/* bottom spacer */}
        <div className="h-24" />
      </div>
    </main>
  );
}
