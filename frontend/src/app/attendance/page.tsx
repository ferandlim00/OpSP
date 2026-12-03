"use client";

import React, { useEffect, useState, useCallback, useRef, useMemo } from "react";
import { useRouter } from "next/navigation";
import { isAuthenticated, getUser } from "@/lib/auth";
import Sidebar from "@/components/layout/Sidebar";
import Navbar from "@/components/layout/Navbar";
import api from "@/lib/api";
import { getImageUrl } from "@/lib/media";
import { formatRupiah } from "@/utils/formatters";
import { printTableReportPDF, exportToCSV } from "@/utils/pdfPrint";
import {
  Clock,
  MapPin,
  LogIn,
  LogOut,
  Loader2,
  User,
  CheckCircle2,
  AlertCircle,
  Camera,
  Trash2,
  Printer,
  Download,
  Calendar,
  Users,
  Briefcase,
} from "lucide-react";

type SalaryType = "DAILY" | "WEEKLY" | "MONTHLY";

interface Attendance {
  ID: number;
  employee_id: number;
  type: "CHECK_IN" | "CHECK_OUT";
  photo_url?: string;
  latitude: number;
  longitude: number;
  accuracy: number;
  device_info: string;
  timestamp: string;
  employee?: {
    ID: number;
    employee_code: string;
    name: string;
    position?: string;
    salary_type?: SalaryType;
    base_salary?: number;
    late_deduction?: number;
    user?: {
      ID?: number;
      role?: {
        name: string;
      };
    };
  };
}

interface DailyGroupedRow {
  key: string;
  dateStr: string; // YYYY-MM-DD
  employeeId: number;
  employeeName: string;
  employeeCode: string;
  roleName: string;
  position: string;
  salaryType: SalaryType;
  baseSalary: number;
  lateDeductionRate: number;
  checkIn?: Attendance;
  checkOut?: Attendance;
  isLate: boolean;
  durationText: string;
  dailyEarned: number;
  deduction: number;
  netDaily: number;
}

function toLocalYMD(d: Date): string {
  const yr = d.getFullYear();
  const mo = String(d.getMonth() + 1).padStart(2, "0");
  const da = String(d.getDate()).padStart(2, "0");
  return `${yr}-${mo}-${da}`;
}

function salaryBadgeLabel(st?: SalaryType) {
  if (st === "DAILY") return "Harian";
  if (st === "WEEKLY") return "Mingguan";
  return "Bulanan";
}

export default function AttendancePage() {
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  const currentUser = getUser();
  const currentRole = (currentUser?.role?.name || "EMPLOYEE").toUpperCase();
  const isOwner = currentRole === "OWNER";
  const canViewAllStaff = currentRole === "OWNER" || currentRole === "ADMIN";

  const [records, setRecords] = useState<Attendance[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [coords, setCoords] = useState<{ lat: number; lng: number; acc: number } | null>(null);
  const [attendanceEnabled, setAttendanceEnabled] = useState(true);
  const [gpsRequired, setGpsRequired] = useState(true);
  const [workStartTime, setWorkStartTime] = useState("08:00");

  // Filter Rentang Tanggal & Pilihan User / Karyawan Spesifik
  const [startDate, setStartDate] = useState<string>(() => {
    const now = new Date();
    return toLocalYMD(new Date(now.getFullYear(), now.getMonth(), 1));
  });
  const [endDate, setEndDate] = useState<string>(() => toLocalYMD(new Date()));
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ONTIME" | "LATE">("ALL");

  // Foto Bukti Absen (Wajib untuk Staf/Admin)
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string>("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const fetchAttendances = useCallback(async () => {
    setLoading(true);
    try {
      const [attRes, setRes] = await Promise.allSettled([
        api.get("/attendances"),
        api.get("/settings"),
      ]);
      if (attRes.status === "fulfilled" && attRes.value.data?.success && attRes.value.data?.data) {
        setRecords(attRes.value.data.data);
      }
      if (setRes.status === "fulfilled" && setRes.value.data?.success && setRes.value.data?.data) {
        const s = setRes.value.data.data;
        setAttendanceEnabled(s.attendance_enabled !== "false");
        setGpsRequired(s.attendance_gps_enabled !== "false");
        if (s.work_start_time) setWorkStartTime(s.work_start_time);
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
    fetchAttendances();

    if (!isOwner && "geolocation" in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setCoords({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            acc: pos.coords.accuracy,
          });
        },
        () => {}
      );
    }
  }, [router, fetchAttendances, isOwner]);

  // Daftar unik karyawan dari histori presensi (agar Owner/Admin bisa klik per orang tanpa campur aduk)
  const employeeDirectory = useMemo(() => {
    const map = new Map<
      number,
      { id: number; name: string; position: string; salaryType: SalaryType; code: string }
    >();
    records.forEach((r) => {
      if (!r.employee) return;
      if (r.employee.user?.role?.name === "OWNER") return;
      if (!map.has(r.employee_id)) {
        map.set(r.employee_id, {
          id: r.employee_id,
          name: r.employee.name,
          position: r.employee.position || r.employee.user?.role?.name || "Staf",
          salaryType: (r.employee.salary_type as SalaryType) || "MONTHLY",
          code: r.employee.employee_code || "",
        });
      }
    });
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [records]);

  // Gabungkan CHECK_IN dan CHECK_OUT di tanggal & karyawan yang sama menjadi 1 baris harian yang rapi!
  const dailyRows = useMemo<DailyGroupedRow[]>(() => {
    const grouped = new Map<string, { inRec?: Attendance; outRec?: Attendance; sample: Attendance }>();

    records.forEach((r) => {
      if (r.employee?.user?.role?.name === "OWNER") return;
      const dt = new Date(r.timestamp);
      const ymd = toLocalYMD(dt);
      const key = `${r.employee_id}_${ymd}`;
      const existing = grouped.get(key) || { sample: r };

      if (r.type === "CHECK_IN") {
        if (!existing.inRec || new Date(r.timestamp) < new Date(existing.inRec.timestamp)) {
          existing.inRec = r;
        }
      } else if (r.type === "CHECK_OUT") {
        if (!existing.outRec || new Date(r.timestamp) > new Date(existing.outRec.timestamp)) {
          existing.outRec = r;
        }
      }
      grouped.set(key, existing);
    });

    const rows: DailyGroupedRow[] = [];
    grouped.forEach((val, key) => {
      const emp = val.sample.employee;
      const dtSample = new Date((val.inRec || val.outRec || val.sample).timestamp);
      const dateStr = toLocalYMD(dtSample);

      const salType: SalaryType = (emp?.salary_type as SalaryType) || "MONTHLY";
      const baseSal = emp?.base_salary || 0;
      const lateRate = emp?.late_deduction || 0;

      let isLate = false;
      if (val.inRec) {
        const inDt = new Date(val.inRec.timestamp);
        const hhmm = `${String(inDt.getHours()).padStart(2, "0")}:${String(
          inDt.getMinutes()
        ).padStart(2, "0")}`;
        isLate = hhmm > workStartTime;
      }

      let durationText = "-";
      if (val.inRec && val.outRec) {
        const diffMs =
          new Date(val.outRec.timestamp).getTime() - new Date(val.inRec.timestamp).getTime();
        if (diffMs > 0) {
          const totalMin = Math.floor(diffMs / 60000);
          const hrs = Math.floor(totalMin / 60);
          const mins = totalMin % 60;
          durationText = `${hrs}j ${mins}m`;
        }
      } else if (val.inRec && !val.outRec) {
        durationText = "Sedang Bekerja";
      }

      // Perhitungan hak upah hari tersebut berdasarkan tipe gaji karyawan
      let dailyEarned = 0;
      if (val.inRec) {
        if (salType === "DAILY") {
          dailyEarned = baseSal;
        } else if (salType === "WEEKLY") {
          dailyEarned = baseSal > 0 ? Math.round(baseSal / 6) : 0;
        } else {
          dailyEarned = baseSal > 0 ? Math.round(baseSal / 26) : 0;
        }
      }
      const deduction = val.inRec && isLate ? lateRate : 0;
      const netDaily = Math.max(0, dailyEarned - deduction);

      rows.push({
        key,
        dateStr,
        employeeId: val.sample.employee_id,
        employeeName: emp?.name || `Karyawan #${val.sample.employee_id}`,
        employeeCode: emp?.employee_code || "-",
        roleName: emp?.user?.role?.name || "EMPLOYEE",
        position: emp?.position || emp?.user?.role?.name || "Staf",
        salaryType: salType,
        baseSalary: baseSal,
        lateDeductionRate: lateRate,
        checkIn: val.inRec,
        checkOut: val.outRec,
        isLate,
        durationText,
        dailyEarned,
        deduction,
        netDaily,
      });
    });

    return rows.sort((a, b) => {
      if (a.dateStr !== b.dateStr) return b.dateStr.localeCompare(a.dateStr);
      return a.employeeName.localeCompare(b.employeeName);
    });
  }, [records, workStartTime]);

  // Terapkan filter Tanggal, Karyawan Spesifik, dan Status
  const filteredRows = useMemo(() => {
    return dailyRows.filter((row) => {
      if (startDate && row.dateStr < startDate) return false;
      if (endDate && row.dateStr > endDate) return false;
      if (selectedEmployeeId !== "ALL" && String(row.employeeId) !== selectedEmployeeId) {
        return false;
      }
      if (statusFilter === "ONTIME" && (!row.checkIn || row.isLate)) return false;
      if (statusFilter === "LATE" && !row.isLate) return false;
      return true;
    });
  }, [dailyRows, startDate, endDate, selectedEmployeeId, statusFilter]);

  // Cek status absen hari ini khusus untuk user yang sedang login (non-Owner)
  const myTodayRow = useMemo(() => {
    if (isOwner || !currentUser) return null;
    const todayStr = toLocalYMD(new Date());
    return (
      dailyRows.find(
        (r) =>
          r.dateStr === todayStr &&
          (r.checkIn?.employee?.user?.ID === currentUser.ID ||
            r.employeeName.toLowerCase() === currentUser.name.toLowerCase())
      ) || null
    );
  }, [dailyRows, isOwner, currentUser]);

  // Statistik Ringkasan dari Data yang Sedang Difilter
  const summaryStats = useMemo(() => {
    let presentDays = 0;
    let lateDays = 0;
    let totalEarned = 0;
    let totalDed = 0;
    filteredRows.forEach((r) => {
      if (r.checkIn) presentDays++;
      if (r.isLate) lateDays++;
      totalEarned += r.dailyEarned;
      totalDed += r.deduction;
    });
    return {
      presentDays,
      onTimeDays: Math.max(0, presentDays - lateDays),
      lateDays,
      totalNet: Math.max(0, totalEarned - totalDed),
      totalDed,
    };
  }, [filteredRows]);

  const applyDatePreset = (preset: "TODAY" | "WEEK" | "MONTH" | "ALL") => {
    const now = new Date();
    if (preset === "TODAY") {
      const t = toLocalYMD(now);
      setStartDate(t);
      setEndDate(t);
    } else if (preset === "WEEK") {
      const past = new Date(now);
      past.setDate(now.getDate() - 6);
      setStartDate(toLocalYMD(past));
      setEndDate(toLocalYMD(now));
    } else if (preset === "MONTH") {
      setStartDate(toLocalYMD(new Date(now.getFullYear(), now.getMonth(), 1)));
      setEndDate(toLocalYMD(now));
    } else {
      setStartDate("");
      setEndDate("");
    }
  };

  const handleSelectPhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (photoPreview) URL.revokeObjectURL(photoPreview);
    setPhotoFile(file);
    setPhotoPreview(URL.createObjectURL(file));
    e.target.value = "";
  };

  const clearPhoto = () => {
    if (photoPreview) URL.revokeObjectURL(photoPreview);
    setPhotoFile(null);
    setPhotoPreview("");
  };

  const handleClock = async (type: "CHECK_IN" | "CHECK_OUT") => {
    if (!photoFile) {
      setMessage({
        type: "err",
        text: "Ambil / pilih Foto Bukti Kehadiran (Selfie) terlebih dahulu sebelum menekan tombol Absen!",
      });
      return;
    }

    setSubmitting(true);
    setMessage(null);
    try {
      const fd = new FormData();
      fd.append("type", type);
      fd.append("latitude", String(coords?.lat || 0));
      fd.append("longitude", String(coords?.lng || 0));
      fd.append("accuracy", String(coords?.acc || 0));
      fd.append("photo", photoFile);

      await api.post("/attendances", fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });

      clearPhoto();
      setMessage({
        type: "ok",
        text: `Berhasil mencatat ${
          type === "CHECK_IN" ? "Absen Masuk" : "Absen Pulang"
        } hari ini!`,
      });
      await fetchAttendances();
    } catch (err: any) {
      setMessage({
        type: "err",
        text: err.response?.data?.message || "Gagal mencatat presensi.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const selectedEmpObj = employeeDirectory.find(
    (e) => String(e.id) === selectedEmployeeId
  );

  const handleExportPDF = () => {
    const personLabel = selectedEmpObj
      ? `${selectedEmpObj.name} (${selectedEmpObj.position} — ${salaryBadgeLabel(
          selectedEmpObj.salaryType
        )})`
      : canViewAllStaff
      ? "Seluruh Karyawan"
      : currentUser?.name || "Karyawan";

    const periodText =
      startDate || endDate
        ? `Periode: ${startDate || "Awal"} s/d ${endDate || "Sekarang"}`
        : "Seluruh Riwayat Tanggal";

    printTableReportPDF({
      title: `LAPORAN KEHADIRAN — ${personLabel.toUpperCase()}`,
      subtitle: `${periodText} • Jam Masuk Standar: ${workStartTime}`,
      columns: [
        "Tanggal",
        "Nama & Bagian",
        "Skema Gaji",
        "Jam Masuk",
        "Jam Pulang",
        "Durasi",
        "Status",
        "Hak Upah / Hari",
        "Potongan",
      ],
      rows: filteredRows.map((r) => [
        new Date(r.dateStr + "T00:00:00").toLocaleDateString("id-ID", {
          dateStyle: "medium",
        }),
        `${r.employeeName} (${r.position})`,
        salaryBadgeLabel(r.salaryType),
        r.checkIn
          ? new Date(r.checkIn.timestamp).toLocaleTimeString("id-ID", {
              hour: "2-digit",
              minute: "2-digit",
            })
          : "-",
        r.checkOut
          ? new Date(r.checkOut.timestamp).toLocaleTimeString("id-ID", {
              hour: "2-digit",
              minute: "2-digit",
            })
          : "Belum Pulang",
        r.durationText,
        r.checkIn ? (r.isLate ? "Terlambat" : "Tepat Waktu") : "-",
        formatRupiah(r.dailyEarned),
        r.deduction > 0 ? `- ${formatRupiah(r.deduction)}` : "Rp 0",
      ]),
      summaryText: `Subjek: ${personLabel} | Total Hadir: ${summaryStats.presentDays} Hari (${summaryStats.onTimeDays} Tepat Waktu, ${summaryStats.lateDays} Terlambat) | Estimasi Akumulasi Upah Bersih: ${formatRupiah(
        summaryStats.totalNet
      )}`,
    });
  };

  const handleExportCSV = () => {
    const slug = selectedEmpObj
      ? selectedEmpObj.name.replace(/\s+/g, "_")
      : "Semua_Karyawan";
    exportToCSV(
      `Presensi_${slug}`,
      [
        "Tanggal",
        "Kode Karyawan",
        "Nama Karyawan",
        "Bagian / Jabatan",
        "Skema Gaji",
        "Jam Masuk",
        "Jam Pulang",
        "Durasi",
        "Status Kehadiran",
        "Upah Harian (Rp)",
        "Potongan (Rp)",
        "Bersih Hari Itu (Rp)",
      ],
      filteredRows.map((r) => [
        r.dateStr,
        r.employeeCode,
        r.employeeName,
        r.position,
        salaryBadgeLabel(r.salaryType),
        r.checkIn
          ? new Date(r.checkIn.timestamp).toLocaleTimeString("id-ID", {
              hour: "2-digit",
              minute: "2-digit",
            })
          : "-",
        r.checkOut
          ? new Date(r.checkOut.timestamp).toLocaleTimeString("id-ID", {
              hour: "2-digit",
              minute: "2-digit",
            })
          : "-",
        r.durationText,
        r.checkIn ? (r.isLate ? "TERLAMBAT" : "TEPAT WAKTU") : "-",
        r.dailyEarned,
        r.deduction,
        r.netDaily,
      ])
    );
  };

  if (!mounted) return null;

  return (
    <div className="min-h-screen bg-[var(--bg-base)] text-[var(--text-primary)] flex transition-colors duration-200">
      <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <Navbar onToggleSidebar={() => setSidebarOpen(!sidebarOpen)} />

        <main className="flex-1 p-4 lg:p-8 max-w-7xl w-full mx-auto space-y-5">
          {/* Header Utama + Tombol Export Sesuai Filter */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-lg font-bold text-[var(--text-primary)] tracking-tight flex items-center gap-2">
                <Clock className="w-5 h-5 text-amber-500" />
                <span>
                  {canViewAllStaff
                    ? "Monitoring & Histori Presensi Karyawan"
                    : "Presensi & Riwayat Kehadiran Saya"}
                </span>
              </h1>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                {canViewAllStaff
                  ? "Pantau kehadiran staf secara terpisah per karyawan maupun gabungan harian lengkap dengan filter rentang tanggal."
                  : `Jam Masuk Standar Toko: ${workStartTime} WIB • Pastikan foto selfie terlihat jelas.`}
              </p>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={handleExportCSV}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border)] hover:border-amber-500/40 transition-colors"
              >
                <Download className="w-3.5 h-3.5 text-emerald-500" />
                <span>Export Excel / CSV</span>
              </button>
              <button
                type="button"
                onClick={handleExportPDF}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-amber-500 text-black hover:bg-amber-400 transition-colors"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>
                  {selectedEmpObj
                    ? `Cetak PDF (${selectedEmpObj.name})`
                    : "Cetak Laporan PDF"}
                </span>
              </button>
            </div>
          </div>

          {/* PANEL ABSEN HARI INI — KHUSUS KARYAWAN & ADMIN (Disembunyikan untuk OWNER agar bersih!) */}
          {!isOwner && attendanceEnabled && (
            <div className="p-5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] space-y-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-[var(--text-primary)]">
                      Panel Absen Kehadiran Hari Ini
                    </span>
                    {myTodayRow?.checkIn && myTodayRow?.checkOut ? (
                      <span className="px-2 py-0.5 rounded text-xs font-bold bg-emerald-500/15 text-emerald-500 border border-emerald-500/30">
                        Selesai Bekerja Hari Ini
                      </span>
                    ) : myTodayRow?.checkIn ? (
                      <span className="px-2 py-0.5 rounded text-xs font-bold bg-amber-500/15 text-amber-500 border border-amber-500/30">
                        Sudah Absen Masuk (Belum Pulang)
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded text-xs font-bold bg-rose-500/15 text-rose-500 border border-rose-500/30">
                        Belum Absen Masuk
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                    {!gpsRequired
                      ? `Mode Bebas Lokasi Aktif · Jam Masuk Standar: ${workStartTime}`
                      : coords
                      ? `Titik GPS Siap · Jam Masuk Standar: ${workStartTime}`
                      : "Menunggu izin akses lokasi GPS dari browser..."}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    capture="user"
                    onChange={handleSelectPhoto}
                    className="hidden"
                  />

                  {photoPreview ? (
                    <div className="flex items-center gap-2.5 px-3 py-1.5 rounded-lg bg-[var(--bg-sunken)] border border-amber-500/40">
                      <img
                        src={photoPreview}
                        alt="Selfie Absen"
                        className="w-9 h-9 rounded object-cover"
                      />
                      <div className="text-xs">
                        <p className="font-bold text-emerald-500">Foto Siap</p>
                        <button
                          type="button"
                          onClick={clearPhoto}
                          className="text-rose-500 hover:underline flex items-center gap-1"
                        >
                          <Trash2 className="w-3 h-3" />
                          Ganti
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="px-3.5 py-2 rounded-lg border border-dashed border-amber-500/50 bg-amber-500/5 hover:bg-amber-500/10 text-amber-500 text-xs font-bold flex items-center gap-1.5 transition-colors"
                    >
                      <Camera className="w-4 h-4" />
                      <span>1. Ambil Foto Kehadiran</span>
                    </button>
                  )}

                  <button
                    disabled={submitting || !!myTodayRow?.checkIn}
                    onClick={() => handleClock("CHECK_IN")}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-amber-500 text-black hover:bg-amber-400 disabled:opacity-40 transition-colors"
                  >
                    <LogIn className="w-4 h-4" />
                    <span>2. Absen Masuk</span>
                  </button>

                  <button
                    disabled={submitting || !myTodayRow?.checkIn || !!myTodayRow?.checkOut}
                    onClick={() => handleClock("CHECK_OUT")}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold bg-[var(--bg-sunken)] text-[var(--text-primary)] border border-[var(--border)] hover:border-amber-500/40 disabled:opacity-40 transition-colors"
                  >
                    <LogOut className="w-4 h-4 text-amber-500" />
                    <span>Absen Pulang</span>
                  </button>
                </div>
              </div>

              {message && (
                <div
                  className={`p-3 rounded-lg border text-xs font-semibold flex items-center gap-2 ${
                    message.type === "ok"
                      ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-500"
                      : "bg-rose-500/10 border-rose-500/20 text-rose-500"
                  }`}
                >
                  {message.type === "ok" ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0" />
                  )}
                  <span>{message.text}</span>
                </div>
              )}
            </div>
          )}

          {/* SECTION 1: PEMILIH KARYAWAN (Agar Tidak Campur Aduk Saat Cek Absen & Cetak PDF!) */}
          {canViewAllStaff && (
            <div className="p-4 rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[var(--text-primary)] flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-amber-500" />
                  Pilih Karyawan (Klik Nama untuk Melihat Khusus Karyawan Tersebut)
                </span>
                {selectedEmployeeId !== "ALL" && (
                  <button
                    type="button"
                    onClick={() => setSelectedEmployeeId("ALL")}
                    className="text-xs font-semibold text-amber-500 hover:underline"
                  >
                    Tampilkan Semua Karyawan
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => setSelectedEmployeeId("ALL")}
                  className={`px-3.5 py-2 rounded-lg text-xs font-semibold border shrink-0 transition-all ${
                    selectedEmployeeId === "ALL"
                      ? "bg-amber-500 text-black border-amber-500"
                      : "bg-[var(--bg-sunken)] text-[var(--text-secondary)] border-[var(--border)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  Semua Karyawan ({employeeDirectory.length})
                </button>

                {employeeDirectory.map((emp) => {
                  const active = selectedEmployeeId === String(emp.id);
                  return (
                    <button
                      key={emp.id}
                      type="button"
                      onClick={() => setSelectedEmployeeId(String(emp.id))}
                      className={`px-3.5 py-2 rounded-lg text-xs border shrink-0 text-left transition-all flex items-center gap-2 ${
                        active
                          ? "bg-amber-500 text-black border-amber-500 font-bold"
                          : "bg-[var(--bg-sunken)] text-[var(--text-primary)] border-[var(--border)] hover:border-amber-500/40"
                      }`}
                    >
                      <User className={`w-3.5 h-3.5 ${active ? "text-black" : "text-amber-500"}`} />
                      <div>
                        <span className="font-semibold">{emp.name}</span>
                        <span
                          className={`ml-1.5 text-[11px] ${
                            active ? "text-black/80" : "text-[var(--text-muted)]"
                          }`}
                        >
                          • {emp.position} ({salaryBadgeLabel(emp.salaryType)})
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* SECTION 2: FILTER RENTANG TANGGAL & STATUS KEHADIRAN */}
          <div className="p-4 rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-[var(--text-secondary)] flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-amber-500" />
                Rentang Tanggal:
              </span>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="px-2.5 py-1.5 bg-[var(--bg-sunken)] border border-[var(--border)] rounded-lg text-xs font-mono text-[var(--text-primary)]"
              />
              <span className="text-xs text-[var(--text-muted)]">s/d</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="px-2.5 py-1.5 bg-[var(--bg-sunken)] border border-[var(--border)] rounded-lg text-xs font-mono text-[var(--text-primary)]"
              />

              <div className="flex items-center gap-1 ml-1">
                {[
                  { k: "TODAY" as const, l: "Hari Ini" },
                  { k: "WEEK" as const, l: "7 Hari" },
                  { k: "MONTH" as const, l: "Bulan Ini" },
                  { k: "ALL" as const, l: "Semua" },
                ].map((p) => (
                  <button
                    key={p.k}
                    type="button"
                    onClick={() => applyDatePreset(p.k)}
                    className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[var(--bg-sunken)] border border-[var(--border)] text-[var(--text-secondary)] hover:text-amber-500 hover:border-amber-500/40 transition-colors"
                  >
                    {p.l}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              {[
                { k: "ALL" as const, l: "Semua Status" },
                { k: "ONTIME" as const, l: "Tepat Waktu" },
                { k: "LATE" as const, l: "Terlambat" },
              ].map((st) => (
                <button
                  key={st.k}
                  type="button"
                  onClick={() => setStatusFilter(st.k)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                    statusFilter === st.k
                      ? "bg-amber-500 text-black border-amber-500"
                      : "bg-[var(--bg-sunken)] text-[var(--text-secondary)] border-[var(--border)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {st.l}
                </button>
              ))}
            </div>
          </div>

          {/* SECTION 3: KARTU RINGKASAN PERIODE AKTIF */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="p-4 rounded-xl bg-[var(--bg-surface)] border border-[var(--border)]">
              <p className="text-xs text-[var(--text-secondary)]">Total Hari Kehadiran</p>
              <p className="text-xl font-bold font-mono text-[var(--text-primary)] mt-1">
                {summaryStats.presentDays} <span className="text-xs font-normal">Hari</span>
              </p>
            </div>
            <div className="p-4 rounded-xl bg-[var(--bg-surface)] border border-[var(--border)]">
              <p className="text-xs text-[var(--text-secondary)]">Hadir Tepat Waktu</p>
              <p className="text-xl font-bold font-mono text-emerald-500 mt-1">
                {summaryStats.onTimeDays} <span className="text-xs font-normal">Hari</span>
              </p>
            </div>
            <div className="p-4 rounded-xl bg-[var(--bg-surface)] border border-[var(--border)]">
              <p className="text-xs text-[var(--text-secondary)]">Terlambat (&gt; {workStartTime})</p>
              <p className="text-xl font-bold font-mono text-rose-500 mt-1">
                {summaryStats.lateDays} <span className="text-xs font-normal">Kali</span>
              </p>
            </div>
            <div className="p-4 rounded-xl bg-[var(--bg-surface)] border border-[var(--border)]">
              <p className="text-xs text-[var(--text-secondary)]">
                Estimasi Akumulasi Upah Periode
              </p>
              <p className="text-xl font-bold font-mono text-amber-500 mt-1">
                {formatRupiah(summaryStats.totalNet)}
              </p>
            </div>
          </div>

          {/* SECTION 4: TABEL REKAPITULASI HARIAN RAPI (1 Baris per Karyawan per Tanggal) */}
          <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] overflow-hidden">
            {loading ? (
              <div className="p-12 flex flex-col items-center justify-center gap-2 text-[var(--text-muted)]">
                <Loader2 className="w-6 h-6 animate-spin text-amber-500" />
                <span className="text-xs">Memuat riwayat kehadiran...</span>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--border)] bg-[var(--bg-sunken)] text-[var(--text-secondary)] font-semibold">
                      <th className="px-4 py-3.5">Tanggal</th>
                      <th className="px-4 py-3.5">Karyawan & Bagian</th>
                      <th className="px-4 py-3.5">Skema Gaji</th>
                      <th className="px-4 py-3.5">Absen Masuk & Foto</th>
                      <th className="px-4 py-3.5">Absen Pulang & Foto</th>
                      <th className="px-4 py-3.5">Durasi</th>
                      <th className="px-4 py-3.5 text-right">Estimasi Upah Hari Itu</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {filteredRows.map((row) => (
                      <tr
                        key={row.key}
                        className="hover:bg-[var(--bg-sunken)]/50 transition-colors"
                      >
                        <td className="px-4 py-3.5 whitespace-nowrap font-medium text-[var(--text-primary)]">
                          {new Date(row.dateStr + "T00:00:00").toLocaleDateString("id-ID", {
                            weekday: "short",
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                          })}
                        </td>

                        <td className="px-4 py-3.5">
                          <div className="font-bold text-[var(--text-primary)]">
                            {row.employeeName}
                          </div>
                          <div className="text-[11px] text-[var(--text-secondary)] flex items-center gap-1 mt-0.5">
                            <Briefcase className="w-3 h-3 text-amber-500" />
                            <span>{row.position}</span>
                            <span className="font-mono text-[var(--text-muted)]">
                              ({row.employeeCode})
                            </span>
                          </div>
                        </td>

                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded text-[11px] font-bold border ${
                              row.salaryType === "DAILY"
                                ? "bg-amber-500/10 text-amber-500 border-amber-500/30"
                                : row.salaryType === "WEEKLY"
                                ? "bg-sky-500/10 text-sky-400 border-sky-500/30"
                                : "bg-emerald-500/10 text-emerald-400 border-emerald-500/30"
                            }`}
                          >
                            {salaryBadgeLabel(row.salaryType)}
                          </span>
                        </td>

                        {/* Kolom Absen Masuk */}
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          {row.checkIn ? (
                            <div className="flex items-center gap-2.5">
                              {row.checkIn.photo_url && (
                                <a
                                  href={getImageUrl(row.checkIn.photo_url)}
                                  target="_blank"
                                  rel="noreferrer"
                                  title="Lihat Foto Masuk"
                                >
                                  <img
                                    src={getImageUrl(row.checkIn.photo_url)}
                                    alt="Foto Masuk"
                                    className="w-9 h-9 rounded-lg object-cover border border-[var(--border)] hover:border-amber-500"
                                  />
                                </a>
                              )}
                              <div>
                                <div className="font-mono font-bold text-[var(--text-primary)]">
                                  {new Date(row.checkIn.timestamp).toLocaleTimeString("id-ID", {
                                    hour: "2-digit",
                                    minute: "2-digit",
                                  })}
                                </div>
                                <span
                                  className={`inline-block text-[11px] font-bold px-1.5 py-0.5 rounded ${
                                    row.isLate
                                      ? "bg-rose-500/10 text-rose-500"
                                      : "bg-emerald-500/10 text-emerald-500"
                                  }`}
                                >
                                  {row.isLate ? "Terlambat" : "Tepat Waktu"}
                                </span>
                              </div>
                            </div>
                          ) : (
                            <span className="text-[var(--text-muted)]">-</span>
                          )}
                        </td>

                        {/* Kolom Absen Pulang */}
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          {row.checkOut ? (
                            <div className="flex items-center gap-2.5">
                              {row.checkOut.photo_url && (
                                <a
                                  href={getImageUrl(row.checkOut.photo_url)}
                                  target="_blank"
                                  rel="noreferrer"
                                  title="Lihat Foto Pulang"
                                >
                                  <img
                                    src={getImageUrl(row.checkOut.photo_url)}
                                    alt="Foto Pulang"
                                    className="w-9 h-9 rounded-lg object-cover border border-[var(--border)] hover:border-amber-500"
                                  />
                                </a>
                              )}
                              <div className="font-mono font-bold text-[var(--text-primary)]">
                                {new Date(row.checkOut.timestamp).toLocaleTimeString("id-ID", {
                                  hour: "2-digit",
                                  minute: "2-digit",
                                })}
                              </div>
                            </div>
                          ) : (
                            <span className="text-[11px] font-medium text-amber-500">
                              Belum Absen Pulang
                            </span>
                          )}
                        </td>

                        <td className="px-4 py-3.5 whitespace-nowrap font-mono text-[var(--text-secondary)]">
                          {row.durationText}
                        </td>

                        <td className="px-4 py-3.5 text-right whitespace-nowrap font-mono">
                          <div className="font-bold text-amber-500">
                            {formatRupiah(row.netDaily)}
                          </div>
                          {row.deduction > 0 && (
                            <div className="text-[11px] text-rose-500">
                              Potongan Telat: -{formatRupiah(row.deduction)}
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}

                    {filteredRows.length === 0 && (
                      <tr>
                        <td
                          colSpan={7}
                          className="px-6 py-16 text-center text-[var(--text-muted)]"
                        >
                          Belum ada catatan kehadiran karyawan pada filter tanggal & pilihan karyawan ini.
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
    </div>
  );
}
