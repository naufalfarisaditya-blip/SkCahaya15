'use client';

import * as React from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  TrendingUp,
  DollarSign,
  Download,
  Printer,
  Trophy,
  XCircle,
  CheckCircle2,
  Receipt,
  Calendar,
} from 'lucide-react';
import { SalesBarChart } from '@/components/laporan/sales-bar-chart';
import { createClient } from '@/lib/supabase/client';
import {
  formatRupiah,
  formatKuantitas,
  formatTanggalIndonesia,
  cn,
} from '@/lib/utils';
import { TOKO_INFO } from '@/lib/constants';
import {
  type ReportPeriod,
  type PenjualanWithDetails,
  formatLocalDateInput,
  getPeriodDateRange,
  getSalesDateBounds,
  calculateSalesSummary,
  buildDailySeries,
  buildHourlySeries,
  getTopProducts,
  buildSalesCsv,
  extractErrorMessage,
} from '@/lib/reports';

export default function LaporanPage() {
  const supabase = createClient();
  const searchParams = useSearchParams();

  const initialPeriod = React.useMemo<ReportPeriod>(() => {
    const param = searchParams.get('period');
    if (
      param === 'TODAY' ||
      param === 'WEEK' ||
      param === 'MONTH' ||
      param === 'ALL' ||
      param === 'CUSTOM'
    ) {
      return param;
    }
    return 'TODAY';
  }, [searchParams]);

  const todayStr = React.useMemo(() => formatLocalDateInput(new Date()), []);
  const [period, setPeriod] = React.useState<ReportPeriod>(initialPeriod);
  const [customStart, setCustomStart] = React.useState(todayStr);
  const [customEnd, setCustomEnd] = React.useState(todayStr);
  const [trxFilter, setTrxFilter] = React.useState<'ALL' | 'COMPLETED' | 'CANCELLED'>('ALL');

  const [loading, setLoading] = React.useState(true);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [sales, setSales] = React.useState<PenjualanWithDetails[]>([]);

  const range = React.useMemo(
    () => getPeriodDateRange(period, customStart, customEnd),
    [period, customStart, customEnd]
  );

  const fetchReport = React.useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);

    try {
      let query = supabase
        .from('penjualan')
        .select(
          'id, no_faktur, tanggal_transaksi, nama_pembeli, total, status, refund_amount, cancel_reason, detail_penjualan(produk_id, nama_produk_saat_transaksi, satuan_saat_transaksi, jumlah, harga_jual_saat_transaksi, harga_modal_saat_transaksi, subtotal)'
        )
        .order('tanggal_transaksi', { ascending: false });

      if (period !== 'ALL') {
        query = query
          .gte('tanggal_transaksi', range.start.toISOString())
          .lte('tanggal_transaksi', range.end.toISOString());
      }

      const { data, error } = await query;

      if (error) throw error;
      setSales((data ?? []) as unknown as PenjualanWithDetails[]);
    } catch (err) {
      const message = extractErrorMessage(err, 'Gagal memuat data laporan');
      setErrorMsg(message);
      setSales([]);
    } finally {
      setLoading(false);
    }
  }, [supabase, period, range.start, range.end]);

  React.useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  const summary = React.useMemo(() => calculateSalesSummary(sales), [sales]);

  const chartData = React.useMemo(() => {
    if (period === 'TODAY') {
      return buildHourlySeries(sales);
    }
    if (period === 'ALL') {
      const bounds = getSalesDateBounds(sales);
      if (!bounds) return [];
      return buildDailySeries(sales, bounds.start, bounds.end);
    }
    return buildDailySeries(sales, range.start, range.end);
  }, [period, sales, range.start, range.end]);

  const topProducts = React.useMemo(() => getTopProducts(sales, 10), [sales]);

  const filteredTransactions = React.useMemo(() => {
    if (trxFilter === 'ALL') return sales;
    return sales.filter((s) => s.status === trxFilter);
  }, [sales, trxFilter]);

  const handleExportCsv = () => {
    if (!sales.length) return;
    const csvContent = `\uFEFF${buildSalesCsv(sales)}`;
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const bounds = period === 'ALL' ? getSalesDateBounds(sales) : null;
    const startSlug = formatLocalDateInput(bounds ? bounds.start : range.start);
    const endSlug = formatLocalDateInput(bounds ? bounds.end : range.end);
    link.href = url;
    link.download = `rekap-cahaya15-${startSlug}${startSlug !== endSlug ? `-sd-${endSlug}` : ''}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-col flex-1 px-4 pt-3 pb-8 space-y-4">
      {/* Header khusus cetak */}
      <div className="hidden print:block text-center border-b border-zinc-300 pb-3 mb-2">
        <h1 className="text-base font-black text-zinc-900">{TOKO_INFO.nama}</h1>
        <p className="text-[11px] text-zinc-600">{TOKO_INFO.alamat}</p>
        <p className="text-xs font-bold text-zinc-800 mt-2">
          Laporan & Rekap Penjualan — {range.label}
        </p>
      </div>

      {/* Top Bar */}
      <div className="flex items-center justify-between gap-2 print:hidden">
        <Link
          href="/dashboard"
          className="flex items-center gap-1.5 text-xs text-zinc-600 hover:text-zinc-900 font-medium"
        >
          <ArrowLeft className="w-4 h-4" />
          Dashboard
        </Link>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={loading || sales.length === 0}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white border border-zinc-200 text-[11px] font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-40 transition-colors"
            title="Unduh rekap dalam format CSV (Excel)"
          >
            <Download className="w-3.5 h-3.5" />
            CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            disabled={loading}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white border border-zinc-200 text-[11px] font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-40 transition-colors"
            title="Cetak rekap penjualan"
          >
            <Printer className="w-3.5 h-3.5" />
            Cetak
          </button>
        </div>
      </div>

      {/* Filter Periode */}
      <div className="space-y-2 print:hidden">
        <div className="flex items-center gap-1 bg-zinc-100 p-1 rounded-xl">
          {[
            { label: 'Hari Ini', value: 'TODAY' },
            { label: '7 Hari', value: 'WEEK' },
            { label: 'Bulan', value: 'MONTH' },
            { label: 'Semua', value: 'ALL' },
            { label: 'Tanggal', value: 'CUSTOM' },
          ].map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => setPeriod(tab.value as ReportPeriod)}
              className={cn(
                'flex-1 py-1.5 text-[11px] font-semibold rounded-lg transition-all',
                period === tab.value
                  ? 'bg-white text-zinc-900 shadow-xs'
                  : 'text-zinc-500 hover:text-zinc-800'
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {period === 'CUSTOM' && (
          <div className="bg-white border border-zinc-200 rounded-2xl p-3 grid grid-cols-2 gap-2.5">
            <label className="block">
              <span className="text-[10px] font-semibold text-zinc-500 flex items-center gap-1 mb-1">
                <Calendar className="w-3 h-3" />
                Dari
              </span>
              <input
                type="date"
                value={customStart}
                max={todayStr}
                onChange={(e) => setCustomStart(e.target.value)}
                className="w-full h-9 px-2.5 rounded-xl border border-zinc-200 text-xs text-zinc-900 bg-slate-50 focus:outline-none focus:border-blue-500"
              />
            </label>
            <label className="block">
              <span className="text-[10px] font-semibold text-zinc-500 flex items-center gap-1 mb-1">
                <Calendar className="w-3 h-3" />
                Sampai
              </span>
              <input
                type="date"
                value={customEnd}
                max={todayStr}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="w-full h-9 px-2.5 rounded-xl border border-zinc-200 text-xs text-zinc-900 bg-slate-50 focus:outline-none focus:border-blue-500"
              />
            </label>
          </div>
        )}
      </div>

      {/* Label periode aktif */}
      <p className="text-[11px] text-zinc-500 -mt-1 print:hidden">
        Periode aktif: <strong className="text-zinc-700">{range.label}</strong>
      </p>

      {/* Error State */}
      {errorMsg && (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-2xl text-xs text-rose-700 flex items-start justify-between gap-2 print:hidden">
          <div>
            <p className="font-semibold">Gagal memuat laporan</p>
            <p className="text-[11px] mt-0.5">{errorMsg}</p>
          </div>
          <button
            type="button"
            onClick={fetchReport}
            className="text-[11px] font-bold underline shrink-0"
          >
            Coba Lagi
          </button>
        </div>
      )}

      {/* Metric Cards */}
      <div className="space-y-3">
        {/* Card Omzet */}
        <div className="bg-white rounded-3xl p-5 border border-zinc-100 shadow-xs">
          <div className="flex items-center justify-between text-xs text-zinc-500 mb-1">
            <span className="font-semibold">Total Omzet Penjualan</span>
            <div className="w-8 h-8 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center">
              <DollarSign className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-blue-600">
            {loading ? '...' : formatRupiah(summary.omzet)}
          </div>
          <p className="text-[11px] text-zinc-400 mt-1">
            Dari {summary.transaksiSelesai} transaksi selesai (transaksi batal dikecualikan)
          </p>
        </div>

        {/* Card Keuntungan Kotor */}
        <div className="bg-white rounded-3xl p-5 border border-zinc-100 shadow-xs">
          <div className="flex items-center justify-between text-xs text-zinc-500 mb-1">
            <span className="font-semibold">Keuntungan Kotor (Estimasi)</span>
            <div className="w-8 h-8 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <div className="text-2xl font-black text-emerald-600">
              {loading ? '...' : formatRupiah(summary.keuntunganKotor)}
            </div>
            {!loading && summary.omzet > 0 && (
              <span className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                Margin {summary.marginPersen.toFixed(1)}%
              </span>
            )}
          </div>
          <p className="text-[11px] text-zinc-400 mt-1">
            Dihitung dari selisih harga jual dan modal snapshot saat transaksi
          </p>
        </div>

        {/* Mini stats */}
        <div className="grid grid-cols-2 gap-3">
          <div className="bg-white rounded-2xl p-4 border border-zinc-100 shadow-xs">
            <span className="text-[11px] text-zinc-500 block mb-1">Transaksi Selesai</span>
            <span className="text-lg font-black text-zinc-900">
              {loading ? '...' : `${summary.transaksiSelesai} kali`}
            </span>
          </div>

          <div className="bg-white rounded-2xl p-4 border border-zinc-100 shadow-xs">
            <span className="text-[11px] text-zinc-500 block mb-1">Barang Terjual</span>
            <span className="text-lg font-black text-zinc-900">
              {loading ? '...' : `${summary.itemTerjual} item`}
            </span>
          </div>

          <div className="bg-white rounded-2xl p-4 border border-zinc-100 shadow-xs">
            <span className="text-[11px] text-zinc-500 block mb-1">Rata-rata / Transaksi</span>
            <span className="text-base font-black text-zinc-900 block truncate">
              {loading ? '...' : formatRupiah(summary.rataRataTransaksi)}
            </span>
          </div>

          <div
            className={cn(
              'rounded-2xl p-4 border shadow-xs',
              !loading && summary.transaksiBatal > 0
                ? 'bg-rose-50/70 border-rose-200'
                : 'bg-white border-zinc-100'
            )}
          >
            <span className="text-[11px] text-zinc-600 block mb-1">Dibatalkan / Refund</span>
            <span
              className={cn(
                'text-base font-black block truncate',
                !loading && summary.transaksiBatal > 0 ? 'text-rose-700' : 'text-zinc-900'
              )}
            >
              {loading ? '...' : `${summary.transaksiBatal} (${formatRupiah(summary.totalRefund)})`}
            </span>
          </div>
        </div>
      </div>

      {/* Grafik Tren */}
      <SalesBarChart
        title={period === 'TODAY' ? 'Distribusi Jam Penjualan' : 'Tren Penjualan Harian'}
        subtitle={
          period === 'TODAY'
            ? 'Dikelompokkan per 4 jam untuk melihat jam ramai'
            : `Periode ${range.label}`
        }
        data={chartData}
        loading={loading}
      />

      {/* Produk Terlaris */}
      <section className="bg-white rounded-3xl p-4 border border-zinc-100 shadow-xs">
        <h3 className="text-xs font-bold text-zinc-900 flex items-center gap-1.5 mb-3">
          <Trophy className="w-4 h-4 text-amber-500" />
          Produk Terlaris ({range.label})
        </h3>

        {loading ? (
          <div className="space-y-2 animate-pulse">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-11 bg-zinc-100 rounded-xl" />
            ))}
          </div>
        ) : topProducts.length === 0 ? (
          <p className="text-xs text-zinc-400 text-center py-6">
            Belum ada produk terjual pada periode ini.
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
                      idx < 3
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
                      Terjual {formatKuantitas(item.totalQty, item.satuan)} &bull; Laba{' '}
                      {formatRupiah(item.totalLaba)}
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

      {/* Daftar Transaksi Periode Ini */}
      <section className="bg-white rounded-3xl p-4 border border-zinc-100 shadow-xs">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h3 className="text-xs font-bold text-zinc-900 flex items-center gap-1.5">
            <Receipt className="w-4 h-4 text-blue-600" />
            Rincian Transaksi ({filteredTransactions.length})
          </h3>
        </div>

        <div className="flex items-center gap-1 bg-zinc-100 p-1 rounded-xl mb-3 print:hidden">
          {[
            { label: 'Semua', value: 'ALL' },
            { label: 'Selesai', value: 'COMPLETED' },
            { label: 'Batal', value: 'CANCELLED' },
          ].map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() =>
                setTrxFilter(tab.value as 'ALL' | 'COMPLETED' | 'CANCELLED')
              }
              className={cn(
                'flex-1 py-1 text-[11px] font-semibold rounded-lg transition-all',
                trxFilter === tab.value
                  ? 'bg-white text-zinc-900 shadow-xs'
                  : 'text-zinc-500 hover:text-zinc-800'
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="space-y-2 animate-pulse">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-12 bg-zinc-100 rounded-xl" />
            ))}
          </div>
        ) : filteredTransactions.length === 0 ? (
          <p className="text-xs text-zinc-400 text-center py-6">
            Tidak ada transaksi pada filter ini.
          </p>
        ) : (
          <div className="space-y-2">
            {filteredTransactions.slice(0, 30).map((trx) => {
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
                      {isCompleted ? 'Selesai' : 'Dibatalkan'}
                    </span>
                  </div>
                </Link>
              );
            })}
            {filteredTransactions.length > 30 && (
              <p className="text-[10px] text-zinc-400 text-center pt-1">
                Menampilkan 30 transaksi terbaru. Unduh CSV untuk seluruh data.
              </p>
            )}
          </div>
        )}
      </section>

      {/* Disclaimer PRD */}
      <div className="p-3 bg-slate-50 border border-slate-200 rounded-2xl text-[11px] text-zinc-500 leading-relaxed">
        <strong>Catatan:</strong> Laporan keuntungan ini adalah keuntungan kotor
        (tidak memperhitungkan biaya operasional atau pajak). Transaksi yang dibatalkan
        secara otomatis tidak dimasukkan dalam perhitungan omzet maupun keuntungan.
      </div>
    </div>
  );
}
