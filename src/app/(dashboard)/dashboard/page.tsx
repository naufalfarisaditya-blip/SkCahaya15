'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  TrendingUp,
  ShoppingCart,
  PackagePlus,
  Scale,
  BarChart3,
  AlertTriangle,
  ChevronRight,
  RefreshCw,
  Receipt,
  CheckCircle2,
  XCircle,
  Trophy,
  Package,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { SalesBarChart } from '@/components/laporan/sales-bar-chart';
import { createClient } from '@/lib/supabase/client';
import {
  formatRupiah,
  formatKuantitas,
  formatTanggalIndonesia,
  cn,
} from '@/lib/utils';
import {
  getPeriodDateRange,
  formatLocalDateInput,
  formatShortDate,
  calculateSalesSummary,
  buildDailySeries,
  getTopProducts,
  getLowStockProducts,
  extractErrorMessage,
  type PenjualanWithDetails,
  type ProdukRow,
} from '@/lib/reports';

type RecentTransactionRow = Pick<
  PenjualanWithDetails,
  'id' | 'no_faktur' | 'tanggal_transaksi' | 'nama_pembeli' | 'total' | 'status'
>;

export default function DashboardPage() {
  const supabase = createClient();

  const [loading, setLoading] = React.useState(true);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [weekSales, setWeekSales] = React.useState<PenjualanWithDetails[]>([]);
  const [recentTransactions, setRecentTransactions] = React.useState<RecentTransactionRow[]>([]);
  const [products, setProducts] = React.useState<ProdukRow[]>([]);
  const [lastUpdated, setLastUpdated] = React.useState<Date | null>(null);

  const loadDashboard = React.useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);

    const errors: string[] = [];
    const weekRange = getPeriodDateRange('WEEK');

    const [salesRes, recentRes, productsRes] = await Promise.all([
      supabase
        .from('penjualan')
        .select(
          'id, no_faktur, tanggal_transaksi, nama_pembeli, total, status, refund_amount, cancel_reason, detail_penjualan(produk_id, nama_produk_saat_transaksi, satuan_saat_transaksi, jumlah, harga_jual_saat_transaksi, harga_modal_saat_transaksi, subtotal)'
        )
        .gte('tanggal_transaksi', weekRange.start.toISOString())
        .lte('tanggal_transaksi', weekRange.end.toISOString())
        .order('tanggal_transaksi', { ascending: false }),
      supabase
        .from('penjualan')
        .select('id, no_faktur, tanggal_transaksi, nama_pembeli, total, status')
        .order('tanggal_transaksi', { ascending: false })
        .limit(5),
      supabase
        .from('produk')
        .select('*')
        .eq('is_active', true)
        .order('stok', { ascending: true }),
    ]);

    if (salesRes.error) {
      errors.push(`Penjualan: ${extractErrorMessage(salesRes.error, 'gagal dimuat')}`);
    } else {
      setWeekSales((salesRes.data ?? []) as unknown as PenjualanWithDetails[]);
    }

    if (recentRes.error) {
      errors.push(`Transaksi terbaru: ${extractErrorMessage(recentRes.error, 'gagal dimuat')}`);
    } else {
      setRecentTransactions((recentRes.data ?? []) as RecentTransactionRow[]);
    }

    if (productsRes.error) {
      errors.push(`Produk: ${extractErrorMessage(productsRes.error, 'gagal dimuat')}`);
    } else {
      setProducts((productsRes.data ?? []) as ProdukRow[]);
    }

    if (errors.length > 0) {
      setErrorMsg(errors.join(' | '));
    }

    setLastUpdated(new Date());
    setLoading(false);
  }, [supabase]);

  React.useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const todayKey = formatLocalDateInput(new Date());
  const weekRange = React.useMemo(() => getPeriodDateRange('WEEK'), []);

  const todaySales = React.useMemo(
    () =>
      weekSales.filter(
        (s) => formatLocalDateInput(new Date(s.tanggal_transaksi)) === todayKey
      ),
    [weekSales, todayKey]
  );

  const todaySummary = React.useMemo(
    () => calculateSalesSummary(todaySales),
    [todaySales]
  );

  const weekSummary = React.useMemo(
    () => calculateSalesSummary(weekSales),
    [weekSales]
  );

  const dailyChartData = React.useMemo(
    () => buildDailySeries(weekSales, weekRange.start, weekRange.end),
    [weekSales, weekRange]
  );

  const topProducts = React.useMemo(
    () => getTopProducts(weekSales, 5),
    [weekSales]
  );

  const lowStockProducts = React.useMemo(
    () => getLowStockProducts(products),
    [products]
  );

  const todayFormatted = new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date());

  return (
    <div className="flex flex-col flex-1 px-4 pt-3 pb-6 space-y-4">
      {/* Greeting & Refresh Bar */}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-sm font-bold text-zinc-900 truncate">
            Ringkasan Toko
          </h2>
          <p className="text-[11px] text-zinc-500 truncate">
            {todayFormatted}
          </p>
        </div>
        <button
          type="button"
          onClick={loadDashboard}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-zinc-200 text-[11px] font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 transition-colors shrink-0"
          aria-label="Muat ulang data dashboard"
        >
          <RefreshCw className={cn('w-3.5 h-3.5', loading && 'animate-spin')} />
          Segarkan
        </button>
      </div>

      {/* Error State */}
      {errorMsg && (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-2xl text-xs text-rose-700 flex items-start justify-between gap-2">
          <div>
            <p className="font-semibold">Gagal memuat ringkasan</p>
            <p className="text-[11px] mt-0.5">{errorMsg}</p>
          </div>
          <button
            type="button"
            onClick={loadDashboard}
            className="text-[11px] font-bold underline shrink-0"
          >
            Coba Lagi
          </button>
        </div>
      )}

      {/* Hero Omzet & Laba Hari Ini */}
      <section className="bg-gradient-to-br from-blue-600 to-blue-700 rounded-3xl p-5 text-white shadow-lg shadow-blue-200/60 space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-[11px] font-medium text-blue-100">
              Omzet Penjualan Hari Ini
            </p>
            <p className="text-2xl font-black tracking-tight mt-0.5">
              {loading ? '...' : formatRupiah(todaySummary.omzet)}
            </p>
          </div>
          <div className="w-10 h-10 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
            <TrendingUp className="w-5 h-5 text-white" />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 pt-3 border-t border-white/20">
          <div>
            <span className="text-[10px] text-blue-100 block">
              Est. Laba Kotor
            </span>
            <span className="text-sm font-bold text-white">
              {loading ? '...' : formatRupiah(todaySummary.keuntunganKotor)}
            </span>
            {!loading && todaySummary.omzet > 0 && (
              <span className="text-[10px] text-emerald-200 ml-1 font-medium">
                ({todaySummary.marginPersen.toFixed(1)}%)
              </span>
            )}
          </div>
          <div>
            <span className="text-[10px] text-blue-100 block">
              Transaksi Selesai
            </span>
            <span className="text-sm font-bold text-white">
              {loading ? '...' : `${todaySummary.transaksiSelesai} transaksi`}
            </span>
          </div>
        </div>
      </section>

      {/* Info jika 7 hari terakhir kosong tapi database punya transaksi lama */}
      {!loading && !errorMsg && weekSales.length === 0 && recentTransactions.length > 0 && (
        <div className="p-3 bg-amber-50 border border-amber-200 rounded-2xl text-[11px] text-amber-800 leading-relaxed">
          Belum ada transaksi pada rentang 7 hari terakhir (
          <strong>
            {formatShortDate(weekRange.start)} – {formatShortDate(weekRange.end)}
          </strong>
          ). Transaksi terakhir tercatat pada{' '}
          <strong>{formatTanggalIndonesia(recentTransactions[0].tanggal_transaksi)}</strong>.{' '}
          <Link href="/laporan?period=ALL" className="font-bold underline">
            Lihat Semua Waktu di Laporan &rarr;
          </Link>
        </div>
      )}

      {/* Notifikasi Transaksi Batal Hari Ini */}
      {!loading && todaySummary.transaksiBatal > 0 && (
        <div className="px-3.5 py-2.5 bg-rose-50 border border-rose-200 rounded-2xl flex items-center justify-between gap-2 text-xs text-rose-800">
          <div className="flex items-center gap-2 min-w-0">
            <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span className="truncate">
              <strong>{todaySummary.transaksiBatal}</strong> transaksi dibatalkan hari ini
            </span>
          </div>
          <span className="font-bold text-rose-700 shrink-0">
            {formatRupiah(todaySummary.totalRefund)}
          </span>
        </div>
      )}

      {/* Aksi Cepat */}
      <section className="grid grid-cols-4 gap-2">
        {[
          { label: 'Kasir', href: '/kasir', icon: ShoppingCart, color: 'bg-blue-50 text-blue-600' },
          { label: 'Stok Masuk', href: '/stok/barang-masuk', icon: PackagePlus, color: 'bg-emerald-50 text-emerald-600' },
          { label: 'Opname', href: '/stok/penyesuaian', icon: Scale, color: 'bg-amber-50 text-amber-600' },
          { label: 'Laporan', href: '/laporan', icon: BarChart3, color: 'bg-indigo-50 text-indigo-600' },
        ].map((action) => {
          const Icon = action.icon;
          return (
            <Link
              key={action.href}
              href={action.href}
              className="bg-white rounded-2xl p-2.5 border border-zinc-100 shadow-xs flex flex-col items-center justify-center gap-1.5 hover:border-blue-200 active:scale-[0.98] transition-all text-center"
            >
              <div className={cn('w-9 h-9 rounded-xl flex items-center justify-center', action.color)}>
                <Icon className="w-4 h-4" />
              </div>
              <span className="text-[10px] font-semibold text-zinc-700 leading-tight">
                {action.label}
              </span>
            </Link>
          );
        })}
      </section>

      {/* Mini Stats Grid */}
      <section className="grid grid-cols-2 gap-3">
        <div className="bg-white rounded-2xl p-3.5 border border-zinc-100 shadow-xs">
          <span className="text-[11px] text-zinc-500 block">Barang Terjual</span>
          <span className="text-lg font-black text-zinc-900 mt-0.5 block">
            {loading ? '...' : `${todaySummary.itemTerjual}`}
          </span>
          <span className="text-[10px] text-zinc-400">Hari ini</span>
        </div>

        <div className="bg-white rounded-2xl p-3.5 border border-zinc-100 shadow-xs">
          <span className="text-[11px] text-zinc-500 block">Omzet 7 Hari</span>
          <span className="text-lg font-black text-zinc-900 mt-0.5 block truncate">
            {loading ? '...' : formatRupiah(weekSummary.omzet)}
          </span>
          <span className="text-[10px] text-zinc-400">
            {loading ? '' : `${weekSummary.transaksiSelesai} transaksi selesai`}
          </span>
        </div>

        <div className="bg-white rounded-2xl p-3.5 border border-zinc-100 shadow-xs">
          <span className="text-[11px] text-zinc-500 block">Produk Aktif</span>
          <span className="text-lg font-black text-zinc-900 mt-0.5 block">
            {loading ? '...' : products.length}
          </span>
          <Link href="/produk" className="text-[10px] text-blue-600 font-semibold hover:underline">
            Kelola produk &rarr;
          </Link>
        </div>

        <div
          className={cn(
            'rounded-2xl p-3.5 border shadow-xs',
            !loading && lowStockProducts.length > 0
              ? 'bg-amber-50/70 border-amber-200'
              : 'bg-white border-zinc-100'
          )}
        >
          <span className="text-[11px] text-zinc-600 block">Stok Menipis</span>
          <span
            className={cn(
              'text-lg font-black mt-0.5 block',
              !loading && lowStockProducts.length > 0 ? 'text-amber-700' : 'text-zinc-900'
            )}
          >
            {loading ? '...' : lowStockProducts.length}
          </span>
          <span className="text-[10px] text-zinc-500">
            {!loading && lowStockProducts.length > 0
              ? 'Perlu restok segera'
              : 'Semua stok aman'}
          </span>
        </div>
      </section>

      {/* Grafik Tren 7 Hari */}
      <SalesBarChart
        title="Tren 7 Hari Terakhir"
        subtitle="Ketuk batang untuk melihat rincian harian"
        data={dailyChartData}
        loading={loading}
      />

      {/* Produk Terlaris 7 Hari */}
      <section className="bg-white rounded-3xl p-4 border border-zinc-100 shadow-xs">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-xs font-bold text-zinc-900 flex items-center gap-1.5">
            <Trophy className="w-4 h-4 text-amber-500" />
            Produk Terlaris (7 Hari)
          </h3>
          <Link
            href="/laporan"
            className="text-[11px] font-semibold text-blue-600 hover:underline flex items-center"
          >
            Selengkapnya
            <ChevronRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {loading ? (
          <div className="space-y-2 animate-pulse">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-10 bg-zinc-100 rounded-xl" />
            ))}
          </div>
        ) : topProducts.length === 0 ? (
          <p className="text-xs text-zinc-400 text-center py-6">
            Belum ada produk terjual dalam 7 hari terakhir.
          </p>
        ) : (
          <div className="space-y-2">
            {topProducts.map((item, idx) => (
              <div
                key={item.produkId}
                className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-100"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={cn(
                      'w-6 h-6 rounded-lg text-[11px] font-black flex items-center justify-center shrink-0',
                      idx === 0
                        ? 'bg-amber-100 text-amber-700'
                        : 'bg-zinc-200/70 text-zinc-600'
                    )}
                  >
                    {idx + 1}
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-zinc-900 truncate">
                      {item.namaProduk}
                    </p>
                    <p className="text-[10px] text-zinc-500">
                      Terjual {formatKuantitas(item.totalQty, item.satuan)}
                    </p>
                  </div>
                </div>
                <span className="text-xs font-bold text-blue-600 shrink-0">
                  {formatRupiah(item.totalOmzet)}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Peringatan Stok Menipis */}
      <section className="bg-white rounded-3xl p-4 border border-zinc-100 shadow-xs">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-xs font-bold text-zinc-900 flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4 text-amber-500" />
            Peringatan Stok Menipis
          </h3>
          <Link
            href="/stok/barang-masuk"
            className="text-[11px] font-semibold text-blue-600 hover:underline flex items-center"
          >
            Restok
            <ChevronRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {loading ? (
          <div className="space-y-2 animate-pulse">
            {[1, 2].map((i) => (
              <div key={i} className="h-10 bg-zinc-100 rounded-xl" />
            ))}
          </div>
        ) : lowStockProducts.length === 0 ? (
          <div className="flex items-center gap-2 p-3 rounded-xl bg-emerald-50 border border-emerald-100 text-xs text-emerald-700">
            <Package className="w-4 h-4 shrink-0" />
            <span>Semua stok produk aktif berada di atas batas minimum.</span>
          </div>
        ) : (
          <div className="space-y-2">
            {lowStockProducts.slice(0, 5).map((p) => {
              const isEmpty = Number(p.stok) <= 0;
              return (
                <div
                  key={p.id}
                  className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-100"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-zinc-900 truncate">
                      {p.nama_produk}
                    </p>
                    <p className="text-[10px] text-zinc-500">
                      Sisa {formatKuantitas(Number(p.stok), p.satuan)} &bull; Min.{' '}
                      {formatKuantitas(Number(p.stok_minimum), p.satuan)}
                    </p>
                  </div>
                  <Badge variant={isEmpty ? 'danger' : 'warning'} className="shrink-0">
                    {isEmpty ? 'Habis' : 'Menipis'}
                  </Badge>
                </div>
              );
            })}
            {lowStockProducts.length > 5 && (
              <Link
                href="/produk"
                className="block text-center text-[11px] font-semibold text-zinc-500 hover:text-blue-600 pt-1"
              >
                Lihat {lowStockProducts.length - 5} produk lainnya &rarr;
              </Link>
            )}
          </div>
        )}
      </section>

      {/* Transaksi Terbaru */}
      <section className="bg-white rounded-3xl p-4 border border-zinc-100 shadow-xs">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-xs font-bold text-zinc-900 flex items-center gap-1.5">
            <Receipt className="w-4 h-4 text-blue-600" />
            Transaksi Terbaru
          </h3>
          <Link
            href="/riwayat"
            className="text-[11px] font-semibold text-blue-600 hover:underline flex items-center"
          >
            Semua
            <ChevronRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {loading ? (
          <div className="space-y-2 animate-pulse">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-12 bg-zinc-100 rounded-xl" />
            ))}
          </div>
        ) : recentTransactions.length === 0 ? (
          <p className="text-xs text-zinc-400 text-center py-6">
            Belum ada transaksi tercatat di database.
          </p>
        ) : (
          <div className="space-y-2">
            {recentTransactions.map((trx) => {
              const isCompleted = trx.status === 'COMPLETED';
              return (
                <Link
                  key={trx.id}
                  href={`/riwayat/${trx.id}`}
                  className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-100 hover:border-blue-200 transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {isCompleted ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                    ) : (
                      <XCircle className="w-4 h-4 text-rose-500 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-zinc-900 truncate">
                        {trx.no_faktur}
                      </p>
                      <p className="text-[10px] text-zinc-500 truncate">
                        {formatTanggalIndonesia(trx.tanggal_transaksi)}
                        {trx.nama_pembeli ? ` • ${trx.nama_pembeli}` : ''}
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p
                      className={cn(
                        'text-xs font-bold',
                        isCompleted ? 'text-zinc-900' : 'text-rose-500 line-through'
                      )}
                    >
                      {formatRupiah(trx.total)}
                    </p>
                    <span className="text-[10px] text-zinc-400">
                      {isCompleted ? 'Selesai' : 'Batal'}
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {/* Link CTA ke Rekap Lengkap */}
      <Link
        href="/laporan"
        className="w-full bg-blue-50 hover:bg-blue-100 border border-blue-200/80 rounded-2xl p-3.5 flex items-center justify-between transition-colors"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <BarChart3 className="w-5 h-5 text-blue-600 shrink-0" />
          <div className="min-w-0">
            <p className="text-xs font-bold text-blue-900 truncate">
              Buka Laporan & Rekap Lengkap
            </p>
            <p className="text-[10px] text-blue-700 truncate">
              Filter tanggal kustom, cetak rekap, dan ekspor CSV
            </p>
          </div>
        </div>
        <ChevronRight className="w-4 h-4 text-blue-600 shrink-0" />
      </Link>

      {lastUpdated && (
        <p className="text-center text-[10px] text-zinc-400">
          Diperbarui pukul{' '}
          {new Intl.DateTimeFormat('id-ID', {
            hour: '2-digit',
            minute: '2-digit',
          }).format(lastUpdated)}
        </p>
      )}
    </div>
  );
}
