"use client";

import React, { useEffect, useState, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import { isAuthenticated } from "@/lib/auth";
import Sidebar from "@/components/layout/Sidebar";
import Navbar from "@/components/layout/Navbar";
import api from "@/lib/api";
import {
  Settings,
  Save,
  MapPin,
  Building2,
  Loader2,
  CheckCircle2,
  Navigation,
  Search,
  Link2,
  Power,
  Clock,
  Truck,
  DollarSign,
  ExternalLink,
  ShieldCheck,
  ShieldAlert,
  RefreshCw,
  Database,
  Download,
  Upload,
} from "lucide-react";

interface SecurityAuditEvent {
  timestamp: string;
  event_type: string;
  ip: string;
  method: string;
  path: string;
  user_id?: number;
  user_agent: string;
  detail: string;
}

interface GeoSearchResult {
  display_name: string;
  lat: string;
  lon: string;
}

export default function SettingsPage() {
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  // State bantu untuk pencarian lokasi manusiawi (tanpa ketik koordinat manual)
  const [detectingGps, setDetectingGps] = useState(false);
  const [detectedPlaceName, setDetectedPlaceName] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState("");
  const [searchingPlace, setSearchingPlace] = useState(false);
  const [searchResults, setSearchResults] = useState<GeoSearchResult[]>([]);
  const [gmapsUrl, setGmapsUrl] = useState("");
  const [locNotice, setLocNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [auditLogs, setAuditLogs] = useState<SecurityAuditEvent[]>([]);
  const [loadingAudit, setLoadingAudit] = useState(false);

  // State Backup & Restore Database (.sql)
  const [downloadingBackup, setDownloadingBackup] = useState(false);
  const [restoringDb, setRestoringDb] = useState(false);
  const [restoreFile, setRestoreFile] = useState<File | null>(null);
  const [dbNotice, setDbNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const restoreInputRef = useRef<HTMLInputElement | null>(null);

  const [form, setForm] = useState<Record<string, string>>({
    store_name: "SIM-ICO",
    store_address: "",
    store_phone: "",
    store_email: "",
    store_logo_url: "",
    store_latitude: "-6.200000",
    store_longitude: "106.816666",
    store_radius_meters: "100",
    attendance_enabled: "true",
    attendance_gps_enabled: "true",
    payroll_enabled: "true",
    delivery_schedule_enabled: "true",
    shipping_cost_enabled: "true",
    default_shipping_cost: "50000",
    default_daily_salary: "150000",
    default_monthly_salary: "3500000",
    work_start_time: "08:00",
    work_end_time: "17:00",
    payment_system_info: "Tunai, Transfer Bank BCA, QRIS",
    absence_deduction_amount: "50000",
  });

  const fetchAuditLogs = useCallback(async () => {
    setLoadingAudit(true);
    try {
      const res = await api.get("/security/audit-logs");
      if (res.data?.success && Array.isArray(res.data?.data)) {
        setAuditLogs(res.data.data);
      }
    } catch {
      // handled
    } finally {
      setLoadingAudit(false);
    }
  }, []);

  const handleDownloadBackup = async () => {
    setDownloadingBackup(true);
    setDbNotice(null);
    try {
      const res = await api.get("/database/backup", { responseType: "blob" });
      const blob = new Blob([res.data], { type: "application/sql;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const stamp = new Date().toISOString().slice(0, 19).replace(/[-:T]/g, "");
      a.href = url;
      a.download = `backup_database_${stamp}.sql`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setDbNotice({
        type: "ok",
        text: "File cadangan data berhasil diunduh. Simpan di tempat yang aman.",
      });
    } catch (err: any) {
      setDbNotice({
        type: "err",
        text: err?.response?.data?.message || "Gagal mengunduh cadangan data.",
      });
    } finally {
      setDownloadingBackup(false);
    }
  };

  const handleRestoreDatabase = async () => {
    if (!restoreFile) {
      setDbNotice({
        type: "err",
        text: "Pilih file cadangan terlebih dahulu.",
      });
      return;
    }
    const ok = confirm(
      `Memuat "${restoreFile.name}" akan mengganti seluruh data saat ini dengan isi file cadangan tersebut.\n\nPastikan Anda sudah menyimpan cadangan terbaru sebelum melanjutkan. Lanjutkan?`
    );
    if (!ok) return;

    setRestoringDb(true);
    setDbNotice(null);
    try {
      const fd = new FormData();
      fd.append("file", restoreFile);
      const res = await api.post("/database/restore", fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      if (res.data?.success) {
        setRestoreFile(null);
        if (restoreInputRef.current) restoreInputRef.current.value = "";
        setDbNotice({
          type: "ok",
          text: res.data.message || "Data perusahaan berhasil dipulihkan.",
        });
        window.dispatchEvent(new Event("settings-updated"));
        fetchSettings();
      }
    } catch (err: any) {
      setDbNotice({
        type: "err",
        text: err?.response?.data?.message || "Gagal memulihkan data dari file cadangan.",
      });
    } finally {
      setRestoringDb(false);
    }
  };

  const fetchSettings = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get("/settings");
      if (res.data.success && res.data.data) {
        setForm((prev) => ({ ...prev, ...res.data.data }));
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
    fetchSettings();
    fetchAuditLogs();
  }, [router, fetchSettings, fetchAuditLogs]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedNotice(false);
    try {
      const res = await api.put("/settings", form);
      if (res.data.success && res.data.data) {
        setForm((prev) => ({ ...prev, ...res.data.data }));
        setSavedNotice(true);
        window.dispatchEvent(new Event("settings-updated"));
        setTimeout(() => setSavedNotice(false), 3000);
      }
    } catch (err: any) {
      alert(err.response?.data?.message || "Gagal menyimpan pengaturan");
    } finally {
      setSaving(false);
    }
  };

  const toggleSetting = (key: string) => {
    setForm((prev) => ({
      ...prev,
      [key]: prev[key] === "false" ? "true" : "false",
    }));
  };

  // 1. Deteksi Lokasi GPS Otomatis (1-Klik)
  const handleUseCurrentLocation = () => {
    if (!("geolocation" in navigator)) {
      setLocNotice({
        type: "err",
        text: "Browser Anda tidak mendukung fitur deteksi lokasi GPS.",
      });
      return;
    }
    setDetectingGps(true);
    setLocNotice(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude.toFixed(6);
        const lng = pos.coords.longitude.toFixed(6);
        setForm((prev) => ({
          ...prev,
          store_latitude: lat,
          store_longitude: lng,
        }));
        try {
          const r = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`
          );
          const data = await r.json();
          if (data?.display_name) {
            setDetectedPlaceName(data.display_name);
          }
        } catch {
          // Abaikan jika reverse geocode gagal
        }
        setDetectingGps(false);
        setLocNotice({
          type: "ok",
          text: "Titik lokasi kantor berhasil diatur sesuai posisi perangkat Anda saat ini!",
        });
      },
      () => {
        setDetectingGps(false);
        setLocNotice({
          type: "err",
          text: "Gagal mengakses GPS perangkat. Pastikan izin lokasi browser diaktifkan, atau gunakan pencarian nama alamat di bawah.",
        });
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  // 2. Cari Lokasi berdasarkan Nama Jalan / Tempat / Gedung
  const handleSearchAddress = async () => {
    if (!searchQuery.trim()) return;
    setSearchingPlace(true);
    setLocNotice(null);
    setSearchResults([]);
    try {
      const q = encodeURIComponent(searchQuery.trim());
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&q=${q}&countrycodes=id&limit=5`
      );
      const data: GeoSearchResult[] = await res.json();
      if (Array.isArray(data) && data.length > 0) {
        setSearchResults(data);
      } else {
        setLocNotice({
          type: "err",
          text: "Alamat tidak ditemukan. Coba ketik nama jalan, kelurahan, atau kota yang lebih umum.",
        });
      }
    } catch {
      setLocNotice({
        type: "err",
        text: "Gagal mencari alamat. Periksa koneksi internet Anda.",
      });
    } finally {
      setSearchingPlace(false);
    }
  };

  const handleSelectSearchResult = (item: GeoSearchResult) => {
    const lat = parseFloat(item.lat).toFixed(6);
    const lng = parseFloat(item.lon).toFixed(6);
    setForm((prev) => ({
      ...prev,
      store_latitude: lat,
      store_longitude: lng,
    }));
    setDetectedPlaceName(item.display_name);
    setSearchResults([]);
    setLocNotice({
      type: "ok",
      text: `Titik lokasi kantor berhasil dipilih: ${item.display_name}`,
    });
  };

  // 3. Ekstrak otomatis dari Link Google Maps
  const handleApplyGmapsLink = (val: string) => {
    setGmapsUrl(val);
    if (!val.trim()) return;
    // Cocokkan pola @-6.1234,106.1234 atau q=-6.1234,106.1234 atau !3d-6.1234!4d106.1234
    const atMatch = val.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
    const qMatch = val.match(/[?&](?:q|ll|query)=(-?\d+\.\d+),(-?\d+\.\d+)/);
    const bangMatch = val.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/);
    const directMatch = val.trim().match(/^(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)$/);

    const matched = atMatch || qMatch || bangMatch || directMatch;
    if (matched) {
      const lat = parseFloat(matched[1]).toFixed(6);
      const lng = parseFloat(matched[2]).toFixed(6);
      setForm((prev) => ({
        ...prev,
        store_latitude: lat,
        store_longitude: lng,
      }));
      setLocNotice({
        type: "ok",
        text: "Berhasil membaca titik lokasi dari link Google Maps!",
      });
    } else {
      setLocNotice({
        type: "err",
        text: "Link belum memuat titik lokasi. Buka Google Maps di browser, klik titik lokasi kantor Anda, lalu salin link panjang dari bilah alamat (address bar).",
      });
    }
  };

  if (!mounted) return null;

  const inputCls =
    "w-full px-3 py-2 bg-[var(--bg-sunken)] border border-[var(--border)] rounded-lg text-xs text-[var(--text-primary)] focus:outline-none focus:ring-1 focus:ring-amber-500";
  const labelCls = "block text-xs font-semibold text-[var(--text-secondary)] mb-1";

  return (
    <div className="min-h-screen bg-[var(--bg-base)] text-[var(--text-primary)] flex transition-colors duration-200">
      <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <Navbar onToggleSidebar={() => setSidebarOpen(!sidebarOpen)} />

        <main className="flex-1 p-4 lg:p-8 max-w-4xl w-full mx-auto space-y-6">
          <header className="flex items-center justify-between">
            <h1 className="text-lg font-bold text-[var(--text-primary)] tracking-tight flex items-center gap-2">
              <Settings className="w-5 h-5 text-amber-500" />
              <span>Pengaturan Sistem</span>
            </h1>
          </header>

          {savedNotice && (
            <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 text-xs font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4" />
              <span>Pengaturan sistem berhasil diperbarui!</span>
            </div>
          )}

          {loading ? (
            <div className="p-12 flex flex-col items-center justify-center gap-2 text-[var(--text-muted)]">
              <Loader2 className="w-6 h-6 animate-spin text-amber-500" />
              <span className="text-xs">Memuat konfigurasi...</span>
            </div>
          ) : (
            <form onSubmit={handleSave} className="space-y-6">
              {/* Profil Operasional */}
              <section className="p-6 rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] space-y-4">
                <h2 className="text-sm font-bold text-[var(--text-primary)] flex items-center gap-2 border-b border-[var(--border)] pb-3">
                  <Building2 className="w-4 h-4 text-amber-500" />
                  Identitas & Kontak Operasional
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className={labelCls}>Nama Sistem / Perusahaan</label>
                    <input
                      type="text"
                      value={form.store_name || ""}
                      onChange={(e) => setForm({ ...form, store_name: e.target.value })}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>No. Telepon / WhatsApp Admin</label>
                    <input
                      type="text"
                      value={form.store_phone || ""}
                      onChange={(e) => setForm({ ...form, store_phone: e.target.value })}
                      className={inputCls}
                    />
                  </div>
                </div>

                <div>
                  <label className={labelCls}>Alamat Lengkap Perusahaan</label>
                  <textarea
                    rows={2}
                    value={form.store_address || ""}
                    onChange={(e) => setForm({ ...form, store_address: e.target.value })}
                    className={inputCls}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className={labelCls}>Email Perusahaan (Opsional)</label>
                    <input
                      type="email"
                      placeholder="admin@perusahaan.com"
                      value={form.store_email || ""}
                      onChange={(e) => setForm({ ...form, store_email: e.target.value })}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>URL / Link Logo Perusahaan (Opsional)</label>
                    <input
                      type="text"
                      placeholder="https://... atau /uploads/..."
                      value={form.store_logo_url || ""}
                      onChange={(e) => setForm({ ...form, store_logo_url: e.target.value })}
                      className={inputCls}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[var(--border)]">
                  <div>
                    <label className={labelCls}>
                      Sistem Pembayaran Transaksi (Opsional)
                    </label>
                    <input
                      type="text"
                      placeholder="Tunai, Transfer BCA 1234567890, QRIS"
                      value={form.payment_system_info || ""}
                      onChange={(e) =>
                        setForm({ ...form, payment_system_info: e.target.value })
                      }
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>
                      Tarif Ongkir Pengiriman Default (Rp — Opsional)
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min="0"
                        value={form.default_shipping_cost || "0"}
                        onChange={(e) =>
                          setForm({ ...form, default_shipping_cost: e.target.value })
                        }
                        className={`${inputCls} font-mono`}
                      />
                      <button
                        type="button"
                        onClick={() => toggleSetting("shipping_cost_enabled")}
                        className={`px-3 py-2 rounded-lg text-xs font-semibold shrink-0 border ${
                          form.shipping_cost_enabled !== "false"
                            ? "bg-amber-500 text-black font-semibold border-amber-500"
                            : "bg-[var(--bg-sunken)] text-[var(--text-muted)] border-[var(--border)]"
                        }`}
                      >
                        {form.shipping_cost_enabled !== "false" ? "Ongkir Aktif" : "Nonaktif"}
                      </button>
                    </div>
                  </div>
                </div>
              </section>

              {/* Saklar Fitur & Modul Sistem (On/Off) */}
              <section className="p-6 rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] space-y-4">
                <div className="border-b border-[var(--border)] pb-3">
                  <h2 className="text-sm font-bold text-[var(--text-primary)] flex items-center gap-2">
                    <Power className="w-4 h-4 text-amber-500" />
                    Kontrol Modul Operasional (Aktif / Nonaktif)
                  </h2>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {/* Toggle 1: Sistem Presensi */}
                  <div
                    onClick={() => toggleSetting("attendance_enabled")}
                    className={`cursor-pointer p-4 rounded-xl border transition-all flex items-start justify-between gap-3 ${
                      form.attendance_enabled !== "false"
                        ? "bg-amber-500/5 border-amber-500/30"
                        : "bg-[var(--bg-sunken)] border-[var(--border)] opacity-75"
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <Clock className="w-4 h-4 text-amber-500 shrink-0" />
                        <span className="text-xs font-bold text-[var(--text-primary)]">
                          Sistem Presensi Kehadiran
                        </span>
                      </div>
                      <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                        {form.attendance_enabled !== "false"
                          ? "Aktif — Karyawan dapat melakukan absen masuk & pulang setiap hari."
                          : "Nonaktif — Menu Presensi disembunyikan & potongan alfa dinonaktifkan."}
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={form.attendance_enabled !== "false"}
                      className={`w-11 h-6 rounded-full transition-colors p-0.5 shrink-0 ${
                        form.attendance_enabled !== "false"
                          ? "bg-amber-500"
                          : "bg-slate-600"
                      }`}
                    >
                      <div
                        className={`w-5 h-5 rounded-full bg-white transition-transform ${
                          form.attendance_enabled !== "false"
                            ? "translate-x-5"
                            : "translate-x-0"
                        }`}
                      />
                    </button>
                  </div>

                  {/* Toggle 2: Kunci Radius GPS Presensi */}
                  <div
                    onClick={() => {
                      if (form.attendance_enabled !== "false") {
                        toggleSetting("attendance_gps_enabled");
                      }
                    }}
                    className={`p-4 rounded-xl border transition-all flex items-start justify-between gap-3 ${
                      form.attendance_enabled === "false"
                        ? "bg-[var(--bg-sunken)] border-[var(--border)] opacity-40 cursor-not-allowed"
                        : form.attendance_gps_enabled !== "false"
                        ? "bg-amber-500/5 border-amber-500/30 cursor-pointer"
                        : "bg-[var(--bg-sunken)] border-[var(--border)] cursor-pointer"
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4 text-amber-500 shrink-0" />
                        <span className="text-xs font-bold text-[var(--text-primary)]">
                          Wajib Berada di Lokasi Kantor saat Absen
                        </span>
                      </div>
                      <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                        {form.attendance_gps_enabled !== "false"
                          ? "Aktif — Karyawan hanya bisa absen jika berada di dalam radius lokasi kantor."
                          : "Bebas Lokasi — Karyawan/sopir bisa absen dari mana saja (tanpa batas jarak)."}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={form.attendance_enabled === "false"}
                      role="switch"
                      aria-checked={form.attendance_gps_enabled !== "false"}
                      className={`w-11 h-6 rounded-full transition-colors p-0.5 shrink-0 ${
                        form.attendance_gps_enabled !== "false" &&
                        form.attendance_enabled !== "false"
                          ? "bg-amber-500"
                          : "bg-slate-600"
                      }`}
                    >
                      <div
                        className={`w-5 h-5 rounded-full bg-white transition-transform ${
                          form.attendance_gps_enabled !== "false" &&
                          form.attendance_enabled !== "false"
                            ? "translate-x-5"
                            : "translate-x-0"
                        }`}
                      />
                    </button>
                  </div>

                  {/* Toggle 3: Sistem Jadwal Pengiriman */}
                  <div
                    onClick={() => toggleSetting("delivery_schedule_enabled")}
                    className={`cursor-pointer p-4 rounded-xl border transition-all flex items-start justify-between gap-3 ${
                      form.delivery_schedule_enabled !== "false"
                        ? "bg-amber-500/5 border-amber-500/30"
                        : "bg-[var(--bg-sunken)] border-[var(--border)] opacity-75"
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <Truck className="w-4 h-4 text-amber-500 shrink-0" />
                        <span className="text-xs font-bold text-[var(--text-primary)]">
                          Sistem Pengiriman & Surat Jalan
                        </span>
                      </div>
                      <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                        {form.delivery_schedule_enabled !== "false"
                          ? "Aktif — Modul penjadwalan kurir, bukti foto, dan surat jalan digunakan."
                          : "Nonaktif — Menu Pengiriman disembunyikan dari operasional."}
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={form.delivery_schedule_enabled !== "false"}
                      className={`w-11 h-6 rounded-full transition-colors p-0.5 shrink-0 ${
                        form.delivery_schedule_enabled !== "false"
                          ? "bg-amber-500"
                          : "bg-slate-600"
                      }`}
                    >
                      <div
                        className={`w-5 h-5 rounded-full bg-white transition-transform ${
                          form.delivery_schedule_enabled !== "false"
                            ? "translate-x-5"
                            : "translate-x-0"
                        }`}
                      />
                    </button>
                  </div>

                  {/* Toggle 4: Sistem Penggajian */}
                  <div
                    onClick={() => toggleSetting("payroll_enabled")}
                    className={`cursor-pointer p-4 rounded-xl border transition-all flex items-start justify-between gap-3 ${
                      form.payroll_enabled !== "false"
                        ? "bg-amber-500/5 border-amber-500/30"
                        : "bg-[var(--bg-sunken)] border-[var(--border)] opacity-75"
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <DollarSign className="w-4 h-4 text-amber-500 shrink-0" />
                        <span className="text-xs font-bold text-[var(--text-primary)]">
                          Sistem Penggajian & Slip Gaji
                        </span>
                      </div>
                      <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                        {form.payroll_enabled !== "false"
                          ? "Aktif — Modul rekap gaji bulanan & perhitungan potongan karyawan aktif."
                          : "Nonaktif — Menu Penggajian disembunyikan dari sidebar."}
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={form.payroll_enabled !== "false"}
                      className={`w-11 h-6 rounded-full transition-colors p-0.5 shrink-0 ${
                        form.payroll_enabled !== "false"
                          ? "bg-amber-500"
                          : "bg-slate-600"
                      }`}
                    >
                      <div
                        className={`w-5 h-5 rounded-full bg-white transition-transform ${
                          form.payroll_enabled !== "false"
                            ? "translate-x-5"
                            : "translate-x-0"
                        }`}
                      />
                    </button>
                  </div>
                </div>
              </section>

              {/* Pengaturan Lokasi Kantor & Aturan Presensi yang Manusiawi */}
              <section className="p-6 rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] space-y-5">
                <div className="border-b border-[var(--border)] pb-3">
                  <h2 className="text-sm font-bold text-[var(--text-primary)] flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-amber-500" />
                    Lokasi Kantor & Parameter Kehadiran
                  </h2>
                </div>

                {form.attendance_enabled === "false" ? (
                  <div className="p-4 rounded-xl bg-[var(--bg-sunken)] border border-[var(--border)] text-xs text-[var(--text-secondary)]">
                    Sistem Presensi sedang <strong>Dinonaktifkan</strong>. Nyalakan saklar{" "}
                    <strong>Sistem Presensi Kehadiran</strong> di atas jika ingin mengatur lokasi absen dan potongan alfa.
                  </div>
                ) : (
                  <>
                    {form.attendance_gps_enabled === "false" ? (
                      <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-500 font-medium">
                        Mode <strong>Bebas Lokasi</strong> sedang aktif: Karyawan dapat melakukan absen masuk & pulang dari mana saja tanpa dibatasi radius lokasi kantor.
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {locNotice && (
                          <div
                            className={`p-3 rounded-lg border text-xs font-semibold ${
                              locNotice.type === "ok"
                                ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-500"
                                : "bg-rose-500/10 border-rose-500/20 text-rose-500"
                            }`}
                          >
                            {locNotice.text}
                          </div>
                        )}

                        {/* Pilihan 1: 1-Klik Lokasi Saat Ini */}
                        <div className="p-4 rounded-xl bg-[var(--bg-sunken)] border border-[var(--border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="space-y-0.5">
                            <p className="text-xs font-bold text-[var(--text-primary)]">
                              Cara 1: Sedang Berada di Kantor Sekarang?
                            </p>
                            <p className="text-xs text-[var(--text-secondary)]">
                              Klik tombol di samping untuk langsung mengunci posisi kantor sesuai lokasi perangkat Anda saat ini.
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={handleUseCurrentLocation}
                            disabled={detectingGps}
                            className="px-4 py-2.5 rounded-lg text-xs font-semibold bg-amber-500 text-black hover:bg-amber-400 disabled:opacity-50 flex items-center gap-2 shrink-0 transition-colors"
                          >
                            {detectingGps ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <Navigation className="w-4 h-4" />
                            )}
                            <span>Gunakan Lokasi Saya Saat Ini</span>
                          </button>
                        </div>

                        {/* Pilihan 2 & 3: Cari Nama Alamat atau Paste Link Google Maps */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div className="p-4 rounded-xl bg-[var(--bg-sunken)] border border-[var(--border)] space-y-2.5">
                            <label className="block text-xs font-bold text-[var(--text-primary)]">
                              Cara 2: Cari Nama Jalan / Daerah / Gedung
                            </label>
                            <div className="flex gap-2">
                              <input
                                type="text"
                                placeholder="Contoh: Jl. Sudirman Jakarta / Pasar Baru..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") {
                                    e.preventDefault();
                                    handleSearchAddress();
                                  }
                                }}
                                className={inputCls}
                              />
                              <button
                                type="button"
                                onClick={handleSearchAddress}
                                disabled={searchingPlace}
                                className="px-3 py-2 rounded-lg text-xs font-bold bg-[var(--bg-surface)] border border-[var(--border)] hover:border-amber-500 text-[var(--text-primary)] flex items-center gap-1.5 shrink-0"
                              >
                                {searchingPlace ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-500" />
                                ) : (
                                  <Search className="w-3.5 h-3.5 text-amber-500" />
                                )}
                                <span>Cari</span>
                              </button>
                            </div>

                            {searchResults.length > 0 && (
                              <div className="mt-2 rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] divide-y divide-[var(--border)] max-h-44 overflow-y-auto">
                                {searchResults.map((item, idx) => (
                                  <button
                                    key={idx}
                                    type="button"
                                    onClick={() => handleSelectSearchResult(item)}
                                    className="w-full text-left px-3 py-2 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-amber-500/10 transition-colors flex items-start gap-2"
                                  >
                                    <MapPin className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                                    <span className="line-clamp-2">{item.display_name}</span>
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>

                          <div className="p-4 rounded-xl bg-[var(--bg-sunken)] border border-[var(--border)] space-y-2.5">
                            <label className="block text-xs font-bold text-[var(--text-primary)]">
                              Cara 3: Tempel Link Google Maps Kantor
                            </label>
                            <div className="relative">
                              <input
                                type="text"
                                placeholder="Tempel link Google Maps (https://www.google.com/maps/...)"
                                value={gmapsUrl}
                                onChange={(e) => handleApplyGmapsLink(e.target.value)}
                                className={inputCls}
                              />
                            </div>
                            <p className="text-xs text-[var(--text-muted)] flex items-center gap-1">
                              <Link2 className="w-3 h-3 text-amber-500 shrink-0" />
                              <span>
                                Salin link dari Google Maps, titik lokasi otomatis terbaca.
                              </span>
                            </p>
                          </div>
                        </div>

                        {/* Pratinjau Peta Visual */}
                        <div className="rounded-xl border border-[var(--border)] overflow-hidden bg-[var(--bg-sunken)]">
                          <div className="px-4 py-2.5 bg-[var(--bg-surface)] border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-2">
                            <div className="text-xs">
                              <span className="font-bold text-[var(--text-primary)]">
                                Pratinjau Titik Peta Kantor Saat Ini
                              </span>
                              {detectedPlaceName && (
                                <p className="text-xs text-[var(--text-secondary)] truncate max-w-lg">
                                  {detectedPlaceName}
                                </p>
                              )}
                            </div>
                            <a
                              href={`https://www.google.com/maps?q=${form.store_latitude},${form.store_longitude}`}
                              target="_blank"
                              rel="noreferrer"
                              className="text-xs font-semibold text-amber-500 hover:underline flex items-center gap-1"
                            >
                              <span>Lihat di Google Maps</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          </div>
                          <div className="h-52 w-full">
                            <iframe
                              title="Peta Lokasi Kantor"
                              width="100%"
                              height="100%"
                              style={{ border: 0 }}
                              loading="lazy"
                              src={`https://www.openstreetmap.org/export/embed.html?bbox=${
                                parseFloat(form.store_longitude || "106.816666") - 0.003
                              }%2C${
                                parseFloat(form.store_latitude || "-6.200000") - 0.003
                              }%2C${
                                parseFloat(form.store_longitude || "106.816666") + 0.003
                              }%2C${
                                parseFloat(form.store_latitude || "-6.200000") + 0.003
                              }&layer=mapnik&marker=${
                                form.store_latitude || "-6.200000"
                              }%2C${form.store_longitude || "106.816666"}`}
                            />
                          </div>
                        </div>

                        {/* Pilihan Cepat Jarak Radius Absen */}
                        <div className="space-y-2 pt-1">
                          <label className={labelCls}>
                            Jarak Maksimal Karyawan Bisa Absen dari Titik Kantor (Radius)
                          </label>
                          <div className="flex flex-wrap items-center gap-2">
                            {[
                              { val: "50", label: "50 Meter (Area Ruko)" },
                              { val: "100", label: "100 Meter (Area Gudang)" },
                              { val: "250", label: "250 Meter (Kompleks)" },
                              { val: "500", label: "500 Meter (Area Luas)" },
                            ].map((preset) => (
                              <button
                                key={preset.val}
                                type="button"
                                onClick={() =>
                                  setForm({ ...form, store_radius_meters: preset.val })
                                }
                                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                                  form.store_radius_meters === preset.val
                                    ? "bg-amber-500 text-black border-amber-500 font-semibold"
                                    : "bg-[var(--bg-sunken)] text-[var(--text-secondary)] border-[var(--border)] hover:border-amber-500/40"
                                }`}
                              >
                                {preset.label}
                              </button>
                            ))}
                            <div className="flex items-center gap-1.5 ml-auto">
                              <input
                                type="number"
                                min="10"
                                value={form.store_radius_meters || "100"}
                                onChange={(e) =>
                                  setForm({ ...form, store_radius_meters: e.target.value })
                                }
                                className="w-24 px-2.5 py-1.5 bg-[var(--bg-sunken)] border border-[var(--border)] rounded-lg text-xs font-mono text-[var(--text-primary)]"
                              />
                              <span className="text-xs text-[var(--text-secondary)]">Meter</span>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Parameter Jam Kerja Standar Kantor (Gaji diatur spesifik per orang di Manajemen Karyawan) */}
                    <div className="space-y-3 pt-3 border-t border-[var(--border)]">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className={labelCls}>Jam Masuk Standar Kantor</label>
                          <input
                            type="time"
                            value={form.work_start_time || "08:00"}
                            onChange={(e) =>
                              setForm({ ...form, work_start_time: e.target.value })
                            }
                            className={`${inputCls} font-mono`}
                          />
                        </div>
                        <div>
                          <label className={labelCls}>Jam Pulang Standar Kantor</label>
                          <input
                            type="time"
                            value={form.work_end_time || "17:00"}
                            onChange={(e) =>
                              setForm({ ...form, work_end_time: e.target.value })
                            }
                            className={`${inputCls} font-mono`}
                          />
                        </div>
                      </div>
                      <div className="p-3.5 rounded-xl bg-amber-500/5 border border-amber-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                        <span className="text-[var(--text-secondary)]">
                          <strong>Pengaturan Gaji Per Orang:</strong> Skema upah{" "}
                          <strong>Harian, Mingguan, atau Bulanan</strong> beserta porsi jabatan (Supir, Teknisi, Admin) diatur langsung pada masing-masing akun karyawan.
                        </span>
                        <button
                          type="button"
                          onClick={() => router.push("/employees")}
                          className="px-3 py-1.5 rounded-lg bg-amber-500 text-black font-semibold shrink-0 hover:bg-amber-400 transition-colors"
                        >
                          Buka Manajemen Karyawan →
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </section>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2.5 rounded-lg text-xs font-semibold bg-amber-500 text-black hover:bg-amber-400 disabled:opacity-50 flex items-center gap-2 transition-colors"
                >
                  {saving ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Save className="w-4 h-4" />
                  )}
                  Simpan Semua Pengaturan
                </button>
              </div>
            </form>
          )}

          {/* Panel Cadangan & Pemulihan Data Khusus Owner */}
          <section className="p-6 rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] space-y-4">
            <div className="border-b border-[var(--border)] pb-3">
              <h2 className="text-sm font-bold text-[var(--text-primary)] flex items-center gap-2">
                <Database className="w-4 h-4 text-amber-500" />
                <span>Cadangan & Pemulihan Data</span>
              </h2>
            </div>

            {dbNotice && (
              <div
                className={`p-3 rounded-lg border text-xs font-semibold flex items-center gap-2 ${
                  dbNotice.type === "ok"
                    ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-500"
                    : "bg-rose-500/10 border-rose-500/20 text-rose-500"
                }`}
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{dbNotice.text}</span>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Simpan / Unduh Cadangan Data */}
              <div className="p-4 rounded-xl bg-[var(--bg-sunken)] border border-[var(--border)] flex flex-col justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-xs font-bold text-[var(--text-primary)]">
                    1. Simpan Cadangan Data
                  </p>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                    Unduh salinan seluruh data produk, transaksi, pelanggan, karyawan, dan pengaturan perusahaan ke perangkat Anda.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadBackup}
                  disabled={downloadingBackup}
                  className="px-4 py-2.5 rounded-lg text-xs font-semibold bg-amber-500 text-black hover:bg-amber-400 disabled:opacity-50 flex items-center justify-center gap-2 transition-colors"
                >
                  {downloadingBackup ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Download className="w-4 h-4" />
                  )}
                  <span>
                    {downloadingBackup ? "Menyiapkan Cadangan..." : "Unduh Cadangan Data"}
                  </span>
                </button>
              </div>

              {/* Pulihkan Data Perusahaan */}
              <div className="p-4 rounded-xl bg-[var(--bg-sunken)] border border-[var(--border)] flex flex-col justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-xs font-bold text-[var(--text-primary)]">
                    2. Pulihkan Data Perusahaan
                  </p>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                    Pilih file cadangan yang pernah disimpan sebelumnya untuk memulihkan seluruh data perusahaan.
                  </p>
                </div>

                <div className="space-y-2.5">
                  <input
                    ref={restoreInputRef}
                    type="file"
                    accept=".sql"
                    onChange={(e) => setRestoreFile(e.target.files?.[0] || null)}
                    className="block w-full text-xs text-[var(--text-secondary)] file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border file:border-[var(--border)] file:text-xs file:font-semibold file:bg-[var(--bg-surface)] file:text-[var(--text-primary)] hover:file:border-amber-500/40"
                  />
                  <button
                    type="button"
                    onClick={handleRestoreDatabase}
                    disabled={restoringDb || !restoreFile}
                    className="w-full px-4 py-2.5 rounded-lg text-xs font-semibold bg-[var(--bg-surface)] border border-[var(--border)] text-[var(--text-primary)] hover:border-amber-500 disabled:opacity-50 flex items-center justify-center gap-2 transition-colors"
                  >
                    {restoringDb ? (
                      <Loader2 className="w-4 h-4 animate-spin text-amber-500" />
                    ) : (
                      <Upload className="w-4 h-4 text-amber-500" />
                    )}
                    <span>
                      {restoringDb ? "Memulihkan Data..." : "Pulihkan Data"}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* Panel Catatan Keamanan Sistem (Khusus Owner) */}
          <section className="p-6 rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--border)] pb-3">
              <h2 className="text-sm font-bold text-[var(--text-primary)] flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-amber-500" />
                <span>Catatan Keamanan Sistem</span>
              </h2>
              <button
                type="button"
                onClick={fetchAuditLogs}
                disabled={loadingAudit}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[var(--bg-sunken)] border border-[var(--border)] text-[var(--text-primary)] hover:border-amber-500/40 flex items-center gap-1.5 self-start sm:self-auto"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-amber-500 ${loadingAudit ? "animate-spin" : ""}`} />
                <span>Segarkan Log</span>
              </button>
            </div>

            {auditLogs.length === 0 ? (
              <div className="p-8 rounded-xl bg-[var(--bg-sunken)] border border-[var(--border)] text-center">
                <ShieldCheck className="w-6 h-6 text-emerald-500 mx-auto" />
                <p className="text-xs font-bold text-emerald-500 mt-1">
                  Sistem Aman — Belum Ada Aktivitas Mencurigakan
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto max-h-72 overflow-y-auto rounded-lg border border-[var(--border)]">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-[var(--bg-sunken)] border-b border-[var(--border)] text-[var(--text-secondary)] font-semibold">
                      <th className="px-3 py-2.5">Waktu</th>
                      <th className="px-3 py-2.5">Kategori Insiden</th>
                      <th className="px-3 py-2.5">Alamat Perangkat</th>
                      <th className="px-3 py-2.5">Halaman / Aksi</th>
                      <th className="px-3 py-2.5">Detail Kejadian</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {auditLogs.slice(0, 50).map((ev, idx) => (
                      <tr key={idx} className="hover:bg-[var(--bg-sunken)]/50">
                        <td className="px-3 py-2 font-mono text-[var(--text-muted)] whitespace-nowrap">
                          {new Date(ev.timestamp).toLocaleString("id-ID", {
                            dateStyle: "short",
                            timeStyle: "medium",
                          })}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap">
                          <span className="px-2 py-0.5 rounded text-xs font-mono font-bold bg-rose-500/10 text-rose-500 border border-rose-500/20">
                            {ev.event_type}
                          </span>
                        </td>
                        <td className="px-3 py-2 font-mono text-[var(--text-primary)] whitespace-nowrap">
                          {ev.ip}
                        </td>
                        <td className="px-3 py-2 font-mono text-[var(--text-secondary)] whitespace-nowrap">
                          {ev.method} {ev.path}
                        </td>
                        <td className="px-3 py-2 text-[var(--text-secondary)]">
                          {ev.detail}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </main>
      </div>
    </div>
  );
}
