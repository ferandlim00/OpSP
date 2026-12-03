"use client";

import React, { useEffect, useState, useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import { isAuthenticated } from "@/lib/auth";
import Sidebar from "@/components/layout/Sidebar";
import Navbar from "@/components/layout/Navbar";
import api from "@/lib/api";
import { formatRupiah } from "@/utils/formatters";
import { printPayslipPDF, exportToCSV } from "@/utils/pdfPrint";
import {
  DollarSign,
  Plus,
  Trash2,
  Loader2,
  User,
  Calendar,
  X,
  Printer,
  Download,
  Calculator,
  CheckCircle2,
  Briefcase,
  MessageCircle,
  Search,
} from "lucide-react";

type SalaryType = "DAILY" | "WEEKLY" | "MONTHLY";

interface PayrollDeduction {
  ID: number;
  type: "ABSENCE" | "MANUAL";
  amount: number;
  reason: string;
}

interface Payroll {
  ID: number;
  employee_id: number;
  pay_type?: SalaryType;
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
  payment_status?: string;
  note: string;
  CreatedAt: string;
  employee?: {
    ID: number;
    employee_code: string;
    name: string;
    position?: string;
    salary_type?: SalaryType;
    phone?: string;
  };
  deductions?: PayrollDeduction[];
}

interface UserOption {
  ID: number;
  name: string;
  username: string;
  role?: { name: string };
  employee?: {
    ID: number;
    employee_code: string;
    position: string;
    salary_type: SalaryType;
    base_salary: number;
    late_deduction: number;
    phone: string;
  };
}

interface PayrollPreview {
  employee_id: number;
  user_id: number;
  employee_code: string;
  name: string;
  role: string;
  position: string;
  salary_type: SalaryType;
  unit_salary_rate: number;
  late_deduction_rate: number;
  period_start: string;
  period_end: string;
  work_start_time: string;
  days_present: number;
  days_on_time: number;
  days_late: number;
  calculated_base_salary: number;
  suggested_late_deduction: number;
  suggested_net_salary: number;
}

const MONTHS = [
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

function toLocalYMD(d: Date): string {
  const yr = d.getFullYear();
  const mo = String(d.getMonth() + 1).padStart(2, "0");
  const da = String(d.getDate()).padStart(2, "0");
  return `${yr}-${mo}-${da}`;
}

function payTypeLabel(st?: SalaryType) {
  if (st === "DAILY") return "Harian";
  if (st === "WEEKLY") return "Mingguan";
  return "Bulanan";
}

export default function PayrollPage() {
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  const [payrolls, setPayrolls] = useState<Payroll[]>([]);
  const [staffUsers, setStaffUsers] = useState<UserOption[]>([]);
  const [loading, setLoading] = useState(true);

  // Filter Tabel Riwayat Slip Gaji
  const [filterUserId, setFilterUserId] = useState<string>("ALL");
  const [filterType, setFilterType] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");

  // Modal Kalkulator Otomatis & Terbitkan Slip Gaji
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [calculating, setCalculating] = useState(false);
  const [preview, setPreview] = useState<PayrollPreview | null>(null);

  const [form, setForm] = useState({
    user_id: "",
    period_start: toLocalYMD(new Date(new Date().getFullYear(), new Date().getMonth(), 1)),
    period_end: toLocalYMD(new Date()),
    base_salary: "0",
    bonus: "0",
    late_deduction_amount: "0",
    manual_deduction_amount: "0",
    manual_deduction_reason: "",
    note: "",
  });

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [payRes, usrRes] = await Promise.all([
        api.get("/payrolls"),
        api.get("/users"),
      ]);
      if (payRes.data.success && payRes.data.data) {
        setPayrolls(payRes.data.data);
      }
      if (usrRes.data.success && Array.isArray(usrRes.data.data)) {
        // PENTING: Kecualikan akun OWNER dari daftar gajian!
        const nonOwners = (usrRes.data.data as UserOption[]).filter(
          (u) => u.role?.name !== "OWNER"
        );
        setStaffUsers(nonOwners);
      }
    } catch {
      // handled
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setMounted(true);
    if (!isAuthenticated()) {
      router.push("/login");
      return;
    }
    fetchData();
  }, [router, fetchData]);

  // Tarik kalkulasi otomatis dari Backend setiap kali user_id atau tanggal berubah di Modal
  const fetchCalculation = useCallback(
    async (uid: string, start: string, end: string) => {
      if (!uid || !start || !end) {
        setPreview(null);
        return;
      }
      setCalculating(true);
      try {
        const res = await api.get("/payrolls/calculate", {
          params: { user_id: uid, start_date: start, end_date: end },
        });
        if (res.data?.success && res.data?.data) {
          const p: PayrollPreview = res.data.data;
          setPreview(p);
          setForm((prev) => ({
            ...prev,
            base_salary: String(Math.round(p.calculated_base_salary)),
            late_deduction_amount: String(Math.round(p.suggested_late_deduction)),
          }));
        }
      } catch {
        setPreview(null);
      } finally {
        setCalculating(false);
      }
    },
    []
  );

  // Saat memilih karyawan di modal, otomatis sesuaikan rentang tanggal dengan tipe gajinya!
  const handleSelectEmployeeInModal = (uid: string) => {
    const found = staffUsers.find((u) => String(u.ID) === uid);
    const salType = found?.employee?.salary_type || "MONTHLY";
    const now = new Date();
    let start = toLocalYMD(new Date(now.getFullYear(), now.getMonth(), 1));
    const end = toLocalYMD(now);

    if (salType === "DAILY") {
      // Harian: default minggu ini / hari kerja terbaru
      const weekAgo = new Date(now);
      weekAgo.setDate(now.getDate() - 6);
      start = toLocalYMD(weekAgo);
    } else if (salType === "WEEKLY") {
      const weekAgo = new Date(now);
      weekAgo.setDate(now.getDate() - 6);
      start = toLocalYMD(weekAgo);
    }

    setForm((prev) => ({
      ...prev,
      user_id: uid,
      period_start: start,
      period_end: end,
      bonus: "0",
      manual_deduction_amount: "0",
      manual_deduction_reason: "",
    }));

    if (uid) {
      fetchCalculation(uid, start, end);
    } else {
      setPreview(null);
    }
  };

  const openModal = () => {
    const firstUser = staffUsers[0];
    setIsModalOpen(true);
    if (firstUser) {
      handleSelectEmployeeInModal(String(firstUser.ID));
    }
  };

  // Hitung Take Home Pay (Gaji Bersih) secara real-time di form modal
  const liveNetSalary = useMemo(() => {
    const base = Number(form.base_salary) || 0;
    const bon = Number(form.bonus) || 0;
    const lateDed = Number(form.late_deduction_amount) || 0;
    const manDed = Number(form.manual_deduction_amount) || 0;
    return Math.max(0, base + bon - lateDed - manDed);
  }, [
    form.base_salary,
    form.bonus,
    form.late_deduction_amount,
    form.manual_deduction_amount,
  ]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.user_id) {
      alert("Pilih karyawan terlebih dahulu");
      return;
    }
    setSubmitting(true);
    try {
      const deductions: { type: string; amount: number; reason: string }[] = [];
      const lateDed = Number(form.late_deduction_amount) || 0;
      const manDed = Number(form.manual_deduction_amount) || 0;

      if (lateDed > 0) {
        deductions.push({
          type: "ABSENCE",
          amount: lateDed,
          reason: `Potongan keterlambatan (${preview?.days_late || 1}x terlambat)`,
        });
      }
      if (manDed > 0) {
        deductions.push({
          type: "MANUAL",
          amount: manDed,
          reason: form.manual_deduction_reason.trim() || "Kasbon / Potongan lain",
        });
      }

      const startDt = form.period_start
        ? new Date(form.period_start + "T00:00:00")
        : new Date();

      await api.post("/payrolls", {
        user_id: Number(form.user_id),
        pay_type: preview?.salary_type || "MONTHLY",
        period_start: form.period_start,
        period_end: form.period_end,
        days_present: preview?.days_present || 0,
        days_late: preview?.days_late || 0,
        month: startDt.getMonth() + 1,
        year: startDt.getFullYear(),
        base_salary: Number(form.base_salary) || 0,
        bonus: Number(form.bonus) || 0,
        payment_status: "PAID",
        note: form.note,
        deductions,
      });

      setIsModalOpen(false);
      await fetchData();
    } catch (err: any) {
      alert(err.response?.data?.message || "Gagal menerbitkan slip gaji");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm("Hapus slip gaji ini dari riwayat?")) return;
    try {
      await api.delete(`/payrolls/${id}`);
      await fetchData();
    } catch {
      alert("Gagal menghapus slip gaji");
    }
  };

  const sendWhatsAppPayslip = (p: Payroll) => {
    const rawPhone = (p.employee?.phone || "").replace(/[^0-9]/g, "");
    const periodInfo =
      p.period_start && p.period_end
        ? `${p.period_start} s/d ${p.period_end}`
        : `${MONTHS[(p.month || 1) - 1]} ${p.year}`;

    const text = [
      `*SLIP GAJI RESMI — ${p.employee?.name || "Karyawan"}*`,
      `Bagian: ${p.employee?.position || "-"} (${payTypeLabel(
        p.pay_type || p.employee?.salary_type
      )})`,
      `Periode: ${periodInfo}`,
      p.days_present ? `Kehadiran: ${p.days_present} Hari Kerja` : "",
      `--------------------------------`,
      `Gaji Pokok/Kerja: ${formatRupiah(p.base_salary)}`,
      (p.bonus || 0) > 0 ? `Bonus / Lembur: +${formatRupiah(p.bonus || 0)}` : "",
      p.total_deduction > 0 ? `Potongan: -${formatRupiah(p.total_deduction)}` : "",
      `*GAJI BERSIH DITERIMA: ${formatRupiah(p.net_salary)}*`,
      p.note ? `Catatan: ${p.note}` : "",
    ]
      .filter(Boolean)
      .join("\n");

    const normalized = rawPhone.startsWith("0")
      ? "62" + rawPhone.slice(1)
      : rawPhone;
    const url = normalized
      ? `https://wa.me/${normalized}?text=${encodeURIComponent(text)}`
      : `https://wa.me/?text=${encodeURIComponent(text)}`;
    window.open(url, "_blank");
  };

  const filteredPayrolls = useMemo(() => {
    return payrolls.filter((p) => {
      if (filterUserId !== "ALL" && String(p.employee_id) !== filterUserId) {
        return false;
      }
      const pType = p.pay_type || p.employee?.salary_type || "MONTHLY";
      if (filterType !== "ALL" && pType !== filterType) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchName = (p.employee?.name || "").toLowerCase().includes(q);
        const matchPos = (p.employee?.position || "").toLowerCase().includes(q);
        if (!matchName && !matchPos) return false;
      }
      return true;
    });
  }, [payrolls, filterUserId, filterType, searchQuery]);

  const totalDisbursed = useMemo(
    () => filteredPayrolls.reduce((acc, p) => acc + (p.net_salary || 0), 0),
    [filteredPayrolls]
  );

  if (!mounted) return null;

  const inputCls =
    "w-full px-3 py-2 bg-[var(--bg-sunken)] border border-[var(--border)] rounded-lg text-xs text-[var(--text-primary)] focus:outline-none focus:ring-1 focus:ring-amber-500";

  return (
    <div className="min-h-screen bg-[var(--bg-base)] text-[var(--text-primary)] flex transition-colors duration-200">
      <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <Navbar onToggleSidebar={() => setSidebarOpen(!sidebarOpen)} />

        <main className="flex-1 p-4 lg:p-8 max-w-7xl w-full mx-auto space-y-5">
          {/* Header */}
          <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-lg font-bold text-[var(--text-primary)] tracking-tight flex items-center gap-2">
                <DollarSign className="w-5 h-5 text-amber-500" />
                <span>Penggajian Otomatis & Slip Gaji Karyawan</span>
              </h1>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                Terhubung langsung ke data Presensi & skema upah tiap karyawan (Harian, Mingguan, atau Bulanan). Akun Owner otomatis dikecualikan.
              </p>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => {
                  exportToCSV(
                    "Rekap_Penggajian_Karyawan",
                    [
                      "Periode",
                      "Tipe Gaji",
                      "Kode Karyawan",
                      "Nama Karyawan",
                      "Jabatan",
                      "Hari Hadir",
                      "Gaji Pokok/Kerja (Rp)",
                      "Bonus/Lembur (Rp)",
                      "Potongan (Rp)",
                      "Gaji Bersih THP (Rp)",
                      "Catatan",
                    ],
                    filteredPayrolls.map((p) => [
                      p.period_start && p.period_end
                        ? `${p.period_start} s/d ${p.period_end}`
                        : `${MONTHS[(p.month || 1) - 1]} ${p.year}`,
                      payTypeLabel(p.pay_type || p.employee?.salary_type),
                      p.employee?.employee_code || "-",
                      p.employee?.name || `Karyawan #${p.employee_id}`,
                      p.employee?.position || "-",
                      p.days_present ?? 0,
                      p.base_salary,
                      p.bonus || 0,
                      p.total_deduction,
                      p.net_salary,
                      p.note || "-",
                    ])
                  );
                }}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-[var(--bg-surface)] border border-[var(--border)] text-[var(--text-primary)] hover:border-amber-500/40 transition-colors"
              >
                <Download className="w-3.5 h-3.5 text-emerald-500" />
                <span>Export CSV / Excel</span>
              </button>

              <button
                onClick={openModal}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-amber-500 text-black hover:bg-amber-400 transition-colors"
              >
                <Calculator className="w-4 h-4" />
                <span>Hitung & Terbitkan Slip Gaji</span>
              </button>
            </div>
          </header>

          {/* Ringkasan Cepat & Filter per Karyawan / Tipe Gaji */}
          <div className="p-4 rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {[
                { k: "ALL", l: "Semua Tipe" },
                { k: "DAILY", l: "Harian" },
                { k: "WEEKLY", l: "Mingguan" },
                { k: "MONTHLY", l: "Bulanan" },
              ].map((t) => (
                <button
                  key={t.k}
                  type="button"
                  onClick={() => setFilterType(t.k)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                    filterType === t.k
                      ? "bg-amber-500 text-black border-amber-500"
                      : "bg-[var(--bg-sunken)] text-[var(--text-secondary)] border-[var(--border)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {t.l}
                </button>
              ))}

              <select
                value={filterUserId}
                onChange={(e) => setFilterUserId(e.target.value)}
                className="px-3 py-1.5 bg-[var(--bg-sunken)] border border-[var(--border)] rounded-lg text-xs text-[var(--text-primary)]"
              >
                <option value="ALL">Semua Karyawan</option>
                {staffUsers
                  .filter((u) => u.employee?.ID)
                  .map((u) => (
                    <option key={u.ID} value={u.employee?.ID}>
                      {u.name} ({u.employee?.position || u.role?.name})
                    </option>
                  ))}
              </select>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nama / jabatan..."
                  className="pl-8 pr-3 py-1.5 bg-[var(--bg-sunken)] border border-[var(--border)] rounded-lg text-xs text-[var(--text-primary)]"
                />
              </div>
            </div>

            <div className="text-xs font-mono">
              Total Pencairan Gaji Terfilter:{" "}
              <strong className="text-amber-500 text-sm">
                {formatRupiah(totalDisbursed)}
              </strong>
            </div>
          </div>

          {/* Tabel Riwayat Slip Gaji */}
          <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] overflow-hidden shadow-xs">
            {loading ? (
              <div className="p-12 flex flex-col items-center justify-center gap-2 text-[var(--text-muted)]">
                <Loader2 className="w-6 h-6 animate-spin text-amber-500" />
                <span className="text-xs">Memuat riwayat slip gaji...</span>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--border)] bg-[var(--bg-sunken)] text-[var(--text-secondary)] font-semibold">
                      <th className="px-5 py-3.5">Periode Gaji</th>
                      <th className="px-5 py-3.5">Karyawan & Bagian</th>
                      <th className="px-5 py-3.5">Tipe & Kehadiran</th>
                      <th className="px-5 py-3.5 text-right">Gaji + Bonus</th>
                      <th className="px-5 py-3.5 text-right">Potongan</th>
                      <th className="px-5 py-3.5 text-right">Gaji Bersih (THP)</th>
                      <th className="px-5 py-3.5 text-right">Aksi Slip</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {filteredPayrolls.map((p) => {
                      const pType =
                        p.pay_type || p.employee?.salary_type || "MONTHLY";
                      const periodLabel =
                        p.period_start && p.period_end
                          ? `${new Date(
                              p.period_start + "T00:00:00"
                            ).toLocaleDateString("id-ID", {
                              day: "2-digit",
                              month: "short",
                            })} – ${new Date(
                              p.period_end + "T00:00:00"
                            ).toLocaleDateString("id-ID", {
                              day: "2-digit",
                              month: "short",
                              year: "numeric",
                            })}`
                          : `${MONTHS[(p.month || 1) - 1]} ${p.year}`;

                      return (
                        <tr
                          key={p.ID}
                          className="hover:bg-[var(--bg-sunken)]/50 transition-colors"
                        >
                          <td className="px-5 py-4 whitespace-nowrap">
                            <div className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                              <Calendar className="w-3.5 h-3.5 text-amber-500" />
                              <span>{periodLabel}</span>
                            </div>
                            {p.note && (
                              <p className="text-[11px] text-[var(--text-muted)] mt-0.5 max-w-[200px] truncate">
                                {p.note}
                              </p>
                            )}
                          </td>

                          <td className="px-5 py-4">
                            <div className="font-bold text-[var(--text-primary)] flex items-center gap-1.5">
                              <User className="w-3.5 h-3.5 text-amber-500" />
                              <span>
                                {p.employee?.name || `Karyawan #${p.employee_id}`}
                              </span>
                            </div>
                            <div className="text-[11px] text-[var(--text-secondary)] flex items-center gap-1 mt-0.5">
                              <Briefcase className="w-3 h-3 text-[var(--text-muted)]" />
                              <span>{p.employee?.position || "Staf"}</span>
                              {p.employee?.employee_code && (
                                <span className="font-mono text-[var(--text-muted)]">
                                  ({p.employee.employee_code})
                                </span>
                              )}
                            </div>
                          </td>

                          <td className="px-5 py-4 whitespace-nowrap">
                            <span
                              className={`px-2 py-0.5 rounded text-[11px] font-bold border ${
                                pType === "DAILY"
                                  ? "bg-amber-500/10 text-amber-500 border-amber-500/30"
                                  : pType === "WEEKLY"
                                  ? "bg-sky-500/10 text-sky-400 border-sky-500/30"
                                  : "bg-emerald-500/10 text-emerald-400 border-emerald-500/30"
                              }`}
                            >
                              {payTypeLabel(pType)}
                            </span>
                            <div className="text-[11px] font-mono text-[var(--text-secondary)] mt-1">
                              Hadir: <strong>{p.days_present ?? 0} hari</strong>
                              {(p.days_late || 0) > 0 && (
                                <span className="text-rose-500 ml-1">
                                  ({p.days_late}x telat)
                                </span>
                              )}
                            </div>
                          </td>

                          <td className="px-5 py-4 text-right font-mono whitespace-nowrap">
                            <div className="text-[var(--text-primary)] font-semibold">
                              {formatRupiah(p.base_salary)}
                            </div>
                            {(p.bonus || 0) > 0 && (
                              <div className="text-[11px] text-emerald-500">
                                + Bonus: {formatRupiah(p.bonus || 0)}
                              </div>
                            )}
                          </td>

                          <td className="px-5 py-4 text-right font-mono text-rose-500 whitespace-nowrap">
                            {p.total_deduction > 0
                              ? `- ${formatRupiah(p.total_deduction)}`
                              : "Rp 0"}
                          </td>

                          <td className="px-5 py-4 text-right font-mono font-bold text-amber-500 text-sm whitespace-nowrap">
                            {formatRupiah(p.net_salary)}
                          </td>

                          <td className="px-5 py-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                onClick={() =>
                                  printPayslipPDF(
                                    p,
                                    MONTHS[(p.month || 1) - 1] || "Bulan"
                                  )
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg-sunken)] text-xs font-semibold text-[var(--text-primary)] hover:border-amber-500/40 transition-colors"
                                title="Cetak Dokumen Slip Gaji PDF"
                              >
                                <Printer className="w-3.5 h-3.5 text-amber-500" />
                                <span>Slip PDF</span>
                              </button>

                              <button
                                onClick={() => sendWhatsAppPayslip(p)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg-sunken)] text-xs font-semibold text-emerald-500 hover:border-emerald-500/40 transition-colors"
                                title="Kirim Ringkasan Slip Gaji ke WhatsApp Karyawan"
                              >
                                <MessageCircle className="w-3.5 h-3.5" />
                                <span>WA</span>
                              </button>

                              <button
                                onClick={() => handleDelete(p.ID)}
                                className="p-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg-sunken)] hover:text-rose-500 hover:border-rose-500/30 transition-colors"
                                title="Hapus Slip Gaji"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}

                    {filteredPayrolls.length === 0 && (
                      <tr>
                        <td
                          colSpan={7}
                          className="px-6 py-16 text-center text-[var(--text-secondary)] font-medium"
                        >
                          Belum ada slip gaji yang diterbitkan pada filter ini. Klik{" "}
                          <strong className="text-amber-500">
                            Hitung & Terbitkan Slip Gaji
                          </strong>{" "}
                          untuk menghitung otomatis dari data kehadiran karyawan.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </main>
      </div>

      {/* Modal Kalkulator Gaji Otomatis & Penerbitan Slip Gaji */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4">
          <div className="w-full max-w-xl max-h-[92vh] overflow-y-auto bg-[var(--bg-surface)] border border-[var(--border)] rounded-2xl shadow-xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border)] sticky top-0 bg-[var(--bg-surface)] z-10">
              <div>
                <h2 className="text-sm font-bold text-[var(--text-primary)] flex items-center gap-2">
                  <Calculator className="w-4 h-4 text-amber-500" />
                  Kalkulator Gaji Otomatis & Penerbitan Slip Gaji
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  Otomatis membaca skema gaji karyawan (Harian / Mingguan / Bulanan) & jumlah kehadiran nyata.
                </p>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="p-6 space-y-4">
              {/* 1. Pilih Karyawan (Tanpa Owner!) */}
              <div>
                <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                  1. Pilih Karyawan *
                </label>
                <select
                  value={form.user_id}
                  onChange={(e) => handleSelectEmployeeInModal(e.target.value)}
                  required
                  className={inputCls}
                >
                  <option value="">-- Pilih Karyawan --</option>
                  {staffUsers.map((u) => (
                    <option key={u.ID} value={u.ID}>
                      {u.name} — {u.employee?.position || u.role?.name} (Gaji{" "}
                      {payTypeLabel(u.employee?.salary_type)}:{" "}
                      {formatRupiah(u.employee?.base_salary || 0)})
                    </option>
                  ))}
                </select>
              </div>

              {/* 2. Rentang Periode Perhitungan */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-[var(--text-secondary)]">
                    2. Periode Tanggal Perhitungan Kehadiran *
                  </label>
                  <div className="flex items-center gap-1">
                    {[
                      {
                        label: "Hari Ini",
                        fn: () => {
                          const t = toLocalYMD(new Date());
                          setForm((p) => ({ ...p, period_start: t, period_end: t }));
                          fetchCalculation(form.user_id, t, t);
                        },
                      },
                      {
                        label: "1 Minggu",
                        fn: () => {
                          const now = new Date();
                          const w = new Date(now);
                          w.setDate(now.getDate() - 6);
                          const s = toLocalYMD(w);
                          const e = toLocalYMD(now);
                          setForm((p) => ({ ...p, period_start: s, period_end: e }));
                          fetchCalculation(form.user_id, s, e);
                        },
                      },
                      {
                        label: "1 Bulan Ini",
                        fn: () => {
                          const now = new Date();
                          const s = toLocalYMD(
                            new Date(now.getFullYear(), now.getMonth(), 1)
                          );
                          const e = toLocalYMD(now);
                          setForm((p) => ({ ...p, period_start: s, period_end: e }));
                          fetchCalculation(form.user_id, s, e);
                        },
                      },
                    ].map((btn) => (
                      <button
                        key={btn.label}
                        type="button"
                        onClick={btn.fn}
                        className="px-2 py-0.5 rounded bg-[var(--bg-sunken)] border border-[var(--border)] text-[11px] font-semibold text-amber-500 hover:border-amber-500"
                      >
                        {btn.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <input
                      type="date"
                      value={form.period_start}
                      onChange={(e) => {
                        const s = e.target.value;
                        setForm((p) => ({ ...p, period_start: s }));
                        fetchCalculation(form.user_id, s, form.period_end);
                      }}
                      className={`${inputCls} font-mono`}
                      required
                    />
                  </div>
                  <div>
                    <input
                      type="date"
                      value={form.period_end}
                      onChange={(e) => {
                        const en = e.target.value;
                        setForm((p) => ({ ...p, period_end: en }));
                        fetchCalculation(form.user_id, form.period_start, en);
                      }}
                      className={`${inputCls} font-mono`}
                      required
                    />
                  </div>
                </div>
              </div>

              {/* 3. Kartu Hasil Pembacaan Presensi Otomatis */}
              {calculating ? (
                <div className="p-4 rounded-xl bg-[var(--bg-sunken)] border border-[var(--border)] flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                  <Loader2 className="w-4 h-4 animate-spin text-amber-500" />
                  <span>Menghitung otomatis dari data presensi karyawan...</span>
                </div>
              ) : (
                preview && (
                  <div className="p-4 rounded-xl bg-amber-500/5 border border-amber-500/30 space-y-2.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-500/20 pb-2">
                      <div>
                        <span className="font-bold text-[var(--text-primary)]">
                          {preview.name}
                        </span>{" "}
                        <span className="text-[var(--text-secondary)]">
                          • {preview.position}
                        </span>
                      </div>
                      <span className="px-2 py-0.5 rounded bg-amber-500 text-black font-bold text-[11px]">
                        Skema {payTypeLabel(preview.salary_type)} (
                        {formatRupiah(preview.unit_salary_rate)})
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-center pt-1">
                      <div className="p-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border)]">
                        <p className="text-[11px] text-[var(--text-muted)]">Hari Hadir</p>
                        <p className="text-sm font-bold font-mono text-[var(--text-primary)]">
                          {preview.days_present} Hari
                        </p>
                      </div>
                      <div className="p-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border)]">
                        <p className="text-[11px] text-[var(--text-muted)]">Tepat Waktu</p>
                        <p className="text-sm font-bold font-mono text-emerald-500">
                          {preview.days_on_time} Hari
                        </p>
                      </div>
                      <div className="p-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border)]">
                        <p className="text-[11px] text-[var(--text-muted)]">Terlambat</p>
                        <p className="text-sm font-bold font-mono text-rose-500">
                          {preview.days_late} Kali
                        </p>
                      </div>
                    </div>

                    <p className="text-[11px] text-[var(--text-secondary)]">
                      {preview.salary_type === "DAILY"
                        ? `Rumus Harian Otomatis: ${preview.days_present} hari masuk × ${formatRupiah(
                            preview.unit_salary_rate
                          )} = ${formatRupiah(
                            preview.calculated_base_salary
                          )} (Anda tetap dapat menyesuaikan angka di bawah bila perlu).`
                        : preview.salary_type === "WEEKLY"
                        ? `Rumus Mingguan: Tarif ${formatRupiah(
                            preview.unit_salary_rate
                          )} / minggu.`
                        : `Rumus Bulanan: Gaji pokok tetap ${formatRupiah(
                            preview.unit_salary_rate
                          )} / bulan.`}
                    </p>
                  </div>
                )
              )}

              {/* 4. Komponen Gaji, Bonus/Lembur, dan Potongan */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                    Nominal Gaji Pokok / Upah Kerja (Rp) *
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={form.base_salary}
                    onChange={(e) =>
                      setForm({ ...form, base_salary: e.target.value })
                    }
                    className={`${inputCls} font-mono font-bold`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                    Tambahan Bonus / Lembur / Uang Makan (Rp)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={form.bonus}
                    onChange={(e) => setForm({ ...form, bonus: e.target.value })}
                    className={`${inputCls} font-mono text-emerald-500`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                    Potongan Keterlambatan (Rp)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={form.late_deduction_amount}
                    onChange={(e) =>
                      setForm({ ...form, late_deduction_amount: e.target.value })
                    }
                    className={`${inputCls} font-mono text-rose-500`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                    Potongan Kasbon / Lainnya (Rp)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={form.manual_deduction_amount}
                    onChange={(e) =>
                      setForm({ ...form, manual_deduction_amount: e.target.value })
                    }
                    className={`${inputCls} font-mono text-rose-500`}
                  />
                </div>
              </div>

              {Number(form.manual_deduction_amount) > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                    Keterangan Potongan Kasbon / Lainnya
                  </label>
                  <input
                    type="text"
                    value={form.manual_deduction_reason}
                    onChange={(e) =>
                      setForm({ ...form, manual_deduction_reason: e.target.value })
                    }
                    placeholder="Contoh: Cicilan kasbon minggu lalu..."
                    className={inputCls}
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                  Catatan Pembayaran Slip Gaji (Opsional)
                </label>
                <input
                  type="text"
                  value={form.note}
                  onChange={(e) => setForm({ ...form, note: e.target.value })}
                  placeholder="Contoh: Dibayar tunai / transfer BCA..."
                  className={inputCls}
                />
              </div>

              {/* Total Take Home Pay Box */}
              <div className="p-4 rounded-xl bg-[var(--bg-sunken)] border border-[var(--border)] flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold text-[var(--text-primary)]">
                    Total Gaji Bersih Diterima (Take Home Pay)
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Siap dicetak ke Slip PDF & dikirim ke WhatsApp karyawan.
                  </p>
                </div>
                <span className="text-lg font-bold font-mono text-amber-500">
                  {formatRupiah(liveNetSalary)}
                </span>
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold rounded-lg bg-[var(--bg-sunken)] border border-[var(--border)] text-[var(--text-secondary)]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 text-xs font-semibold rounded-lg bg-amber-500 text-black hover:bg-amber-400 flex items-center gap-1.5"
                >
                  {submitting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4" />
                  )}
                  Terbitkan Slip Gaji
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
