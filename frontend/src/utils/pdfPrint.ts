import api from "@/lib/api";
import { formatRupiah } from "@/utils/formatters";
import { Transaction } from "@/types/transaction";

export interface StoreProfile {
  store_name: string;
  store_address: string;
  store_phone: string;
  store_email: string;
  payment_system_info: string;
}

const DEFAULT_STORE: StoreProfile = {
  store_name: "SIM-ICO — PT. ICO PELOPOR INDONESIA",
  store_address: "Jl. Yos Sudarso No.2a, Kp. Seraya, Kec. Batu Ampar, Kota Batam, Kepulauan Riau 29454",
  store_phone: "-",
  store_email: "-",
  payment_system_info: "Pembayaran Tunai / Transfer Bank Resmi Perusahaan",
};

let cachedStore: StoreProfile | null = null;

if (typeof window !== "undefined") {
  window.addEventListener("settings-updated", () => {
    cachedStore = null;
  });
}

export async function getStoreProfile(): Promise<StoreProfile> {
  try {
    const res = await api.get("/settings");
    if (res.data?.success && res.data?.data) {
      const d = res.data.data;
      cachedStore = {
        store_name: d.store_name || DEFAULT_STORE.store_name,
        store_address: d.store_address || DEFAULT_STORE.store_address,
        store_phone: d.store_phone || DEFAULT_STORE.store_phone,
        store_email: d.store_email || DEFAULT_STORE.store_email,
        payment_system_info: d.payment_system_info || DEFAULT_STORE.payment_system_info,
      };
      return cachedStore;
    }
  } catch {
    if (cachedStore) return cachedStore;
  }
  return cachedStore || DEFAULT_STORE;
}

function escapeHtml(str: unknown): string {
  const s = String(str ?? "");
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function openPrintWindow(title: string, bodyHtml: string) {
  const win = window.open("", "_blank", "width=960,height=780");
  if (!win) {
    alert("Pop-up diblokir oleh browser. Izinkan pop-up untuk mencetak atau menyimpan PDF.");
    return;
  }

  const htmlDoc = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(title)}</title>
  <style>
    @page {
      size: A4;
      margin: 14mm 14mm 14mm 14mm;
    }
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif;
      color: #0f172a;
      background: #ffffff;
      font-size: 12px;
      line-height: 1.45;
      padding: 20px;
    }
    .toolbar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      background: #0f172a;
      color: #f8fafc;
      padding: 10px 16px;
      border-radius: 8px;
      margin-bottom: 20px;
    }
    .toolbar button {
      background: #f59e0b;
      color: #0f172a;
      border: none;
      padding: 7px 16px;
      border-radius: 6px;
      font-weight: 700;
      font-size: 12px;
      cursor: pointer;
    }
    .toolbar button.close-btn {
      background: #334155;
      color: #f8fafc;
      margin-left: 8px;
    }
    @media print {
      body { padding: 0; }
      .toolbar { display: none !important; }
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 2px solid #0f172a;
      padding-bottom: 12px;
      margin-bottom: 16px;
    }
    .store-title {
      font-size: 18px;
      font-weight: 800;
      letter-spacing: -0.02em;
      color: #0f172a;
    }
    .store-meta {
      font-size: 11px;
      color: #475569;
      margin-top: 3px;
    }
    .doc-badge {
      text-align: right;
    }
    .doc-type {
      font-size: 16px;
      font-weight: 800;
      text-transform: uppercase;
      color: #0f172a;
    }
    .doc-no {
      font-family: monospace;
      font-size: 13px;
      font-weight: 700;
      color: #b45309;
      margin-top: 2px;
    }
    .info-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 16px;
      margin-bottom: 16px;
      padding: 12px;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      background: #f8fafc;
    }
    .info-block h4 {
      font-size: 10px;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: #64748b;
      margin-bottom: 4px;
    }
    .info-block p {
      font-size: 12px;
      color: #0f172a;
      margin-bottom: 2px;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 16px;
    }
    th {
      background: #0f172a;
      color: #ffffff;
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      padding: 8px 10px;
      text-align: left;
      border: 1px solid #0f172a;
    }
    td {
      padding: 8px 10px;
      border: 1px solid #cbd5e1;
      font-size: 11.5px;
      vertical-align: top;
    }
    tr:nth-child(even) td {
      background: #f8fafc;
    }
    .text-right { text-align: right; }
    .text-center { text-align: center; }
    .font-mono { font-family: monospace; }
    .font-bold { font-weight: 700; }
    .summary-wrap {
      display: flex;
      justify-content: space-between;
      gap: 20px;
      margin-bottom: 24px;
    }
    .notes-box {
      flex: 1;
      padding: 10px 12px;
      border: 1px dashed #94a3b8;
      border-radius: 6px;
      font-size: 11px;
      color: #334155;
    }
    .totals-box {
      width: 280px;
      border: 1px solid #0f172a;
      border-radius: 6px;
      overflow: hidden;
    }
    .totals-row {
      display: flex;
      justify-content: space-between;
      padding: 7px 12px;
      border-bottom: 1px solid #e2e8f0;
      font-size: 12px;
    }
    .totals-row.grand {
      background: #0f172a;
      color: #ffffff;
      font-weight: 800;
      font-size: 13px;
      border-bottom: none;
    }
    .signatures {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 20px;
      margin-top: 32px;
      text-align: center;
      page-break-inside: avoid;
    }
    .signatures-2 {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 40px;
      margin-top: 32px;
      text-align: center;
      page-break-inside: avoid;
    }
    .sig-box {
      padding-top: 8px;
    }
    .sig-role {
      font-size: 11px;
      font-weight: 700;
      color: #334155;
      margin-bottom: 54px;
    }
    .sig-line {
      border-top: 1px solid #0f172a;
      display: inline-block;
      min-width: 150px;
      padding-top: 4px;
      font-weight: 700;
      font-size: 11.5px;
    }
    .footer-stamp {
      margin-top: 24px;
      border-top: 1px solid #e2e8f0;
      padding-top: 8px;
      font-size: 10px;
      color: #64748b;
      display: flex;
      justify-content: space-between;
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <span>Pratinjau Cetak PDF — <strong>${escapeHtml(title)}</strong> (Pilih "Save as PDF" atau Printer Anda)</span>
    <div>
      <button onclick="window.print()">🖨️ Cetak / Simpan PDF</button>
      <button class="close-btn" onclick="window.close()">Tutup</button>
    </div>
  </div>
  ${bodyHtml}
  <script>
    window.addEventListener("load", function() {
      setTimeout(function() { window.print(); }, 250);
    });
  </script>
</body>
</html>`;

  win.document.open();
  win.document.write(htmlDoc);
  win.document.close();
}

// ─────────────────────────────────────────────────────────────────────────────
// 1. CETAK NOTA / FAKTUR PENJUALAN (INVOICE PDF)
// ─────────────────────────────────────────────────────────────────────────────
export async function printInvoicePDF(trx: Transaction) {
  const store = await getStoreProfile();
  const paidSum = (trx.payments || []).reduce((s, p) => s + p.amount, 0);
  const remaining = Math.max(0, trx.total - paidSum);
  const dateStr = trx.CreatedAt
    ? new Date(trx.CreatedAt).toLocaleString("id-ID", { dateStyle: "long", timeStyle: "short" })
    : new Date().toLocaleDateString("id-ID", { dateStyle: "long" });

  const itemsRows = (trx.items || [])
    .map(
      (it, idx) => `
      <tr>
        <td class="text-center font-mono">${idx + 1}</td>
        <td>
          <div class="font-bold">${escapeHtml(it.product?.name || `Produk #${it.product_id}`)}</div>
          <div style="font-size:10px;color:#64748b;">SKU: ${escapeHtml(it.product?.sku || "-")}</div>
        </td>
        <td class="text-center font-mono">${it.qty}</td>
        <td class="text-right font-mono">${escapeHtml(formatRupiah(it.price))}</td>
        <td class="text-right font-mono">${it.discount > 0 ? escapeHtml(formatRupiah(it.discount)) : "-"}</td>
        <td class="text-right font-mono font-bold">${escapeHtml(formatRupiah(it.subtotal))}</td>
      </tr>`
    )
    .join("");

  const paymentHistoryHtml =
    (trx.payments || []).length > 0
      ? `<div style="margin-top:6px;"><strong>Riwayat Pembayaran:</strong><br/>` +
        (trx.payments || [])
          .map(
            (p, idx) =>
              `${idx + 1}. ${escapeHtml(p.payment_type)} (${escapeHtml(p.method)}): <strong>${escapeHtml(
                formatRupiah(p.amount)
              )}</strong>`
          )
          .join("<br/>") +
        `</div>`
      : "";

  const html = `
    <div class="header">
      <div>
        <div class="store-title">${escapeHtml(store.store_name)}</div>
        <div class="store-meta">${escapeHtml(store.store_address)}</div>
        <div class="store-meta">Telp: ${escapeHtml(store.store_phone)} • Email: ${escapeHtml(store.store_email)}</div>
      </div>
      <div class="doc-badge">
        <div class="doc-type">FAKTUR PENJUALAN</div>
        <div class="doc-no">${escapeHtml(trx.transaction_no)}</div>
        <div class="store-meta">Tanggal: ${escapeHtml(dateStr)}</div>
      </div>
    </div>

    <div class="info-grid">
      <div class="info-block">
        <h4>Kepada Pelanggan</h4>
        <p class="font-bold">${escapeHtml(trx.customer?.name || "Pelanggan Umum")}</p>
        <p>Telp/WA: ${escapeHtml(trx.customer?.phone || "-")}</p>
        <p>Alamat: ${escapeHtml(trx.customer?.address || "-")}</p>
      </div>
      <div class="info-block">
        <h4>Status Transaksi & Pembayaran</h4>
        <p>Status Bayar: <strong>${
          trx.payment_status === "PAID"
            ? "LUNAS"
            : trx.payment_status === "PARTIAL"
            ? "DP / CICILAN (BELUM LUNAS)"
            : "BELUM DIBAYAR"
        }</strong></p>
        <p>Status Pesanan: <strong>${escapeHtml(trx.status)}</strong></p>
        <p>Info Pembayaran: ${escapeHtml(store.payment_system_info)}</p>
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th style="width:40px;" class="text-center">No</th>
          <th>Nama Barang & SKU</th>
          <th style="width:65px;" class="text-center">Qty</th>
          <th style="width:125px;" class="text-right">Harga Satuan</th>
          <th style="width:110px;" class="text-right">Diskon Item</th>
          <th style="width:135px;" class="text-right">Subtotal</th>
        </tr>
      </thead>
      <tbody>
        ${itemsRows || `<tr><td colspan="6" class="text-center">Tidak ada item</td></tr>`}
      </tbody>
    </table>

    <div class="summary-wrap">
      <div class="notes-box">
        <strong>Catatan Nota:</strong><br/>
        ${escapeHtml(trx.note || "Barang yang sudah dipesan tunduk pada ketentuan garansi/retur perusahaan.")}
        ${paymentHistoryHtml}
      </div>
      <div class="totals-box">
        ${
          trx.discount > 0
            ? `<div class="totals-row"><span>Potongan / Diskon Nota</span><span class="font-mono">- ${escapeHtml(
                formatRupiah(trx.discount)
              )}</span></div>`
            : ""
        }
        <div class="totals-row grand">
          <span>TOTAL TAGIHAN</span>
          <span class="font-mono">${escapeHtml(formatRupiah(trx.total))}</span>
        </div>
        <div class="totals-row">
          <span>Sudah Dibayar</span>
          <span class="font-mono font-bold">${escapeHtml(formatRupiah(paidSum))}</span>
        </div>
        <div class="totals-row">
          <span><strong>Sisa Tagihan</strong></span>
          <span class="font-mono font-bold" style="color:${remaining > 0 ? "#dc2626" : "#16a34a"};">
            ${remaining > 0 ? escapeHtml(formatRupiah(remaining)) : "RP 0 (LUNAS)"}
          </span>
        </div>
      </div>
    </div>

    <div class="signatures-2">
      <div class="sig-box">
        <div class="sig-role">Penerima / Pelanggan</div>
        <div class="sig-line">${escapeHtml(trx.customer?.name || "Pelanggan")}</div>
      </div>
      <div class="sig-box">
        <div class="sig-role">Hormat Kami (Admin Operasional)</div>
        <div class="sig-line">${escapeHtml(store.store_name)}</div>
      </div>
    </div>

    <div class="footer-stamp">
      <span>Dicetak otomatis oleh sistem ${escapeHtml(store.store_name)}</span>
      <span>Waktu Cetak: ${escapeHtml(new Date().toLocaleString("id-ID"))}</span>
    </div>
  `;

  openPrintWindow(`Faktur_${trx.transaction_no}`, html);
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. CETAK SURAT JALAN PENGIRIMAN (DELIVERY ORDER PDF)
// ─────────────────────────────────────────────────────────────────────────────
export async function printDeliveryOrderPDF(deliv: {
  delivery_no: string;
  address: string;
  scheduled_date?: string;
  shipping_cost?: number;
  status: string;
  note?: string;
  CreatedAt?: string;
  driver?: { name?: string };
  transaction?: {
    transaction_no?: string;
    total?: number;
    payment_status?: string;
    customer?: { name?: string; phone?: string; address?: string };
    payments?: { amount: number }[];
  };
  items?: {
    qty: number;
    delivered_qty?: number;
    product?: { name?: string; sku?: string };
  }[];
  proof?: {
    receiver_name?: string;
    delivered_at?: string;
  };
}) {
  const store = await getStoreProfile();
  const paidSum = (deliv.transaction?.payments || []).reduce((s, p) => s + p.amount, 0);
  const trxTotal = deliv.transaction?.total || 0;
  const remainingBill = Math.max(0, trxTotal - paidSum);

  const itemsRows = (deliv.items || [])
    .map(
      (it, idx) => `
      <tr>
        <td class="text-center font-mono">${idx + 1}</td>
        <td class="font-mono">${escapeHtml(it.product?.sku || "-")}</td>
        <td class="font-bold">${escapeHtml(it.product?.name || "Produk")}</td>
        <td class="text-center font-mono font-bold">${it.qty} Unit</td>
        <td class="text-center font-mono">${
          deliv.status === "COMPLETED" ? `${it.delivered_qty ?? it.qty} Unit` : "...... Unit"
        }</td>
        <td class="text-center">${deliv.status === "COMPLETED" ? "Diterima Baik" : "☐ Baik  ☐ Cacat"}</td>
      </tr>`
    )
    .join("");

  const html = `
    <div class="header">
      <div>
        <div class="store-title">${escapeHtml(store.store_name)}</div>
        <div class="store-meta">${escapeHtml(store.store_address)}</div>
        <div class="store-meta">Telp: ${escapeHtml(store.store_phone)}</div>
      </div>
      <div class="doc-badge">
        <div class="doc-type">SURAT JALAN PENGIRIMAN</div>
        <div class="doc-no">${escapeHtml(deliv.delivery_no)}</div>
        <div class="store-meta">Ref Nota: <strong>${escapeHtml(deliv.transaction?.transaction_no || "-")}</strong></div>
      </div>
    </div>

    <div class="info-grid">
      <div class="info-block">
        <h4>Tujuan Pengiriman (Penerima)</h4>
        <p class="font-bold">${escapeHtml(deliv.transaction?.customer?.name || "Pelanggan")}</p>
        <p>No. HP / WA: ${escapeHtml(deliv.transaction?.customer?.phone || "-")}</p>
        <p>Alamat Kirim: <strong>${escapeHtml(deliv.address)}</strong></p>
      </div>
      <div class="info-block">
        <h4>Detail Armada & Tagihan di Lokasi</h4>
        <p>Driver / Kurir: <strong>${escapeHtml(deliv.driver?.name || "-")}</strong></p>
        <p>Jadwal Kirim: ${escapeHtml(
          deliv.scheduled_date
            ? new Date(deliv.scheduled_date).toLocaleDateString("id-ID", { dateStyle: "long" })
            : "-"
        )}</p>
        <p>Ongkos Kirim: <strong class="font-mono">${
          (deliv.shipping_cost || 0) > 0 ? escapeHtml(formatRupiah(deliv.shipping_cost || 0)) : "Gratis (Rp 0)"
        }</strong></p>
        <p>Status Tagihan Nota: <strong style="color:${remainingBill > 0 ? "#dc2626" : "#16a34a"};">${
    remainingBill > 0
      ? `TAGIH DI LOKASI: ${escapeHtml(formatRupiah(remainingBill))}`
      : "LUNAS (Tidak Perlu Tagih)"
  }</strong></p>
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th style="width:40px;" class="text-center">No</th>
          <th style="width:110px;">Kode SKU</th>
          <th>Nama Barang</th>
          <th style="width:95px;" class="text-center">Qty Kirim</th>
          <th style="width:110px;" class="text-center">Qty Diterima</th>
          <th style="width:140px;" class="text-center">Pemeriksaan Fisik</th>
        </tr>
      </thead>
      <tbody>
        ${itemsRows}
      </tbody>
    </table>

    <div class="notes-box" style="margin-bottom:20px;">
      <strong>Instruksi & Catatan Surat Jalan:</strong><br/>
      ${escapeHtml(
        deliv.note ||
          "Mohon periksa kelengkapan jumlah dan kondisi fisik barang bersama Kurir sebelum menandatangani Surat Jalan ini."
      )}
    </div>

    <div class="signatures">
      <div class="sig-box">
        <div class="sig-role">Admin / Gudang Pengirim</div>
        <div class="sig-line">${escapeHtml(store.store_name)}</div>
      </div>
      <div class="sig-box">
        <div class="sig-role">Kurir / Pengantar Barang</div>
        <div class="sig-line">${escapeHtml(deliv.driver?.name || "Driver")}</div>
      </div>
      <div class="sig-box">
        <div class="sig-role">Penerima Barang</div>
        <div class="sig-line">${escapeHtml(
          deliv.proof?.receiver_name || deliv.transaction?.customer?.name || "........................"
        )}</div>
      </div>
    </div>

    <div class="footer-stamp">
      <span>Dokumen Resmi Surat Jalan — ${escapeHtml(store.store_name)}</span>
      <span>Waktu Cetak: ${escapeHtml(new Date().toLocaleString("id-ID"))}</span>
    </div>
  `;

  openPrintWindow(`Surat_Jalan_${deliv.delivery_no}`, html);
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. CETAK SLIP GAJI KARYAWAN (PAYSLIP PDF)
// ─────────────────────────────────────────────────────────────────────────────
export async function printPayslipPDF(
  payroll: {
    ID: number;
    pay_type?: string;
    period_start?: string;
    period_end?: string;
    days_present?: number;
    days_late?: number;
    month: number;
    year: number;
    base_salary: number;
    bonus?: number;
    total_deduction: number;
    net_salary: number;
    note?: string;
    CreatedAt?: string;
    employee?: {
      name?: string;
      employee_code?: string;
      position?: string;
      salary_type?: string;
    };
    deductions?: { type: string; amount: number; reason: string }[];
  },
  monthName: string
) {
  const store = await getStoreProfile();
  const pType = payroll.pay_type || payroll.employee?.salary_type || "MONTHLY";
  const pTypeText =
    pType === "DAILY" ? "Harian" : pType === "WEEKLY" ? "Mingguan" : "Bulanan";
  const periodDisplay =
    payroll.period_start && payroll.period_end
      ? `${payroll.period_start} s/d ${payroll.period_end}`
      : `${monthName} ${payroll.year}`;

  const bonusVal = payroll.bonus || 0;
  let rowNo = 1;
  const baseLabel =
    pType === "DAILY"
      ? `Upah Kerja Harian (${payroll.days_present ?? 0} Hari Kehadiran)`
      : pType === "WEEKLY"
      ? "Gaji Pokok Mingguan"
      : "Gaji Pokok Bulanan";

  const bonusRow =
    bonusVal > 0
      ? `<tr>
          <td class="text-center font-mono">${++rowNo}</td>
          <td class="font-bold">Tambahan Bonus / Lembur / Uang Makan</td>
          <td class="text-right font-mono font-bold" style="color:#16a34a;">+ ${escapeHtml(
            formatRupiah(bonusVal)
          )}</td>
        </tr>`
      : "";

  const dedRows = (payroll.deductions || [])
    .map(
      (d) => `
      <tr>
        <td class="text-center font-mono">${++rowNo}</td>
        <td>Potongan (${escapeHtml(d.type)}) — ${escapeHtml(d.reason || "-")}</td>
        <td class="text-right font-mono" style="color:#dc2626;">- ${escapeHtml(
          formatRupiah(d.amount)
        )}</td>
      </tr>`
    )
    .join("");

  const html = `
    <div class="header">
      <div>
        <div class="store-title">${escapeHtml(store.store_name)}</div>
        <div class="store-meta">${escapeHtml(store.store_address)}</div>
        <div class="store-meta">Telp: ${escapeHtml(store.store_phone)}</div>
      </div>
      <div class="doc-badge">
        <div class="doc-type">SLIP GAJI KARYAWAN</div>
        <div class="doc-no">SKEMA: ${escapeHtml(pTypeText.toUpperCase())}</div>
        <div class="store-meta">No. Dokumen: PAY-${payroll.year}${String(payroll.month).padStart(
    2,
    "0"
  )}-${String(payroll.ID).padStart(3, "0")}</div>
      </div>
    </div>

    <div class="info-grid">
      <div class="info-block">
        <h4>Identitas & Bagian Kerja</h4>
        <p class="font-bold">${escapeHtml(payroll.employee?.name || "Karyawan")}</p>
        <p>Bagian / Jabatan: <strong>${escapeHtml(payroll.employee?.position || "Staf Operasional")}</strong></p>
        <p>Kode Karyawan: <span class="font-mono">${escapeHtml(
          payroll.employee?.employee_code || "-"
        )}</span></p>
      </div>
      <div class="info-block">
        <h4>Rincian Periode & Kehadiran</h4>
        <p>Periode Gaji: <strong>${escapeHtml(periodDisplay)}</strong></p>
        <p>Rekap Kehadiran: <strong>${payroll.days_present ?? 0} Hari Hadir</strong>${
    (payroll.days_late || 0) > 0 ? ` (${payroll.days_late}x Terlambat)` : ""
  }</p>
        <p>Tanggal Terbit: ${escapeHtml(
          payroll.CreatedAt
            ? new Date(payroll.CreatedAt).toLocaleDateString("id-ID", { dateStyle: "long" })
            : new Date().toLocaleDateString("id-ID", { dateStyle: "long" })
        )}</p>
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th style="width:45px;" class="text-center">No</th>
          <th>Komponen Penerimaan & Potongan</th>
          <th style="width:170px;" class="text-right">Nominal (Rp)</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td class="text-center font-mono">1</td>
          <td class="font-bold">${escapeHtml(baseLabel)}</td>
          <td class="text-right font-mono font-bold">${escapeHtml(
            formatRupiah(payroll.base_salary)
          )}</td>
        </tr>
        ${bonusRow}
        ${dedRows}
      </tbody>
    </table>

    <div class="summary-wrap">
      <div class="notes-box">
        <strong>Catatan Slip Gaji:</strong><br/>
        ${escapeHtml(
          payroll.note || "Slip gaji ini dihitung otomatis berdasarkan kehadiran & skema kerja karyawan."
        )}
      </div>
      <div class="totals-box">
        <div class="totals-row">
          <span>Gaji / Upah Kerja</span>
          <span class="font-mono">${escapeHtml(formatRupiah(payroll.base_salary))}</span>
        </div>
        ${
          bonusVal > 0
            ? `<div class="totals-row"><span>Bonus / Lembur</span><span class="font-mono" style="color:#16a34a;">+ ${escapeHtml(
                formatRupiah(bonusVal)
              )}</span></div>`
            : ""
        }
        <div class="totals-row">
          <span>Total Potongan</span>
          <span class="font-mono" style="color:#dc2626;">- ${escapeHtml(
            formatRupiah(payroll.total_deduction)
          )}</span>
        </div>
        <div class="totals-row grand">
          <span>GAJI BERSIH (THP)</span>
          <span class="font-mono">${escapeHtml(formatRupiah(payroll.net_salary))}</span>
        </div>
      </div>
    </div>

    <div class="signatures-2">
      <div class="sig-box">
        <div class="sig-role">Diterima Oleh (Karyawan)</div>
        <div class="sig-line">${escapeHtml(payroll.employee?.name || "Karyawan")}</div>
      </div>
      <div class="sig-box">
        <div class="sig-role">Disetujui Oleh (Owner)</div>
        <div class="sig-line">${escapeHtml(store.store_name)}</div>
      </div>
    </div>

    <div class="footer-stamp">
      <span>Dokumen Rahasia Internal (Confidential) — ${escapeHtml(store.store_name)}</span>
      <span>Waktu Cetak: ${escapeHtml(new Date().toLocaleString("id-ID"))}</span>
    </div>
  `;

  openPrintWindow(
    `Slip_Gaji_${payroll.employee?.name || payroll.ID}_${periodDisplay.replace(/\s+/g, "_")}`,
    html
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 4. CETAK PURCHASE ORDER (PO) SUPPLIER PDF
// ─────────────────────────────────────────────────────────────────────────────
export async function printPurchaseOrderPDF(po: {
  po_number: string;
  date: string;
  status: string;
  total: number;
  note?: string;
  supplier?: { name?: string; phone?: string };
  items?: {
    qty: number;
    received_qty: number;
    price_modal?: number;
    product?: { name?: string; sku?: string };
  }[];
}) {
  const store = await getStoreProfile();
  const rows = (po.items || [])
    .map((it, idx) => {
      const price = it.price_modal || 0;
      const effQty = po.status === "RECEIVED" ? it.received_qty : it.qty;
      const sub = price * effQty;
      return `
      <tr>
        <td class="text-center font-mono">${idx + 1}</td>
        <td>
          <div class="font-bold">${escapeHtml(it.product?.name || "Produk")}</div>
          <div style="font-size:10px;color:#64748b;">SKU: ${escapeHtml(it.product?.sku || "-")}</div>
        </td>
        <td class="text-center font-mono">${it.qty}</td>
        <td class="text-center font-mono">${po.status === "RECEIVED" ? it.received_qty : "-"}</td>
        <td class="text-right font-mono">${escapeHtml(formatRupiah(price))}</td>
        <td class="text-right font-mono font-bold">${escapeHtml(formatRupiah(sub))}</td>
      </tr>`;
    })
    .join("");

  const html = `
    <div class="header">
      <div>
        <div class="store-title">${escapeHtml(store.store_name)}</div>
        <div class="store-meta">${escapeHtml(store.store_address)}</div>
        <div class="store-meta">Telp: ${escapeHtml(store.store_phone)} • Email: ${escapeHtml(store.store_email)}</div>
      </div>
      <div class="doc-badge">
        <div class="doc-type">PURCHASE ORDER (PO)</div>
        <div class="doc-no">${escapeHtml(po.po_number)}</div>
        <div class="store-meta">Tanggal: ${escapeHtml(
          new Date(po.date).toLocaleDateString("id-ID", { dateStyle: "long" })
        )}</div>
      </div>
    </div>

    <div class="info-grid">
      <div class="info-block">
        <h4>Kepada Mitra Supplier</h4>
        <p class="font-bold">${escapeHtml(po.supplier?.name || "Supplier")}</p>
        <p>Kontak Supplier: ${escapeHtml(po.supplier?.phone || "-")}</p>
      </div>
      <div class="info-block">
        <h4>Status Pengadaan</h4>
        <p>Status Dokumen: <strong>${escapeHtml(po.status)}</strong></p>
        <p>Alamat Pengiriman Gudang: ${escapeHtml(store.store_address)}</p>
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th style="width:40px;" class="text-center">No</th>
          <th>Nama Barang</th>
          <th style="width:80px;" class="text-center">Qty Pesan</th>
          <th style="width:90px;" class="text-center">Qty Diterima</th>
          <th style="width:130px;" class="text-right">Harga Beli</th>
          <th style="width:140px;" class="text-right">Subtotal</th>
        </tr>
      </thead>
      <tbody>
        ${rows}
      </tbody>
    </table>

    <div class="summary-wrap">
      <div class="notes-box">
        <strong>Catatan Purchase Order:</strong><br/>
        ${escapeHtml(po.note || "Harap sertakan nomor PO ini pada surat jalan dan faktur pengiriman barang.")}
      </div>
      <div class="totals-box">
        <div class="totals-row grand">
          <span>TOTAL NILAI PO</span>
          <span class="font-mono">${escapeHtml(formatRupiah(po.total))}</span>
        </div>
      </div>
    </div>

    <div class="signatures-2">
      <div class="sig-box">
        <div class="sig-role">Pihak Supplier</div>
        <div class="sig-line">${escapeHtml(po.supplier?.name || "Supplier")}</div>
      </div>
      <div class="sig-box">
        <div class="sig-role">Pemesan (${escapeHtml(store.store_name)})</div>
        <div class="sig-line">Manajemen Pengadaan</div>
      </div>
    </div>

    <div class="footer-stamp">
      <span>Purchase Order Resmi — ${escapeHtml(store.store_name)}</span>
      <span>Waktu Cetak: ${escapeHtml(new Date().toLocaleString("id-ID"))}</span>
    </div>
  `;

  openPrintWindow(`Purchase_Order_${po.po_number}`, html);
}

// ─────────────────────────────────────────────────────────────────────────────
// 5. CETAK LAPORAN TABEL REKAPITULASI (STOK / PRESENSI / TRANSAKSI PDF)
// ─────────────────────────────────────────────────────────────────────────────
export async function printTableReportPDF(opts: {
  title: string;
  subtitle: string;
  columns: string[];
  rows: string[][];
  summaryText?: string;
}) {
  const store = await getStoreProfile();
  const thHtml = opts.columns.map((c) => `<th>${escapeHtml(c)}</th>`).join("");
  const trHtml = opts.rows
    .map((r) => `<tr>${r.map((cell) => `<td>${escapeHtml(cell)}</td>`).join("")}</tr>`)
    .join("");

  const html = `
    <div class="header">
      <div>
        <div class="store-title">${escapeHtml(store.store_name)}</div>
        <div class="store-meta">${escapeHtml(store.store_address)}</div>
        <div class="store-meta">Telp: ${escapeHtml(store.store_phone)}</div>
      </div>
      <div class="doc-badge">
        <div class="doc-type">${escapeHtml(opts.title)}</div>
        <div class="store-meta">${escapeHtml(opts.subtitle)}</div>
      </div>
    </div>

    <table>
      <thead>
        <tr>${thHtml}</tr>
      </thead>
      <tbody>
        ${trHtml || `<tr><td colspan="${opts.columns.length}" class="text-center">Tidak ada data</td></tr>`}
      </tbody>
    </table>

    ${
      opts.summaryText
        ? `<div class="notes-box" style="margin-bottom:16px;"><strong>Ringkasan Laporan:</strong> ${escapeHtml(
            opts.summaryText
          )}</div>`
        : ""
    }

    <div class="footer-stamp">
      <span>Laporan Resmi ${escapeHtml(store.store_name)}</span>
      <span>Dicetak pada: ${escapeHtml(new Date().toLocaleString("id-ID"))}</span>
    </div>
  `;

  openPrintWindow(opts.title.replace(/\s+/g, "_"), html);
}

// ─────────────────────────────────────────────────────────────────────────────
// 6. CETAK STRUK KASIR THERMAL (58mm / 80mm POS RECEIPT)
// ─────────────────────────────────────────────────────────────────────────────
export async function printThermalReceiptPDF(trx: Transaction) {
  const store = await getStoreProfile();
  const paidSum = (trx.payments || []).reduce((s, p) => s + p.amount, 0);
  const remaining = Math.max(0, trx.total - paidSum);
  const dateStr = trx.CreatedAt
    ? new Date(trx.CreatedAt).toLocaleString("id-ID", { dateStyle: "short", timeStyle: "short" })
    : new Date().toLocaleString("id-ID", { dateStyle: "short", timeStyle: "short" });

  const win = window.open("", "_blank", "width=420,height=680");
  if (!win) {
    alert("Pop-up diblokir oleh browser. Izinkan pop-up untuk mencetak struk thermal.");
    return;
  }

  const itemLines = (trx.items || [])
    .map(
      (it) => `
      <div class="item">
        <div class="item-name">${escapeHtml(it.product?.name || `Produk #${it.product_id}`)}</div>
        <div class="item-row">
          <span>${it.qty} x ${escapeHtml(formatRupiah(it.price))}</span>
          <span>${escapeHtml(formatRupiah(it.subtotal))}</span>
        </div>
        ${
          it.discount > 0
            ? `<div class="item-disc">Diskon: -${escapeHtml(formatRupiah(it.discount))}</div>`
            : ""
        }
      </div>`
    )
    .join("");

  const html = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <title>Struk_${escapeHtml(trx.transaction_no)}</title>
  <style>
    @page {
      size: 80mm auto;
      margin: 4mm;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: "Courier New", Courier, monospace;
      font-size: 11px;
      color: #000000;
      background: #ffffff;
      width: 72mm;
      margin: 0 auto;
      padding: 8px 4px;
      line-height: 1.35;
    }
    .no-print {
      display: flex;
      gap: 6px;
      margin-bottom: 10px;
      font-family: sans-serif;
    }
    .no-print button {
      flex: 1;
      padding: 6px 8px;
      background: #f59e0b;
      border: none;
      border-radius: 4px;
      font-weight: 700;
      font-size: 11px;
      cursor: pointer;
    }
    .no-print button.close {
      background: #334155;
      color: #fff;
    }
    @media print {
      .no-print { display: none !important; }
      body { width: 100%; padding: 0; }
    }
    .center { text-align: center; }
    .bold { font-weight: 700; }
    .divider {
      border-top: 1px dashed #000;
      margin: 6px 0;
    }
    .row {
      display: flex;
      justify-content: space-between;
      gap: 8px;
    }
    .item { margin-bottom: 5px; }
    .item-name { font-weight: 700; }
    .item-row { display: flex; justify-content: space-between; }
    .item-disc { font-size: 10px; text-align: right; }
  </style>
</head>
<body>
  <div class="no-print">
    <button onclick="window.print()">🖨️ Cetak Struk</button>
    <button class="close" onclick="window.close()">Tutup</button>
  </div>
  <div class="center bold" style="font-size:13px;">${escapeHtml(store.store_name)}</div>
  <div class="center" style="font-size:10px;">${escapeHtml(store.store_address)}</div>
  <div class="center" style="font-size:10px;">Telp: ${escapeHtml(store.store_phone)}</div>
  <div class="divider"></div>
  <div class="row"><span>No Nota:</span><span class="bold">${escapeHtml(trx.transaction_no)}</span></div>
  <div class="row"><span>Waktu:</span><span>${escapeHtml(dateStr)}</span></div>
  <div class="row"><span>Pelanggan:</span><span>${escapeHtml(trx.customer?.name || "Umum")}</span></div>
  <div class="divider"></div>
  ${itemLines}
  <div class="divider"></div>
  ${
    trx.discount > 0
      ? `<div class="row"><span>Diskon Nota:</span><span>-${escapeHtml(formatRupiah(trx.discount))}</span></div>`
      : ""
  }
  <div class="row bold" style="font-size:12px;">
    <span>TOTAL:</span>
    <span>${escapeHtml(formatRupiah(trx.total))}</span>
  </div>
  <div class="row">
    <span>Dibayar:</span>
    <span>${escapeHtml(formatRupiah(paidSum))}</span>
  </div>
  <div class="row bold">
    <span>${remaining > 0 ? "SISA TAGIHAN:" : "STATUS:"}</span>
    <span>${remaining > 0 ? escapeHtml(formatRupiah(remaining)) : "LUNAS"}</span>
  </div>
  <div class="divider"></div>
  <div class="center" style="font-size:10px;">${escapeHtml(store.payment_system_info)}</div>
  <div class="center bold" style="margin-top:6px;">TERIMA KASIH</div>
  <script>
    window.addEventListener("load", function() {
      setTimeout(function() { window.print(); }, 250);
    });
  </script>
</body>
</html>`;

  win.document.open();
  win.document.write(html);
  win.document.close();
}

// ─────────────────────────────────────────────────────────────────────────────
// 7. EXPORT EXCEL / CSV (.CSV UTF-8 BOM) SATU KLIK
// ─────────────────────────────────────────────────────────────────────────────
export function exportToCSV(filename: string, columns: string[], rows: (string | number)[][]) {
  const escapeCsvCell = (val: string | number) => {
    const s = String(val ?? "").replace(/"/g, '""');
    return `"${s}"`;
  };

  const csvLines = [
    columns.map(escapeCsvCell).join(","),
    ...rows.map((r) => r.map(escapeCsvCell).join(",")),
  ];

  // Tambahkan UTF-8 BOM (\uFEFF) agar Microsoft Excel di Windows langsung mengenali kolom & karakter dengan rapi
  const blob = new Blob(["\uFEFF" + csvLines.join("\r\n")], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const dateTag = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.setAttribute("download", `${filename}_${dateTag}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
