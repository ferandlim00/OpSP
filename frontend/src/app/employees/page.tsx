"use client";

import React, { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { isAuthenticated } from "@/lib/auth";
import Sidebar from "@/components/layout/Sidebar";
import Navbar from "@/components/layout/Navbar";
import api from "@/lib/api";
import { formatRupiah } from "@/utils/formatters";
import {
  UserCog,
  Plus,
  Search,
  Shield,
  Phone,
  Mail,
  CheckCircle2,
  XCircle,
  Edit2,
  Trash2,
  Loader2,
  X,
  Eye,
  EyeOff,
  Briefcase,
  Wallet,
  Crown,
} from "lucide-react";

type SalaryType = "DAILY" | "WEEKLY" | "MONTHLY";

interface Role {
  ID: number;
  name: string;
  description: string;
}

interface User {
  ID: number;
  name: string;
  username: string;
  email: string;
  is_active: boolean;
  role_id: number;
  role?: Role;
  employee?: {
    ID: number;
    employee_code: string;
    position: string;
    salary_type: SalaryType;
    base_salary: number;
    late_deduction: number;
    phone: string;
    address: string;
  };
}

interface UserFormData {
  name: string;
  username: string;
  email: string;
  password: string;
  role_id: number;
  is_active: boolean;
  position: string;
  salary_type: SalaryType;
  base_salary: string;
  late_deduction: string;
  phone: string;
  address: string;
}

const POSITION_PRESETS = [
  "Supir / Kurir",
  "Teknisi / Perakit",
  "Staf Gudang",
  "Admin / Kasir",
  "Sales Toko",
];

function salaryTypeLabel(st?: SalaryType) {
  if (st === "DAILY") return "Harian";
  if (st === "WEEKLY") return "Mingguan";
  return "Bulanan";
}

function salaryUnitSuffix(st?: SalaryType) {
  if (st === "DAILY") return "/ hari";
  if (st === "WEEKLY") return "/ minggu";
  return "/ bulan";
}

export default function EmployeesPage() {
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  const [users, setUsers] = useState<User[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterRole, setFilterRole] = useState("ALL");

  const [showModal, setShowModal] = useState(false);
  const [editTarget, setEditTarget] = useState<User | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const [form, setForm] = useState<UserFormData>({
    name: "",
    username: "",
    email: "",
    password: "",
    role_id: 0,
    is_active: true,
    position: "Supir / Kurir",
    salary_type: "DAILY",
    base_salary: "150000",
    late_deduction: "0",
    phone: "",
    address: "",
  });

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const [usersRes, rolesRes] = await Promise.all([
        api.get("/users"),
        api.get("/roles"),
      ]);
      setUsers(usersRes.data.data || []);
      setRoles(rolesRes.data.data || []);
    } catch {
      // handled by interceptor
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

  if (!mounted) return null;

  const selectedRoleObj = roles.find((r) => r.ID === form.role_id);
  const isFormOwner = selectedRoleObj?.name === "OWNER";

  const filteredUsers = users.filter((u) => {
    const q = searchQuery.toLowerCase();
    const matchSearch =
      u.name.toLowerCase().includes(q) ||
      u.username.toLowerCase().includes(q) ||
      (u.email || "").toLowerCase().includes(q) ||
      (u.employee?.position || "").toLowerCase().includes(q);
    const matchRole = filterRole === "ALL" || u.role?.name === filterRole;
    return matchSearch && matchRole;
  });

  const openCreate = () => {
    const defaultEmpRole =
      roles.find((r) => r.name === "EMPLOYEE") ||
      roles.find((r) => r.name === "ADMIN") ||
      roles[0];
    setEditTarget(null);
    setForm({
      name: "",
      username: "",
      email: "",
      password: "",
      role_id: defaultEmpRole?.ID || 0,
      is_active: true,
      position: "Supir / Kurir",
      salary_type: "DAILY",
      base_salary: "150000",
      late_deduction: "0",
      phone: "",
      address: "",
    });
    setFormError("");
    setShowModal(true);
  };

  const openEdit = (u: User) => {
    setEditTarget(u);
    setForm({
      name: u.name,
      username: u.username,
      email: u.email || "",
      password: "",
      role_id: u.role_id,
      is_active: u.is_active,
      position:
        u.employee?.position ||
        (u.role?.name === "ADMIN" ? "Admin / Kasir" : "Staf Operasional"),
      salary_type: (u.employee?.salary_type as SalaryType) || "MONTHLY",
      base_salary: String(u.employee?.base_salary ?? 0),
      late_deduction: String(u.employee?.late_deduction ?? 0),
      phone: u.employee?.phone || "",
      address: u.employee?.address || "",
    });
    setFormError("");
    setShowModal(true);
  };

  const handleSave = async () => {
    if (!form.name || !form.username || (!editTarget && !form.password)) {
      setFormError("Nama lengkap, username, dan password wajib diisi.");
      return;
    }
    try {
      setSaving(true);
      setFormError("");
      const payload = {
        name: form.name,
        username: form.username,
        email: form.email,
        password: form.password,
        role_id: form.role_id,
        is_active: form.is_active,
        position: isFormOwner ? "" : form.position,
        salary_type: isFormOwner ? "" : form.salary_type,
        base_salary: isFormOwner ? 0 : Number(form.base_salary) || 0,
        late_deduction: isFormOwner ? 0 : Number(form.late_deduction) || 0,
        phone: form.phone,
        address: form.address,
      };

      if (editTarget) {
        await api.put(`/users/${editTarget.ID}`, payload);
      } else {
        await api.post("/users", payload);
      }
      setShowModal(false);
      fetchData();
    } catch (err: any) {
      setFormError(err?.response?.data?.message || "Terjadi kesalahan saat menyimpan data.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (u: User) => {
    if (!confirm(`Hapus akun "${u.name}"? Tindakan ini tidak bisa dibatalkan.`)) return;
    try {
      await api.delete(`/users/${u.ID}`);
      fetchData();
    } catch {
      alert("Gagal menghapus akun.");
    }
  };

  const roleColors: Record<string, string> = {
    OWNER: "bg-amber-500/10 text-amber-500 border-amber-500/30",
    ADMIN: "bg-sky-500/10 text-sky-400 border-sky-500/30",
    EMPLOYEE: "bg-emerald-500/10 text-emerald-400 border-emerald-500/30",
  };

  const salaryBadgeColors: Record<SalaryType, string> = {
    DAILY: "bg-amber-500/15 text-amber-500 border-amber-500/30",
    WEEKLY: "bg-sky-500/15 text-sky-400 border-sky-500/30",
    MONTHLY: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
  };

  const inputCls =
    "w-full px-3 py-2 bg-[var(--bg-sunken)] border border-[var(--border)] rounded-lg text-xs text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-none focus:ring-1 focus:ring-amber-500";

  return (
    <div className="min-h-screen bg-[var(--bg-base)] text-[var(--text-primary)] flex transition-colors duration-200">
      <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <Navbar onToggleSidebar={() => setSidebarOpen(!sidebarOpen)} />

        <main className="flex-1 p-4 lg:p-8 max-w-7xl w-full mx-auto space-y-6">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border)]">
            <div>
              <h1 className="text-lg font-bold text-[var(--text-primary)] tracking-tight flex items-center gap-2">
                <UserCog className="w-5 h-5 text-amber-500" />
                <span>Manajemen Karyawan & Skema Gaji</span>
              </h1>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                Atur akun staf, bagian pekerjaan (Supir, Teknisi, Admin, Gudang), serta skema upah Harian, Mingguan, atau Bulanan per orang.
              </p>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <div className="relative">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nama / jabatan..."
                  className="pl-9 pr-4 py-1.5 bg-[var(--bg-sunken)] border border-[var(--border)] rounded-lg text-xs text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-none focus:ring-1 focus:ring-amber-500 w-48"
                />
              </div>

              <select
                value={filterRole}
                onChange={(e) => setFilterRole(e.target.value)}
                className="py-1.5 px-3 bg-[var(--bg-sunken)] border border-[var(--border)] rounded-lg text-xs text-[var(--text-primary)] focus:outline-none focus:ring-1 focus:ring-amber-500"
              >
                <option value="ALL">Semua Role</option>
                {roles.map((r) => (
                  <option key={r.ID} value={r.name}>
                    {r.name}
                  </option>
                ))}
              </select>

              <button
                onClick={openCreate}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-amber-500 text-black hover:bg-amber-400 transition-all"
              >
                <Plus className="w-4 h-4" />
                Tambah Karyawan
              </button>
            </div>
          </div>

          {/* Grid Daftar User & Karyawan */}
          {loading ? (
            <div className="flex items-center justify-center py-20">
              <Loader2 className="w-6 h-6 animate-spin text-amber-500" />
              <span className="ml-2 text-[var(--text-secondary)] text-sm">
                Memuat data karyawan...
              </span>
            </div>
          ) : filteredUsers.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 text-[var(--text-muted)]">
              <UserCog className="w-12 h-12 mb-3 opacity-30" />
              <p className="text-sm">Belum ada data karyawan yang sesuai.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredUsers.map((u) => {
                const isOwnerCard = u.role?.name === "OWNER";
                const salType = (u.employee?.salary_type as SalaryType) || "MONTHLY";

                return (
                  <div
                    key={u.ID}
                    className="p-5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] space-y-3.5 flex flex-col justify-between hover:border-amber-500/30 transition-colors"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-10 h-10 rounded-full bg-amber-500/10 text-amber-500 border border-amber-500/20 flex items-center justify-center font-bold text-sm shrink-0">
                            {u.name.charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <h3 className="text-sm font-bold text-[var(--text-primary)] truncate">
                              {u.name}
                            </h3>
                            <p className="text-xs text-[var(--text-secondary)] font-mono truncate">
                              @{u.username}
                            </p>
                          </div>
                        </div>

                        <span
                          className={`px-2.5 py-0.5 rounded-md text-xs font-semibold border shrink-0 ${
                            roleColors[u.role?.name || "EMPLOYEE"] || roleColors.EMPLOYEE
                          }`}
                        >
                          {u.role?.name || "—"}
                        </span>
                      </div>

                      {/* Blok Skema Gaji & Jabatan (Atau Badge Khusus Owner) */}
                      {isOwnerCard ? (
                        <div className="p-3 rounded-lg bg-amber-500/5 border border-amber-500/20 flex items-center gap-2.5 text-xs">
                          <Crown className="w-4 h-4 text-amber-500 shrink-0" />
                          <div>
                            <p className="font-bold text-amber-500">Pemilik Bisnis (Owner)</p>
                            <p className="text-[var(--text-secondary)]">
                              Dikecualikan dari absensi & perhitungan gaji karyawan.
                            </p>
                          </div>
                        </div>
                      ) : (
                        <div className="p-3 rounded-lg bg-[var(--bg-sunken)] border border-[var(--border)] space-y-2 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                              <Briefcase className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                              {u.employee?.position ||
                                (u.role?.name === "ADMIN"
                                  ? "Admin / Kasir"
                                  : "Staf Operasional")}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded text-[11px] font-bold border ${
                                salaryBadgeColors[salType] || salaryBadgeColors.MONTHLY
                              }`}
                            >
                              Gaji {salaryTypeLabel(salType)}
                            </span>
                          </div>

                          <div className="pt-1.5 border-t border-[var(--border)] flex items-center justify-between">
                            <span className="text-[var(--text-secondary)] flex items-center gap-1">
                              <Wallet className="w-3.5 h-3.5 text-emerald-500" />
                              Tarif Gaji:
                            </span>
                            <span className="font-mono font-bold text-[var(--text-primary)]">
                              {formatRupiah(u.employee?.base_salary || 0)}{" "}
                              <span className="text-[var(--text-muted)] font-normal">
                                {salaryUnitSuffix(salType)}
                              </span>
                            </span>
                          </div>

                          <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                            <span>Potongan Terlambat:</span>
                            <span className="font-mono">
                              {(u.employee?.late_deduction || 0) > 0
                                ? `${formatRupiah(u.employee?.late_deduction || 0)} / telat`
                                : "Rp 0 (Tidak ada potongan)"}
                            </span>
                          </div>
                        </div>
                      )}

                      {/* Kontak Ringkas */}
                      <div className="space-y-1 text-xs text-[var(--text-secondary)] px-1">
                        {u.email && (
                          <div className="flex items-center gap-2">
                            <Mail className="w-3.5 h-3.5 shrink-0 text-[var(--text-muted)]" />
                            <span className="truncate">{u.email}</span>
                          </div>
                        )}
                        {u.employee?.phone && (
                          <div className="flex items-center gap-2">
                            <Phone className="w-3.5 h-3.5 shrink-0 text-[var(--text-muted)]" />
                            <span className="font-mono text-[var(--text-primary)]">
                              {u.employee.phone}
                            </span>
                          </div>
                        )}
                        {u.employee?.employee_code && !isOwnerCard && (
                          <div className="flex items-center gap-2">
                            <Shield className="w-3.5 h-3.5 shrink-0 text-[var(--text-muted)]" />
                            <span className="font-mono text-[var(--text-muted)]">
                              ID: {u.employee.employee_code}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="pt-2.5 border-t border-[var(--border)] flex items-center justify-between">
                      <span
                        className={`flex items-center gap-1 text-xs font-semibold ${
                          u.is_active ? "text-emerald-500" : "text-rose-500"
                        }`}
                      >
                        {u.is_active ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : (
                          <XCircle className="w-3.5 h-3.5" />
                        )}
                        {u.is_active ? "Akun Aktif" : "Dinonaktifkan"}
                      </span>
                      <div className="flex gap-1.5">
                        <button
                          onClick={() => openEdit(u)}
                          className="px-2.5 py-1.5 rounded-md bg-[var(--bg-sunken)] border border-[var(--border)] text-xs font-semibold text-[var(--text-secondary)] hover:text-amber-500 hover:border-amber-500/30 transition-colors flex items-center gap-1"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                          <span>Atur</span>
                        </button>
                        {!isOwnerCard && (
                          <button
                            onClick={() => handleDelete(u)}
                            className="p-1.5 rounded-md bg-[var(--bg-sunken)] border border-[var(--border)] text-[var(--text-secondary)] hover:text-rose-500 hover:border-rose-500/30 transition-colors"
                            title="Hapus Karyawan"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </main>
      </div>

      {/* Modal Tambah / Edit Karyawan & Pengaturan Gaji Per User */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4">
          <div className="w-full max-w-lg max-h-[92vh] overflow-y-auto bg-[var(--bg-surface)] border border-[var(--border)] rounded-2xl shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border)] sticky top-0 bg-[var(--bg-surface)] z-10">
              <div>
                <h2 className="text-sm font-bold text-[var(--text-primary)]">
                  {editTarget ? `Edit Akun & Gaji — ${editTarget.name}` : "Tambah Karyawan Baru"}
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  Atur hak akses sistem, posisi kerja, dan porsi penggajian karyawan.
                </p>
              </div>
              <button
                onClick={() => setShowModal(false)}
                className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              {formError && (
                <p className="text-xs text-rose-500 bg-rose-500/10 border border-rose-500/20 px-3 py-2 rounded-lg font-medium">
                  {formError}
                </p>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                    Nama Lengkap *
                  </label>
                  <input
                    type="text"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="Contoh: Budi Santoso"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                    Username Login *
                  </label>
                  <input
                    type="text"
                    disabled={!!editTarget}
                    value={form.username}
                    onChange={(e) => setForm({ ...form, username: e.target.value })}
                    placeholder="budi_supir"
                    className={`${inputCls} disabled:opacity-60 font-mono`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                    Password {editTarget && <span className="font-normal text-[var(--text-muted)]">(opsional)</span>}
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? "text" : "password"}
                      value={form.password}
                      onChange={(e) => setForm({ ...form, password: e.target.value })}
                      placeholder={editTarget ? "Kosongkan jika tetap" : "Min. 6 karakter"}
                      className={`${inputCls} pr-9`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                    Role Hak Akses Aplikasi *
                  </label>
                  <select
                    value={form.role_id}
                    onChange={(e) => setForm({ ...form, role_id: Number(e.target.value) })}
                    className={inputCls}
                  >
                    {roles.map((r) => (
                      <option key={r.ID} value={r.ID}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* SEKSI PENGATURAN PEKERJAAN & GAJI PER KARYAWAN (Otomatis disembunyikan jika OWNER) */}
              {isFormOwner ? (
                <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-3">
                  <Crown className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
                  <div className="text-xs space-y-1">
                    <p className="font-bold text-amber-500">
                      Role OWNER — Tidak Masuk Sistem Penggajian
                    </p>
                    <p className="text-[var(--text-secondary)] leading-relaxed">
                      Sebagai Pemilik Bisnis, akun ini otomatis dikecualikan dari perhitungan upah harian/mingguan/bulanan maupun daftar penerbitan slip gaji.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="p-4 rounded-xl bg-[var(--bg-sunken)] border border-[var(--border)] space-y-3.5">
                  <div className="flex items-center gap-2 border-b border-[var(--border)] pb-2">
                    <Wallet className="w-4 h-4 text-amber-500" />
                    <h3 className="text-xs font-bold text-[var(--text-primary)] uppercase tracking-wide">
                      Bagian Kerja & Pengaturan Gaji Karyawan Ini
                    </h3>
                  </div>

                  {/* 1. Posisi / Pekerjaan */}
                  <div>
                    <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                      Bagian / Pekerjaan (Jabatan)
                    </label>
                    <div className="flex flex-wrap gap-1.5 mb-2">
                      {POSITION_PRESETS.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setForm({ ...form, position: preset })}
                          className={`px-2.5 py-1 rounded-md text-xs font-semibold border transition-colors ${
                            form.position === preset
                              ? "bg-amber-500 text-black border-amber-500"
                              : "bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border)] hover:border-amber-500/40"
                          }`}
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                    <input
                      type="text"
                      value={form.position}
                      onChange={(e) => setForm({ ...form, position: e.target.value })}
                      placeholder="Ketik jabatan spesifik (misal: Supir Truk, Teknisi Kayu, Kasir)..."
                      className={inputCls}
                    />
                  </div>

                  {/* 2. Skema Gaji: Harian / Mingguan / Bulanan */}
                  <div>
                    <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                      Tipe Periode Gaji *
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {[
                        {
                          key: "DAILY" as SalaryType,
                          title: "Harian",
                          desc: "Dibayar per hari masuk kerja",
                        },
                        {
                          key: "WEEKLY" as SalaryType,
                          title: "Mingguan",
                          desc: "Dibayar rutin tiap minggu",
                        },
                        {
                          key: "MONTHLY" as SalaryType,
                          title: "Bulanan",
                          desc: "Gaji tetap per bulan",
                        },
                      ].map((opt) => (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() =>
                            setForm((prev) => ({
                              ...prev,
                              salary_type: opt.key,
                              // Jika pindah ke Harian, default potongan telat = 0 agar tidak memberatkan pekerja harian
                              late_deduction: opt.key === "DAILY" ? "0" : prev.late_deduction,
                            }))
                          }
                          className={`p-2.5 rounded-lg border text-left transition-all ${
                            form.salary_type === opt.key
                              ? "bg-amber-500/15 border-amber-500 text-[var(--text-primary)]"
                              : "bg-[var(--bg-surface)] border-[var(--border)] text-[var(--text-secondary)] hover:border-amber-500/30"
                          }`}
                        >
                          <p className="text-xs font-bold text-amber-500">{opt.title}</p>
                          <p className="text-[11px] text-[var(--text-secondary)] mt-0.5 leading-snug">
                            {opt.desc}
                          </p>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* 3. Nominal Gaji & Potongan Keterlambatan */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                        {form.salary_type === "DAILY"
                          ? "Upah per Hari Masuk (Rp) *"
                          : form.salary_type === "WEEKLY"
                          ? "Gaji Pokok per Minggu (Rp) *"
                          : "Gaji Pokok per Bulan (Rp) *"}
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={form.base_salary}
                        onChange={(e) => setForm({ ...form, base_salary: e.target.value })}
                        className={`${inputCls} font-mono font-bold`}
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                        Potongan Terlambat / Kejadian (Rp)
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={form.late_deduction}
                        onChange={(e) => setForm({ ...form, late_deduction: e.target.value })}
                        className={`${inputCls} font-mono`}
                      />
                      <p className="text-[11px] text-[var(--text-muted)] mt-1">
                        {form.salary_type === "DAILY"
                          ? "Pekerja harian biasanya diisi 0 (dibayar hanya saat masuk)."
                          : "Isi 0 jika tidak menerapkan denda keterlambatan otomatis."}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Kontak & Alamat */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                    No. HP / WhatsApp
                  </label>
                  <input
                    type="text"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    placeholder="0812-xxxx-xxxx"
                    className={`${inputCls} font-mono`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                    Email (Opsional)
                  </label>
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    placeholder="nama@email.com"
                    className={inputCls}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                  Alamat Tempat Tinggal
                </label>
                <textarea
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  rows={2}
                  placeholder="Alamat lengkap karyawan..."
                  className={`${inputCls} resize-none`}
                />
              </div>

              {editTarget && (
                <div className="flex items-center justify-between p-3 rounded-lg bg-[var(--bg-sunken)] border border-[var(--border)]">
                  <div>
                    <p className="text-xs font-bold text-[var(--text-primary)]">
                      Status Aktif Akun
                    </p>
                    <p className="text-[11px] text-[var(--text-secondary)]">
                      Matikan jika karyawan sudah berhenti bekerja agar tidak bisa login.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, is_active: !form.is_active })}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                      form.is_active
                        ? "bg-emerald-500/15 text-emerald-500 border-emerald-500/30"
                        : "bg-rose-500/15 text-rose-500 border-rose-500/30"
                    }`}
                  >
                    {form.is_active ? "Aktif" : "Nonaktif"}
                  </button>
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-[var(--border)] flex gap-3 justify-end bg-[var(--bg-surface)] sticky bottom-0">
              <button
                onClick={() => setShowModal(false)}
                className="px-4 py-2 rounded-lg text-xs font-semibold text-[var(--text-secondary)] bg-[var(--bg-sunken)] border border-[var(--border)] hover:bg-[var(--bg-surface)] transition-colors"
              >
                Batal
              </button>
              <button
                onClick={handleSave}
                disabled={saving}
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-amber-500 text-black hover:bg-amber-400 disabled:opacity-50 transition-all flex items-center gap-2"
              >
                {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {editTarget ? "Simpan Perubahan" : "Simpan Karyawan"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
