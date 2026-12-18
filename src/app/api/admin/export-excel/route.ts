import { NextResponse } from "next/server";
import { asc, eq, like } from "drizzle-orm";
import ExcelJS from "exceljs";
import { db } from "@/db";
import { kepalaKeluarga, pembayaranIuran, transaksiKas } from "@/db/schema";
import { requireAdminApi } from "@/lib/auth";
import { formatBulanLengkap } from "@/lib/iuran";
import { ensureAlokasiColumns } from "@/lib/kepala-keluarga";
import {
  hasUnsafeControlChars,
  isValidIsoDate,
  isValidYearMonthInRange,
} from "@/lib/validators";

export const runtime = "nodejs";

const BULAN_SINGKAT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
];

const BULAN_LENGKAP = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

const HEADER_FILL: ExcelJS.Fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FF007DB8" }, // Dell Spanish Blue
};

const SUBTLE_FILL: ExcelJS.Fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FFEFEFEF" }, // Dell Gallery
};

const TINT_BLUE_FILL: ExcelJS.Fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FFEBF6FC" },
};

const ZEBRA_FILL: ExcelJS.Fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FFF8FAFC" },
};

const PAID_CELL_FILL: ExcelJS.Fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FFECFDF5" },
};

const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: "thin", color: { argb: "FFCBD5E1" } },
  left: { style: "thin", color: { argb: "FFCBD5E1" } },
  bottom: { style: "thin", color: { argb: "FFCBD5E1" } },
  right: { style: "thin", color: { argb: "FFCBD5E1" } },
};

const HEADER_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: "thin", color: { argb: "FF005882" } },
  left: { style: "thin", color: { argb: "FF299FD3" } },
  bottom: { style: "medium", color: { argb: "FF005882" } },
  right: { style: "thin", color: { argb: "FF299FD3" } },
};

const RUPIAH_FORMAT = '"Rp "#,##0;-"Rp "#,##0;"Rp "0';

function getTanggalCetakIndo(): string {
  const now = new Date();
  const d = String(now.getDate()).padStart(2, "0");
  const m = BULAN_LENGKAP[now.getMonth()] ?? "";
  const y = now.getFullYear();
  return `${d} ${m} ${y}`;
}

function formatTanggalIndo(dateStr: string): string {
  const [thn, bln, tgl] = dateStr.split("-");
  const nama = BULAN_LENGKAP[parseInt(bln, 10) - 1] ?? bln;
  return `${tgl} ${nama} ${thn}`;
}

function sanitizeFileSegment(val: string): string {
  return val
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Mencegah Excel Formula Injection (=, +, -, @, tab, CR di awal sel teks).
 */
function safeExcelText(val: string): string {
  if (/^[=+\-@\t\r]/.test(val)) {
    return `'${val}`;
  }
  return val;
}

function styleHeaderRow(row: ExcelJS.Row, colCount: number) {
  row.height = 24;
  for (let col = 1; col <= colCount; col += 1) {
    const cell = row.getCell(col);
    cell.fill = HEADER_FILL;
    cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 10 };
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
    cell.border = HEADER_BORDER;
  }
}

async function buildIuranMatriksWorkbook(tahun: string, blokParam: string) {
  const [keluargaRows, pembayaranRows] = await db.batch([
    db
      .select({
        id: kepalaKeluarga.id,
        namaKepalaKeluarga: kepalaKeluarga.namaKepalaKeluarga,
        namaRumah: kepalaKeluarga.namaRumah,
        blok: kepalaKeluarga.blok,
      })
      .from(kepalaKeluarga)
      .orderBy(
        asc(kepalaKeluarga.blok),
        asc(kepalaKeluarga.namaRumah),
        asc(kepalaKeluarga.namaKepalaKeluarga)
      ),
    db
      .select({
        kepalaKeluargaId: pembayaranIuran.kepalaKeluargaId,
        bulan: pembayaranIuran.bulan,
      })
      .from(pembayaranIuran)
      .where(like(pembayaranIuran.bulan, `${tahun}-%`)),
  ]);

  const filterBlok = blokParam && blokParam !== "semua" ? blokParam : null;
  const filteredKeluarga = (
    filterBlok
      ? keluargaRows.filter((k) => k.blok === filterBlok)
      : [...keluargaRows]
  ).sort(
    (a, b) =>
      a.blok.localeCompare(b.blok, "id", { numeric: true }) ||
      a.namaRumah.localeCompare(b.namaRumah, "id", { numeric: true }) ||
      a.namaKepalaKeluarga.localeCompare(b.namaKepalaKeluarga, "id")
  );

  const paidByKk = new Map<number, Set<string>>();
  for (const row of pembayaranRows) {
    let set = paidByKk.get(row.kepalaKeluargaId);
    if (!set) {
      set = new Set<string>();
      paidByKk.set(row.kepalaKeluargaId, set);
    }
    set.add(row.bulan);
  }

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Pancaguyub RT 05";
  workbook.created = new Date();

  const sheet = workbook.addWorksheet(`Iuran ${tahun}`, {
    views: [{ state: "frozen", ySplit: 4 }],
    pageSetup: {
      orientation: "landscape",
      paperSize: 9, // A4
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    },
  });

  // Judul Laporan
  sheet.mergeCells("A1:O1");
  const titleCell = sheet.getCell("A1");
  titleCell.value = `REKAP PEMASUKAN IURAN KAS WARGA RT 05 / RW 02 — TAHUN ${tahun}`;
  titleCell.font = { bold: true, size: 13, color: { argb: "FF005882" } };
  titleCell.alignment = { horizontal: "center", vertical: "middle" };
  sheet.getRow(1).height = 24;

  sheet.mergeCells("A2:O2");
  const subtitleCell = sheet.getCell("A2");
  subtitleCell.value = `${filterBlok ? `Filter: ${filterBlok}` : "Seluruh Gang"} • Status Lunas (✓) / Belum Bayar (-) • Dicetak pada ${getTanggalCetakIndo()}`;
  subtitleCell.font = { italic: true, size: 9.5, color: { argb: "FF454545" } };
  subtitleCell.alignment = { horizontal: "center", vertical: "middle" };
  sheet.getRow(2).height = 18;

  sheet.getRow(3).height = 8;

  // Header persis: No | Nama | Alamat / Gang | Jan .. Des
  const headerRow = sheet.getRow(4);
  headerRow.values = ["No", "Nama", "Alamat / Gang", ...BULAN_SINGKAT];
  styleHeaderRow(headerRow, 15);

  // Isi Data Kepala Keluarga
  if (filteredKeluarga.length === 0) {
    sheet.mergeCells("A5:O5");
    const emptyCell = sheet.getCell("A5");
    emptyCell.value = "Belum ada data kepala keluarga untuk filter ini.";
    emptyCell.font = { italic: true, size: 10, color: { argb: "FF64748B" } };
    emptyCell.alignment = { horizontal: "center", vertical: "middle" };
    emptyCell.border = THIN_BORDER;
    sheet.getRow(5).height = 24;
  } else {
    filteredKeluarga.forEach((kk, idx) => {
      const rowNum = 5 + idx;
      const paidSet = paidByKk.get(kk.id) ?? new Set<string>();
      const monthValues = BULAN_SINGKAT.map((_, mIdx) => {
        const ym = `${tahun}-${String(mIdx + 1).padStart(2, "0")}`;
        return paidSet.has(ym) ? "✓" : "-";
      });

      const row = sheet.getRow(rowNum);
      row.values = [
        idx + 1,
        safeExcelText(kk.namaKepalaKeluarga),
        safeExcelText(`${kk.namaRumah} / ${kk.blok}`),
        ...monthValues,
      ];
      row.height = 21;

      const isZebra = idx % 2 === 1;
      for (let col = 1; col <= 15; col += 1) {
        const cell = row.getCell(col);
        cell.border = THIN_BORDER;

        if (col === 1) {
          cell.alignment = { horizontal: "center", vertical: "middle" };
          cell.font = { size: 10, color: { argb: "FF454545" } };
          if (isZebra) cell.fill = ZEBRA_FILL;
        } else if (col <= 3) {
          cell.alignment = { horizontal: "left", vertical: "middle" };
          cell.font = {
            size: 10,
            bold: col === 2,
            color: { argb: col === 2 ? "FF0F172A" : "FF454545" },
          };
          if (isZebra) cell.fill = ZEBRA_FILL;
        } else {
          const isPaid = cell.value === "✓";
          cell.alignment = { horizontal: "center", vertical: "middle" };
          if (isPaid) {
            cell.font = { bold: true, size: 11, color: { argb: "FF047857" } };
            cell.fill = PAID_CELL_FILL;
          } else {
            cell.font = { size: 10, color: { argb: "FF94A3B8" } };
            if (isZebra) cell.fill = ZEBRA_FILL;
          }
        }
      }
    });
  }

  // Lebar kolom otomatis rapi
  sheet.columns = [
    { width: 6 },
    { width: 28 },
    { width: 26 },
    ...BULAN_SINGKAT.map(() => ({ width: 7.5 })),
  ];

  const blokSuffix = filterBlok ? `-${sanitizeFileSegment(filterBlok)}` : "";
  const filename = `rekap-iuran-warga-rt05-${tahun}${blokSuffix}.xlsx`;
  return { workbook, filename };
}

async function buildTransparansiWorkbook(params: {
  periode: "harian" | "bulanan" | "tahunan" | "semua";
  tanggal: string;
  bulan: string;
  tahun: string;
}) {
  const { periode, tanggal, bulan, tahun } = params;

  const allRows = await db
    .select({
      id: transaksiKas.id,
      tanggal: transaksiKas.tanggal,
      tipe: transaksiKas.tipe,
      kategori: transaksiKas.kategori,
      uraian: transaksiKas.uraian,
      nominal: transaksiKas.nominal,
      namaKepalaKeluarga: kepalaKeluarga.namaKepalaKeluarga,
      namaRumah: kepalaKeluarga.namaRumah,
      blok: kepalaKeluarga.blok,
    })
    .from(transaksiKas)
    .leftJoin(
      kepalaKeluarga,
      eq(transaksiKas.kepalaKeluargaId, kepalaKeluarga.id)
    )
    .orderBy(asc(transaksiKas.tanggal), asc(transaksiKas.id));

  let saldoAwalPeriode = 0;
  const periodRows: Array<
    (typeof allRows)[number] & { runningSaldo: number }
  > = [];

  let runningSaldo = 0;
  let totalMasukPeriode = 0;
  let totalKeluarPeriode = 0;

  let labelPeriode = "Semua Periode";
  let fileSuffix = "semua-periode";
  if (periode === "harian") {
    labelPeriode = `Harian — ${formatTanggalIndo(tanggal)}`;
    fileSuffix = `harian-${tanggal}`;
  } else if (periode === "bulanan") {
    labelPeriode = `Bulanan — ${formatBulanLengkap(bulan)}`;
    fileSuffix = `bulanan-${bulan}`;
  } else if (periode === "tahunan") {
    labelPeriode = `Tahunan — Tahun ${tahun}`;
    fileSuffix = `tahunan-${tahun}`;
  }

  for (const row of allRows) {
    const delta = row.tipe === "masuk" ? row.nominal : -row.nominal;
    const isBefore =
      (periode === "harian" && row.tanggal < tanggal) ||
      (periode === "bulanan" && row.tanggal < `${bulan}-01`) ||
      (periode === "tahunan" && row.tanggal < `${tahun}-01-01`);

    const isInPeriod =
      periode === "semua" ||
      (periode === "harian" && row.tanggal === tanggal) ||
      (periode === "bulanan" && row.tanggal.startsWith(`${bulan}-`)) ||
      (periode === "tahunan" && row.tanggal.startsWith(`${tahun}-`));

    runningSaldo += delta;

    if (isBefore) {
      saldoAwalPeriode = runningSaldo;
    } else if (isInPeriod) {
      if (row.tipe === "masuk") totalMasukPeriode += row.nominal;
      else totalKeluarPeriode += row.nominal;
      periodRows.push({ ...row, runningSaldo });
    }
  }

  const saldoAkhirPeriode =
    saldoAwalPeriode + totalMasukPeriode - totalKeluarPeriode;

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Pancaguyub RT 05";
  workbook.created = new Date();

  // ================= SHEET 1: BUKU KAS LENGKAP =================
  const sheet = workbook.addWorksheet("Buku Kas", {
    views: [{ state: "frozen", ySplit: 4 }],
    pageSetup: {
      orientation: "landscape",
      paperSize: 9,
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    },
  });

  sheet.mergeCells("A1:H1");
  const titleCell = sheet.getCell("A1");
  titleCell.value = "LAPORAN TRANSPARANSI KAS RT 05 / RW 02";
  titleCell.font = { bold: true, size: 13, color: { argb: "FF005882" } };
  titleCell.alignment = { horizontal: "center", vertical: "middle" };
  sheet.getRow(1).height = 24;

  sheet.mergeCells("A2:H2");
  const subtitleCell = sheet.getCell("A2");
  subtitleCell.value = `Periode: ${labelPeriode} • Termasuk Setoran Wajib Rukem & RW • Dicetak pada ${getTanggalCetakIndo()}`;
  subtitleCell.font = { italic: true, size: 9.5, color: { argb: "FF454545" } };
  subtitleCell.alignment = { horizontal: "center", vertical: "middle" };
  sheet.getRow(2).height = 18;

  sheet.getRow(3).height = 8;

  const headerRow = sheet.getRow(4);
  headerRow.values = [
    "No",
    "Tanggal",
    "Kategori",
    "Uraian",
    "Kepala Keluarga",
    "Pemasukan (Rp)",
    "Pengeluaran (Rp)",
    "Saldo (Rp)",
  ];
  styleHeaderRow(headerRow, 8);

  let currentRowIdx = 5;

  // Baris Saldo Awal Periode (kecuali mode semua)
  if (periode !== "semua") {
    const awalRow = sheet.getRow(currentRowIdx);
    sheet.mergeCells(`A${currentRowIdx}:G${currentRowIdx}`);
    awalRow.getCell(1).value = "Saldo Awal Sebelum Periode";
    awalRow.getCell(1).font = { bold: true, italic: true, size: 10, color: { argb: "FF454545" } };
    awalRow.getCell(1).alignment = { horizontal: "right", vertical: "middle" };
    awalRow.getCell(8).value = saldoAwalPeriode;
    awalRow.getCell(8).numFmt = RUPIAH_FORMAT;
    awalRow.getCell(8).font = { bold: true, size: 10, color: { argb: "FF0F172A" } };
    awalRow.getCell(8).alignment = { horizontal: "right", vertical: "middle" };
    awalRow.height = 21;
    for (let col = 1; col <= 8; col += 1) {
      awalRow.getCell(col).fill = SUBTLE_FILL;
      awalRow.getCell(col).border = THIN_BORDER;
    }
    currentRowIdx += 1;
  }

  if (periodRows.length === 0) {
    sheet.mergeCells(`A${currentRowIdx}:H${currentRowIdx}`);
    const emptyCell = sheet.getCell(`A${currentRowIdx}`);
    emptyCell.value = "Tidak ada transaksi kas pada periode yang dipilih.";
    emptyCell.font = { italic: true, size: 10, color: { argb: "FF64748B" } };
    emptyCell.alignment = { horizontal: "center", vertical: "middle" };
    emptyCell.border = THIN_BORDER;
    sheet.getRow(currentRowIdx).height = 24;
    currentRowIdx += 1;
  } else {
    periodRows.forEach((row, idx) => {
      const excelRow = sheet.getRow(currentRowIdx);
      const kkText =
        row.tipe === "masuk" && row.namaKepalaKeluarga
          ? `${row.namaKepalaKeluarga} (${row.blok ?? ""}${row.namaRumah ? ` - ${row.namaRumah}` : ""})`
          : "-";

      excelRow.values = [
        idx + 1,
        row.tanggal,
        safeExcelText(row.kategori),
        safeExcelText(row.uraian),
        kkText === "-" ? "-" : safeExcelText(kkText),
        row.tipe === "masuk" ? row.nominal : null,
        row.tipe === "keluar" ? row.nominal : null,
        row.runningSaldo,
      ];
      excelRow.height = 21;

      const isZebra = idx % 2 === 1;
      for (let col = 1; col <= 8; col += 1) {
        const cell = excelRow.getCell(col);
        cell.border = THIN_BORDER;
        if (isZebra) cell.fill = ZEBRA_FILL;

        if (col === 1 || col === 2) {
          cell.alignment = { horizontal: "center", vertical: "middle" };
          cell.font = { size: 10, color: { argb: "FF454545" } };
        } else if (col <= 5) {
          cell.alignment = { horizontal: "left", vertical: "middle", wrapText: col === 4 };
          cell.font = {
            size: 10,
            color: { argb: col === 4 ? "FF0F172A" : "FF454545" },
          };
        } else if (col === 6) {
          cell.alignment = { horizontal: "right", vertical: "middle" };
          cell.numFmt = RUPIAH_FORMAT;
          cell.font = { bold: true, size: 10, color: { argb: "FF047857" } };
        } else if (col === 7) {
          cell.alignment = { horizontal: "right", vertical: "middle" };
          cell.numFmt = RUPIAH_FORMAT;
          cell.font = { bold: true, size: 10, color: { argb: "FFBE123C" } };
        } else {
          cell.alignment = { horizontal: "right", vertical: "middle" };
          cell.numFmt = RUPIAH_FORMAT;
          cell.font = { bold: true, size: 10, color: { argb: "FF0F172A" } };
        }
      }

      currentRowIdx += 1;
    });
  }

  // Baris Ringkasan Total & Saldo Akhir
  const totalRow = sheet.getRow(currentRowIdx);
  sheet.mergeCells(`A${currentRowIdx}:E${currentRowIdx}`);
  totalRow.getCell(1).value = "TOTAL PERIODE & SALDO AKHIR";
  totalRow.getCell(1).font = { bold: true, size: 10.5, color: { argb: "FF005882" } };
  totalRow.getCell(1).alignment = { horizontal: "right", vertical: "middle" };

  totalRow.getCell(6).value = totalMasukPeriode;
  totalRow.getCell(6).numFmt = RUPIAH_FORMAT;
  totalRow.getCell(6).font = { bold: true, size: 10.5, color: { argb: "FF047857" } };
  totalRow.getCell(6).alignment = { horizontal: "right", vertical: "middle" };

  totalRow.getCell(7).value = totalKeluarPeriode;
  totalRow.getCell(7).numFmt = RUPIAH_FORMAT;
  totalRow.getCell(7).font = { bold: true, size: 10.5, color: { argb: "FFBE123C" } };
  totalRow.getCell(7).alignment = { horizontal: "right", vertical: "middle" };

  totalRow.getCell(8).value = saldoAkhirPeriode;
  totalRow.getCell(8).numFmt = RUPIAH_FORMAT;
  totalRow.getCell(8).font = { bold: true, size: 11, color: { argb: "FF005882" } };
  totalRow.getCell(8).alignment = { horizontal: "right", vertical: "middle" };

  totalRow.height = 24;
  for (let col = 1; col <= 8; col += 1) {
    totalRow.getCell(col).fill = TINT_BLUE_FILL;
    totalRow.getCell(col).border = HEADER_BORDER;
  }

  sheet.columns = [
    { width: 6 },
    { width: 13 },
    { width: 18 },
    { width: 42 },
    { width: 28 },
    { width: 18 },
    { width: 18 },
    { width: 20 },
  ];

  // ================= SHEET 2: REKAP PER BULAN (KHUSUS MODE TAHUNAN) =================
  if (periode === "tahunan") {
    const recapSheet = workbook.addWorksheet("Rekap Bulanan", {
      views: [{ state: "frozen", ySplit: 4 }],
      pageSetup: {
        orientation: "portrait",
        paperSize: 9,
        fitToPage: true,
        fitToWidth: 1,
        fitToHeight: 0,
      },
    });

    recapSheet.mergeCells("A1:E1");
    const rTitle = recapSheet.getCell("A1");
    rTitle.value = `REKAPITULASI ARUS KAS BULANAN RT 05 — TAHUN ${tahun}`;
    rTitle.font = { bold: true, size: 13, color: { argb: "FF005882" } };
    rTitle.alignment = { horizontal: "center", vertical: "middle" };
    recapSheet.getRow(1).height = 24;

    recapSheet.mergeCells("A2:E2");
    const rSub = recapSheet.getCell("A2");
    rSub.value = `Ringkasan Pemasukan, Pengeluaran, dan Selisih Bersih per Bulan • Dicetak pada ${getTanggalCetakIndo()}`;
    rSub.font = { italic: true, size: 9.5, color: { argb: "FF454545" } };
    rSub.alignment = { horizontal: "center", vertical: "middle" };
    recapSheet.getRow(2).height = 18;

    recapSheet.getRow(3).height = 8;

    const rHeader = recapSheet.getRow(4);
    rHeader.values = [
      "No",
      "Bulan",
      "Pemasukan (Rp)",
      "Pengeluaran (Rp)",
      "Selisih Bersih (Rp)",
    ];
    styleHeaderRow(rHeader, 5);

    let sumMasukTahun = 0;
    let sumKeluarTahun = 0;

    BULAN_LENGKAP.forEach((namaBulan, mIdx) => {
      const prefix = `${tahun}-${String(mIdx + 1).padStart(2, "0")}-`;
      let masuk = 0;
      let keluar = 0;
      for (const r of periodRows) {
        if (r.tanggal.startsWith(prefix)) {
          if (r.tipe === "masuk") masuk += r.nominal;
          else keluar += r.nominal;
        }
      }
      const selisih = masuk - keluar;
      sumMasukTahun += masuk;
      sumKeluarTahun += keluar;

      const row = recapSheet.getRow(5 + mIdx);
      row.values = [mIdx + 1, `${namaBulan} ${tahun}`, masuk, keluar, selisih];
      row.height = 21;

      const isZebra = mIdx % 2 === 1;
      for (let col = 1; col <= 5; col += 1) {
        const cell = row.getCell(col);
        cell.border = THIN_BORDER;
        if (isZebra) cell.fill = ZEBRA_FILL;

        if (col === 1) {
          cell.alignment = { horizontal: "center", vertical: "middle" };
          cell.font = { size: 10, color: { argb: "FF454545" } };
        } else if (col === 2) {
          cell.alignment = { horizontal: "left", vertical: "middle" };
          cell.font = { bold: true, size: 10, color: { argb: "FF0F172A" } };
        } else if (col === 3) {
          cell.alignment = { horizontal: "right", vertical: "middle" };
          cell.numFmt = RUPIAH_FORMAT;
          cell.font = { bold: true, size: 10, color: { argb: "FF047857" } };
        } else if (col === 4) {
          cell.alignment = { horizontal: "right", vertical: "middle" };
          cell.numFmt = RUPIAH_FORMAT;
          cell.font = { bold: true, size: 10, color: { argb: "FFBE123C" } };
        } else {
          cell.alignment = { horizontal: "right", vertical: "middle" };
          cell.numFmt = RUPIAH_FORMAT;
          cell.font = {
            bold: true,
            size: 10,
            color: { argb: selisih >= 0 ? "FF005882" : "FFBE123C" },
          };
        }
      }
    });

    const grandRow = recapSheet.getRow(17);
    recapSheet.mergeCells("A17:B17");
    grandRow.getCell(1).value = `TOTAL TAHUN ${tahun}`;
    grandRow.getCell(1).font = { bold: true, size: 10.5, color: { argb: "FF005882" } };
    grandRow.getCell(1).alignment = { horizontal: "right", vertical: "middle" };

    grandRow.getCell(3).value = sumMasukTahun;
    grandRow.getCell(3).numFmt = RUPIAH_FORMAT;
    grandRow.getCell(3).font = { bold: true, size: 10.5, color: { argb: "FF047857" } };
    grandRow.getCell(3).alignment = { horizontal: "right", vertical: "middle" };

    grandRow.getCell(4).value = sumKeluarTahun;
    grandRow.getCell(4).numFmt = RUPIAH_FORMAT;
    grandRow.getCell(4).font = { bold: true, size: 10.5, color: { argb: "FFBE123C" } };
    grandRow.getCell(4).alignment = { horizontal: "right", vertical: "middle" };

    grandRow.getCell(5).value = sumMasukTahun - sumKeluarTahun;
    grandRow.getCell(5).numFmt = RUPIAH_FORMAT;
    grandRow.getCell(5).font = { bold: true, size: 11, color: { argb: "FF005882" } };
    grandRow.getCell(5).alignment = { horizontal: "right", vertical: "middle" };

    grandRow.height = 24;
    for (let col = 1; col <= 5; col += 1) {
      grandRow.getCell(col).fill = TINT_BLUE_FILL;
      grandRow.getCell(col).border = HEADER_BORDER;
    }

    recapSheet.columns = [
      { width: 6 },
      { width: 22 },
      { width: 20 },
      { width: 20 },
      { width: 22 },
    ];
  }

  const filename = `laporan-transparansi-kas-rt05-${fileSuffix}.xlsx`;
  return { workbook, filename };
}

export async function GET(request: Request) {
  const auth = await requireAdminApi();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    await ensureAlokasiColumns();

    const url = new URL(request.url);
    const mode = url.searchParams.get("mode") ?? "iuran_matriks";
    const now = new Date();
    const defaultYear = String(now.getFullYear());
    const defaultMonth = `${defaultYear}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    const defaultDate = `${defaultMonth}-${String(now.getDate()).padStart(2, "0")}`;

    let result: { workbook: ExcelJS.Workbook; filename: string };

    if (mode === "iuran_matriks") {
      const tahun = (url.searchParams.get("tahun") ?? defaultYear).trim();
      const blok = (url.searchParams.get("blok") ?? "semua").trim();

      if (!/^\d{4}$/.test(tahun) || Number(tahun) < 2000 || Number(tahun) > 2100) {
        return NextResponse.json(
          { error: "Format tahun tidak valid (gunakan 4 digit 2000-2100)." },
          { status: 400 }
        );
      }
      if (blok.length > 50 || hasUnsafeControlChars(blok)) {
        return NextResponse.json(
          { error: "Parameter filter gang tidak valid." },
          { status: 400 }
        );
      }

      result = await buildIuranMatriksWorkbook(tahun, blok);
    } else if (mode === "transparansi") {
      const periodeRaw = url.searchParams.get("periode") ?? "bulanan";
      if (
        periodeRaw !== "harian" &&
        periodeRaw !== "bulanan" &&
        periodeRaw !== "tahunan" &&
        periodeRaw !== "semua"
      ) {
        return NextResponse.json(
          { error: "Periode harus 'harian', 'bulanan', 'tahunan', atau 'semua'." },
          { status: 400 }
        );
      }

      const tanggal = (url.searchParams.get("tanggal") ?? defaultDate).trim();
      const bulan = (url.searchParams.get("bulan") ?? defaultMonth).trim();
      const tahun = (url.searchParams.get("tahun") ?? defaultYear).trim();

      if (periodeRaw === "harian" && !isValidIsoDate(tanggal)) {
        return NextResponse.json(
          { error: "Tanggal tidak valid (gunakan tanggal kalender YYYY-MM-DD)." },
          { status: 400 }
        );
      }
      if (periodeRaw === "bulanan" && !isValidYearMonthInRange(bulan)) {
        return NextResponse.json(
          { error: "Format bulan tidak valid (gunakan YYYY-MM 2000-2100)." },
          { status: 400 }
        );
      }
      if (
        periodeRaw === "tahunan" &&
        (!/^\d{4}$/.test(tahun) || Number(tahun) < 2000 || Number(tahun) > 2100)
      ) {
        return NextResponse.json(
          { error: "Format tahun tidak valid (gunakan 4 digit 2000-2100)." },
          { status: 400 }
        );
      }

      result = await buildTransparansiWorkbook({
        periode: periodeRaw,
        tanggal,
        bulan,
        tahun,
      });
    } else {
      return NextResponse.json(
        { error: "Mode ekspor tidak valid. Gunakan 'iuran_matriks' atau 'transparansi'." },
        { status: 400 }
      );
    }

    const buffer = await result.workbook.xlsx.writeBuffer();
    const bodyBytes = new Uint8Array(buffer as ArrayBuffer);

    return new NextResponse(bodyBytes, {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${result.filename}"`,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    console.error("Gagal mengekspor Excel:", err);
    return NextResponse.json(
      { error: "Terjadi kesalahan saat membuat file Excel." },
      { status: 500 }
    );
  }
}
