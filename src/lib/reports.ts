import type { Database } from '@/types/database';

export type ReportPeriod = 'TODAY' | 'WEEK' | 'MONTH' | 'ALL' | 'CUSTOM';

export function extractErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) {
    return err.message;
  }
  if (typeof err === 'object' && err !== null && 'message' in err) {
    const msg = (err as { message?: unknown }).message;
    const code = 'code' in err ? (err as { code?: unknown }).code : undefined;
    if (typeof msg === 'string' && msg.trim()) {
      return typeof code === 'string' && code.trim() ? `${msg} (${code})` : msg;
    }
  }
  return fallback;
}

export function getSalesDateBounds(
  sales: PenjualanWithDetails[]
): { start: Date; end: Date } | null {
  if (!sales.length) return null;
  let minTime = Infinity;
  let maxTime = -Infinity;

  for (const s of sales) {
    const t = new Date(s.tanggal_transaksi).getTime();
    if (!Number.isFinite(t)) continue;
    if (t < minTime) minTime = t;
    if (t > maxTime) maxTime = t;
  }

  if (!Number.isFinite(minTime) || !Number.isFinite(maxTime)) return null;
  const start = new Date(minTime);
  start.setHours(0, 0, 0, 0);
  const end = new Date(maxTime);
  end.setHours(23, 59, 59, 999);
  return { start, end };
}

export type PenjualanDetailRow = Pick<
  Database['public']['Tables']['detail_penjualan']['Row'],
  | 'produk_id'
  | 'nama_produk_saat_transaksi'
  | 'satuan_saat_transaksi'
  | 'jumlah'
  | 'harga_jual_saat_transaksi'
  | 'harga_modal_saat_transaksi'
  | 'subtotal'
>;

export type PenjualanWithDetails = Pick<
  Database['public']['Tables']['penjualan']['Row'],
  | 'id'
  | 'no_faktur'
  | 'tanggal_transaksi'
  | 'nama_pembeli'
  | 'total'
  | 'status'
  | 'refund_amount'
  | 'cancel_reason'
> & {
  detail_penjualan: PenjualanDetailRow[] | null;
};

export type ProdukRow = Database['public']['Tables']['produk']['Row'];

export interface SalesSummary {
  omzet: number;
  keuntunganKotor: number;
  marginPersen: number;
  transaksiSelesai: number;
  rataRataTransaksi: number;
  itemTerjual: number;
  transaksiBatal: number;
  totalRefund: number;
}

export interface ChartBucket {
  key: string;
  label: string;
  fullLabel: string;
  omzet: number;
  laba: number;
  transaksi: number;
}

export interface TopProduct {
  produkId: string;
  namaProduk: string;
  satuan: string;
  totalQty: number;
  totalOmzet: number;
  totalLaba: number;
}

function roundQty(value: number): number {
  return Math.round(value * 1000) / 1000;
}

export function formatLocalDateInput(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseLocalDateInput(dateStr: string, endOfDay = false): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  const safeDate = new Date(
    Number.isFinite(y) ? y : new Date().getFullYear(),
    Number.isFinite(m) ? m - 1 : new Date().getMonth(),
    Number.isFinite(d) ? d : new Date().getDate()
  );
  if (endOfDay) {
    safeDate.setHours(23, 59, 59, 999);
  } else {
    safeDate.setHours(0, 0, 0, 0);
  }
  return safeDate;
}

export function getPeriodDateRange(
  period: ReportPeriod,
  customStart?: string,
  customEnd?: string,
  referenceDate: Date = new Date()
): { start: Date; end: Date; label: string } {
  const end = new Date(referenceDate);
  end.setHours(23, 59, 59, 999);

  if (period === 'TODAY') {
    const start = new Date(referenceDate);
    start.setHours(0, 0, 0, 0);
    return { start, end, label: 'Hari Ini' };
  }

  if (period === 'WEEK') {
    const start = new Date(referenceDate);
    start.setDate(start.getDate() - 6);
    start.setHours(0, 0, 0, 0);
    return { start, end, label: '7 Hari Terakhir' };
  }

  if (period === 'MONTH') {
    const start = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), 1);
    start.setHours(0, 0, 0, 0);
    return { start, end, label: 'Bulan Ini' };
  }

  if (period === 'ALL') {
    const start = new Date(2000, 0, 1);
    start.setHours(0, 0, 0, 0);
    return { start, end, label: 'Semua Waktu' };
  }

  const fallback = formatLocalDateInput(referenceDate);
  const rawStart = customStart || fallback;
  const rawEnd = customEnd || fallback;
  const startDate = parseLocalDateInput(rawStart, false);
  const endDate = parseLocalDateInput(rawEnd, true);

  if (startDate.getTime() > endDate.getTime()) {
    const swappedStart = parseLocalDateInput(rawEnd, false);
    const swappedEnd = parseLocalDateInput(rawStart, true);
    return {
      start: swappedStart,
      end: swappedEnd,
      label: `${formatShortDate(swappedStart)} – ${formatShortDate(swappedEnd)}`,
    };
  }

  return {
    start: startDate,
    end: endDate,
    label:
      rawStart === rawEnd
        ? formatShortDate(startDate)
        : `${formatShortDate(startDate)} – ${formatShortDate(endDate)}`,
  };
}

export function formatShortDate(date: Date): string {
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
  }).format(date);
}

export function formatRupiahRingkas(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1_000_000_000) {
    return `${sign}${(abs / 1_000_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  }
  if (abs >= 1_000_000) {
    return `${sign}${(abs / 1_000_000).toFixed(1).replace(/\.0$/, '')}jt`;
  }
  if (abs >= 1_000) {
    return `${sign}${Math.round(abs / 1_000)}rb`;
  }
  return `${sign}${Math.round(abs)}`;
}

export function calculateSalesSummary(sales: PenjualanWithDetails[]): SalesSummary {
  let omzet = 0;
  let keuntunganKotor = 0;
  let transaksiSelesai = 0;
  let itemTerjual = 0;
  let transaksiBatal = 0;
  let totalRefund = 0;

  for (const s of sales) {
    if (s.status === 'CANCELLED') {
      transaksiBatal += 1;
      totalRefund += Number(s.refund_amount ?? s.total ?? 0);
      continue;
    }

    transaksiSelesai += 1;
    omzet += Number(s.total || 0);

    if (s.detail_penjualan) {
      for (const d of s.detail_penjualan) {
        const qty = Number(d.jumlah || 0);
        itemTerjual += qty;
        const labaItem =
          (Number(d.harga_jual_saat_transaksi || 0) -
            Number(d.harga_modal_saat_transaksi || 0)) *
          qty;
        keuntunganKotor += labaItem;
      }
    }
  }

  return {
    omzet,
    keuntunganKotor,
    marginPersen: omzet > 0 ? (keuntunganKotor / omzet) * 100 : 0,
    transaksiSelesai,
    rataRataTransaksi: transaksiSelesai > 0 ? omzet / transaksiSelesai : 0,
    itemTerjual: roundQty(itemTerjual),
    transaksiBatal,
    totalRefund,
  };
}

export function buildDailySeries(
  sales: PenjualanWithDetails[],
  start: Date,
  end: Date
): ChartBucket[] {
  const buckets = new Map<string, ChartBucket>();
  const cursor = new Date(start);
  cursor.setHours(0, 0, 0, 0);

  const last = new Date(end);
  last.setHours(0, 0, 0, 0);

  const dayFormatter = new Intl.DateTimeFormat('id-ID', { weekday: 'short' });
  const totalDays = Math.round((last.getTime() - cursor.getTime()) / 86_400_000) + 1;
  const useWeekday = totalDays <= 7;

  while (cursor.getTime() <= last.getTime()) {
    const key = formatLocalDateInput(cursor);
    buckets.set(key, {
      key,
      label: useWeekday ? dayFormatter.format(cursor) : String(cursor.getDate()),
      fullLabel: new Intl.DateTimeFormat('id-ID', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
      }).format(cursor),
      omzet: 0,
      laba: 0,
      transaksi: 0,
    });
    cursor.setDate(cursor.getDate() + 1);

    // Pengaman jika rentang kustom terlalu panjang
    if (buckets.size > 366) break;
  }

  // Fallback label pendek untuk rentang > 7 hari agar tetap unik
  if (!useWeekday && totalDays > 31) {
    for (const [key, bucket] of buckets.entries()) {
      const d = parseLocalDateInput(key);
      bucket.label = formatShortDate(d);
    }
  }

  for (const s of sales) {
    if (s.status !== 'COMPLETED') continue;
    const key = formatLocalDateInput(new Date(s.tanggal_transaksi));
    const bucket = buckets.get(key);
    if (!bucket) continue;

    bucket.omzet += Number(s.total || 0);
    bucket.transaksi += 1;

    if (s.detail_penjualan) {
      for (const d of s.detail_penjualan) {
        const qty = Number(d.jumlah || 0);
        bucket.laba +=
          (Number(d.harga_jual_saat_transaksi || 0) -
            Number(d.harga_modal_saat_transaksi || 0)) *
          qty;
      }
    }
  }

  return Array.from(buckets.values());
}

export function buildHourlySeries(sales: PenjualanWithDetails[]): ChartBucket[] {
  const blocks: ChartBucket[] = [
    { key: '00-03', label: '00', fullLabel: '00:00 – 03:59', omzet: 0, laba: 0, transaksi: 0 },
    { key: '04-07', label: '04', fullLabel: '04:00 – 07:59', omzet: 0, laba: 0, transaksi: 0 },
    { key: '08-11', label: '08', fullLabel: '08:00 – 11:59', omzet: 0, laba: 0, transaksi: 0 },
    { key: '12-15', label: '12', fullLabel: '12:00 – 15:59', omzet: 0, laba: 0, transaksi: 0 },
    { key: '16-19', label: '16', fullLabel: '16:00 – 19:59', omzet: 0, laba: 0, transaksi: 0 },
    { key: '20-23', label: '20', fullLabel: '20:00 – 23:59', omzet: 0, laba: 0, transaksi: 0 },
  ];

  for (const s of sales) {
    if (s.status !== 'COMPLETED') continue;
    const hour = new Date(s.tanggal_transaksi).getHours();
    const idx = Math.min(5, Math.max(0, Math.floor(hour / 4)));
    const bucket = blocks[idx];

    bucket.omzet += Number(s.total || 0);
    bucket.transaksi += 1;

    if (s.detail_penjualan) {
      for (const d of s.detail_penjualan) {
        const qty = Number(d.jumlah || 0);
        bucket.laba +=
          (Number(d.harga_jual_saat_transaksi || 0) -
            Number(d.harga_modal_saat_transaksi || 0)) *
          qty;
      }
    }
  }

  return blocks;
}

export function getTopProducts(
  sales: PenjualanWithDetails[],
  limit = 5
): TopProduct[] {
  const map = new Map<string, TopProduct>();

  for (const s of sales) {
    if (s.status !== 'COMPLETED' || !s.detail_penjualan) continue;

    for (const d of s.detail_penjualan) {
      const key = d.produk_id;
      const qty = Number(d.jumlah || 0);
      const omzet =
        Number(d.subtotal || Number(d.harga_jual_saat_transaksi || 0) * qty);
      const laba =
        (Number(d.harga_jual_saat_transaksi || 0) -
          Number(d.harga_modal_saat_transaksi || 0)) *
        qty;

      const existing = map.get(key);
      if (existing) {
        existing.totalQty = roundQty(existing.totalQty + qty);
        existing.totalOmzet += omzet;
        existing.totalLaba += laba;
      } else {
        map.set(key, {
          produkId: key,
          namaProduk: d.nama_produk_saat_transaksi,
          satuan: d.satuan_saat_transaksi,
          totalQty: roundQty(qty),
          totalOmzet: omzet,
          totalLaba: laba,
        });
      }
    }
  }

  return Array.from(map.values())
    .sort((a, b) => b.totalOmzet - a.totalOmzet || b.totalQty - a.totalQty)
    .slice(0, limit);
}

export function getLowStockProducts(products: ProdukRow[]): ProdukRow[] {
  return products
    .filter((p) => p.is_active && Number(p.stok) <= Number(p.stok_minimum))
    .sort((a, b) => {
      const stockDiff = Number(a.stok) - Number(b.stok);
      if (stockDiff !== 0) return stockDiff;
      const ratioA = Number(a.stok) / Math.max(Number(a.stok_minimum), 1);
      const ratioB = Number(b.stok) / Math.max(Number(b.stok_minimum), 1);
      return ratioA - ratioB;
    });
}

function sanitizeCsvCell(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const formulaSafe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(formulaSafe)) {
    return `"${formulaSafe.replace(/"/g, '""')}"`;
  }
  return formulaSafe;
}

export function buildSalesCsv(sales: PenjualanWithDetails[]): string {
  const headers = [
    'No Faktur',
    'Tanggal',
    'Status',
    'Nama Pembeli',
    'Total Penjualan',
    'Estimasi Laba Kotor',
    'Refund',
    'Jumlah Item',
    'Alasan Batal',
  ];

  const rows = sales.map((s) => {
    const isCompleted = s.status === 'COMPLETED';
    let itemCount = 0;
    let laba = 0;

    if (s.detail_penjualan) {
      for (const d of s.detail_penjualan) {
        const qty = Number(d.jumlah || 0);
        itemCount += qty;
        if (isCompleted) {
          laba +=
            (Number(d.harga_jual_saat_transaksi || 0) -
              Number(d.harga_modal_saat_transaksi || 0)) *
            qty;
        }
      }
    }

    const tanggal = new Intl.DateTimeFormat('id-ID', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(s.tanggal_transaksi));

    return [
      s.no_faktur,
      tanggal,
      isCompleted ? 'SELESAI' : 'DIBATALKAN',
      s.nama_pembeli || '-',
      Number(s.total || 0),
      isCompleted ? Math.round(laba) : 0,
      isCompleted ? 0 : Number(s.refund_amount ?? s.total ?? 0),
      roundQty(itemCount),
      s.cancel_reason || '-',
    ]
      .map(sanitizeCsvCell)
      .join(',');
  });

  return [headers.map(sanitizeCsvCell).join(','), ...rows].join('\r\n');
}
