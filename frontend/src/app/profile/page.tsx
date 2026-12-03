"use client";

import React, { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { isAuthenticated, updateAuthUser } from "@/lib/auth";
import Sidebar from "@/components/layout/Sidebar";
import Navbar from "@/components/layout/Navbar";
import api from "@/lib/api";
import { formatRupiah } from "@/utils/formatters";
import {
  UserCircle2,
  Save,
  Lock,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
  ShieldCheck,
  Briefcase,
  Wallet,
  Crown,
} from "lucide-react";

interface MyProfileData {
  ID: number;
  name: string;
  username: string;
  email: string;
  role_id: number;
  is_active: boolean;
  role?: {
    ID: number;
    name: string;
    description: string;
  };
  employee?: {
    ID: number;
    employee_code: string;
    position: string;
    salary_type: "DAILY" | "WEEKLY" | "MONTHLY";
    base_salary: number;
    phone: string;
    address: string;
  };
}

function salaryLabel(st?: string) {
  if (st === "DAILY") return "Harian";
  if (st === "WEEKLY") return "Mingguan";
  return "Bulanan";
}

function salarySuffix(st?: string) {
  if (st === "DAILY") return "/ hari";
  if (st === "WEEKLY") return "/ minggu";
  return "/ bulan";
}

export default function ProfilePage() {
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [loading, setLoading] = useState(true);

  const [profile, setProfile] = useState<MyProfileData | null>(null);

  // State Form Profil Pribadi
  const [profileForm, setProfileForm] = useState({
    name: "",
    username: "",
    email: "",
    phone: "",
    address: "",
  });
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  // State Form Ubah Password
  const [passForm, setPassForm] = useState({
    current_password: "",
    new_password: "",
    confirm_password: "",
  });
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [savingPass, setSavingPass] = useState(false);
  const [passMsg, setPassMsg] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  const fetchProfile = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get("/auth/profile");
      if (res.data?.success && res.data?.data) {
        const u: MyProfileData = res.data.data;
        setProfile(u);
        setProfileForm({
          name: u.name || "",
          username: u.username || "",
          email: u.email || "",
          phone: u.employee?.phone || "",
          address: u.employee?.address || "",
        });
      }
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
    fetchProfile();
  }, [router, fetchProfile]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileMsg(null);
    try {
      const res = await api.put("/auth/profile", profileForm);
      if (res.data?.success && res.data?.data) {
        const updated: MyProfileData = res.data.data;
        setProfile(updated);
        updateAuthUser(updated);
        setProfileMsg({
          type: "ok",
          text: "Profil Anda berhasil disimpan dan disinkronkan!",
        });
      }
    } catch (err: any) {
      setProfileMsg({
        type: "err",
        text: err.response?.data?.message || "Gagal memperbarui profil.",
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPassMsg(null);

    if (passForm.new_password.length < 6) {
      setPassMsg({
        type: "err",
        text: "Password baru minimal 6 karakter.",
      });
      return;
    }
    if (passForm.new_password !== passForm.confirm_password) {
      setPassMsg({
        type: "err",
        text: "Konfirmasi password baru tidak cocok. Harap periksa kembali.",
      });
      return;
    }

    setSavingPass(true);
    try {
      const res = await api.put("/auth/password", {
        current_password: passForm.current_password,
        new_password: passForm.new_password,
      });
      if (res.data?.success) {
        setPassForm({
          current_password: "",
          new_password: "",
          confirm_password: "",
        });
        setPassMsg({
          type: "ok",
          text: "Password akun Anda berhasil diperbarui menggunakan enkripsi Argon2id!",
        });
      }
    } catch (err: any) {
      setPassMsg({
        type: "err",
        text: err.response?.data?.message || "Gagal mengganti password.",
      });
    } finally {
      setSavingPass(false);
    }
  };

  if (!mounted) return null;

  const isOwner = profile?.role?.name === "OWNER";
  const inputCls =
    "w-full px-3.5 py-2.5 bg-[var(--bg-sunken)] border border-[var(--border)] rounded-lg text-xs text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-none focus:ring-1 focus:ring-amber-500";
  const labelCls =
    "block text-xs font-semibold text-[var(--text-secondary)] mb-1.5";

  return (
    <div className="min-h-screen bg-[var(--bg-base)] text-[var(--text-primary)] flex transition-colors duration-200">
      <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <Navbar onToggleSidebar={() => setSidebarOpen(!sidebarOpen)} />

        <main className="flex-1 p-4 lg:p-8 max-w-4xl w-full mx-auto space-y-6">
          <header>
            <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)] flex items-center gap-2">
              <UserCircle2 className="w-6 h-6 text-amber-500" />
              <span>Profil Saya & Keamanan Akun</span>
            </h1>
            <p className="text-xs text-[var(--text-secondary)] mt-1">
              Kelola informasi identitas pribadi Anda dan perbarui password login secara berkala.
            </p>
          </header>

          {loading ? (
            <div className="p-16 flex flex-col items-center justify-center gap-2 text-[var(--text-muted)]">
              <Loader2 className="w-6 h-6 animate-spin text-amber-500" />
              <span className="text-xs">Memuat profil akun Anda...</span>
            </div>
          ) : (
            <>
              {/* Kartu Ringkasan Status & Jabatan (Read-Only dari Manajemen) */}
              <section className="p-5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <div className="w-12 h-12 rounded-full bg-amber-500/15 text-amber-500 border border-amber-500/30 flex items-center justify-center text-lg font-bold shrink-0">
                    {(profile?.name || "U").charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-base font-bold text-[var(--text-primary)]">
                        {profile?.name}
                      </h2>
                      <span className="px-2.5 py-0.5 rounded text-[11px] font-bold bg-amber-500/15 text-amber-500 border border-amber-500/30">
                        {profile?.role?.name || "EMPLOYEE"}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                      Username Login: <strong>@{profile?.username}</strong>
                      {profile?.employee?.employee_code && !isOwner
                        ? ` • Kode Staf: ${profile.employee.employee_code}`
                        : ""}
                    </p>
                  </div>
                </div>

                {isOwner ? (
                  <div className="px-3.5 py-2 rounded-lg bg-amber-500/5 border border-amber-500/20 flex items-center gap-2 text-xs text-amber-500 font-semibold">
                    <Crown className="w-4 h-4 shrink-0" />
                    <span>Hak Akses Penuh Pemilik Bisnis</span>
                  </div>
                ) : (
                  <div className="px-4 py-2.5 rounded-lg bg-[var(--bg-sunken)] border border-[var(--border)] text-xs space-y-1">
                    <div className="flex items-center gap-1.5 text-[var(--text-secondary)]">
                      <Briefcase className="w-3.5 h-3.5 text-amber-500" />
                      <span>
                        Bagian:{" "}
                        <strong className="text-[var(--text-primary)]">
                          {profile?.employee?.position || "Staf Operasional"}
                        </strong>
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 text-[var(--text-secondary)]">
                      <Wallet className="w-3.5 h-3.5 text-emerald-500" />
                      <span>
                        Skema {salaryLabel(profile?.employee?.salary_type)}:{" "}
                        <strong className="text-[var(--text-primary)] tabular-nums">
                          {formatRupiah(profile?.employee?.base_salary || 0)}{" "}
                          {salarySuffix(profile?.employee?.salary_type)}
                        </strong>
                      </span>
                    </div>
                  </div>
                )}
              </section>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
                {/* FORM 1: EDIT PROFIL PRIBADI */}
                <form
                  onSubmit={handleSaveProfile}
                  className="p-6 rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] space-y-4"
                >
                  <div className="border-b border-[var(--border)] pb-3">
                    <h2 className="text-sm font-bold text-[var(--text-primary)] flex items-center gap-2">
                      <UserCircle2 className="w-4 h-4 text-amber-500" />
                      <span>Informasi Profil Pribadi</span>
                    </h2>
                    <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                      Perbarui nama tampilan, username, email, dan kontak Anda.
                    </p>
                  </div>

                  {profileMsg && (
                    <div
                      className={`p-3 rounded-lg border text-xs font-semibold flex items-center gap-2 ${
                        profileMsg.type === "ok"
                          ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-500"
                          : "bg-rose-500/10 border-rose-500/20 text-rose-500"
                      }`}
                    >
                      {profileMsg.type === "ok" ? (
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                      ) : (
                        <AlertCircle className="w-4 h-4 shrink-0" />
                      )}
                      <span>{profileMsg.text}</span>
                    </div>
                  )}

                  <div>
                    <label className={labelCls}>Nama Lengkap *</label>
                    <input
                      type="text"
                      required
                      value={profileForm.name}
                      onChange={(e) =>
                        setProfileForm({ ...profileForm, name: e.target.value })
                      }
                      className={inputCls}
                    />
                  </div>

                  <div>
                    <label className={labelCls}>Username Login *</label>
                    <input
                      type="text"
                      required
                      minLength={3}
                      value={profileForm.username}
                      onChange={(e) =>
                        setProfileForm({
                          ...profileForm,
                          username: e.target.value,
                        })
                      }
                      className={inputCls}
                    />
                  </div>

                  <div>
                    <label className={labelCls}>Alamat Email</label>
                    <input
                      type="email"
                      value={profileForm.email}
                      onChange={(e) =>
                        setProfileForm({
                          ...profileForm,
                          email: e.target.value,
                        })
                      }
                      placeholder="nama@perusahaan.com"
                      className={inputCls}
                    />
                  </div>

                  {!isOwner && (
                    <>
                      <div>
                        <label className={labelCls}>No. HP / WhatsApp Aktif</label>
                        <input
                          type="text"
                          value={profileForm.phone}
                          onChange={(e) =>
                            setProfileForm({
                              ...profileForm,
                              phone: e.target.value,
                            })
                          }
                          placeholder="0812-xxxx-xxxx"
                          className={`${inputCls} tabular-nums`}
                        />
                      </div>

                      <div>
                        <label className={labelCls}>Alamat Tempat Tinggal</label>
                        <textarea
                          rows={2}
                          value={profileForm.address}
                          onChange={(e) =>
                            setProfileForm({
                              ...profileForm,
                              address: e.target.value,
                            })
                          }
                          placeholder="Alamat tempat tinggal saat ini..."
                          className={`${inputCls} resize-none`}
                        />
                      </div>
                    </>
                  )}

                  <div className="pt-2 flex justify-end">
                    <button
                      type="submit"
                      disabled={savingProfile}
                      className="px-4 py-2.5 rounded-lg text-xs font-semibold bg-amber-500 text-black hover:bg-amber-400 disabled:opacity-50 flex items-center gap-2 transition-colors"
                    >
                      {savingProfile ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Save className="w-4 h-4" />
                      )}
                      <span>Simpan Profil</span>
                    </button>
                  </div>
                </form>

                {/* FORM 2: GANTI PASSWORD KEAMANAN */}
                <form
                  onSubmit={handleChangePassword}
                  className="p-6 rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] space-y-4"
                >
                  <div className="border-b border-[var(--border)] pb-3">
                    <h2 className="text-sm font-bold text-[var(--text-primary)] flex items-center gap-2">
                      <Lock className="w-4 h-4 text-amber-500" />
                      <span>Ubah Password Keamanan</span>
                    </h2>
                    <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                      Wajib memasukkan password lama Anda sebelum menetapkan password baru.
                    </p>
                  </div>

                  {passMsg && (
                    <div
                      className={`p-3 rounded-lg border text-xs font-semibold flex items-center gap-2 ${
                        passMsg.type === "ok"
                          ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-500"
                          : "bg-rose-500/10 border-rose-500/20 text-rose-500"
                      }`}
                    >
                      {passMsg.type === "ok" ? (
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                      ) : (
                        <AlertCircle className="w-4 h-4 shrink-0" />
                      )}
                      <span>{passMsg.text}</span>
                    </div>
                  )}

                  <div>
                    <label className={labelCls}>Password Saat Ini *</label>
                    <div className="relative">
                      <input
                        type={showCurrent ? "text" : "password"}
                        required
                        autoComplete="current-password"
                        value={passForm.current_password}
                        onChange={(e) =>
                          setPassForm({
                            ...passForm,
                            current_password: e.target.value,
                          })
                        }
                        placeholder="Masukkan password Anda saat ini"
                        className={`${inputCls} pr-10`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowCurrent(!showCurrent)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      >
                        {showCurrent ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className={labelCls}>
                      Password Baru * <span className="font-normal text-[var(--text-muted)]">(Min. 6 karakter)</span>
                    </label>
                    <div className="relative">
                      <input
                        type={showNew ? "text" : "password"}
                        required
                        minLength={6}
                        autoComplete="new-password"
                        value={passForm.new_password}
                        onChange={(e) =>
                          setPassForm({
                            ...passForm,
                            new_password: e.target.value,
                          })
                        }
                        placeholder="Minimal 6 karakter"
                        className={`${inputCls} pr-10`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowNew(!showNew)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      >
                        {showNew ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className={labelCls}>Ulangi Password Baru *</label>
                    <input
                      type={showNew ? "text" : "password"}
                      required
                      minLength={6}
                      autoComplete="new-password"
                      value={passForm.confirm_password}
                      onChange={(e) =>
                        setPassForm({
                          ...passForm,
                          confirm_password: e.target.value,
                        })
                      }
                      placeholder="Ketik ulang password baru"
                      className={inputCls}
                    />
                  </div>

                  <div className="p-3 rounded-lg bg-[var(--bg-sunken)] border border-[var(--border)] flex items-start gap-2 text-[11px] text-[var(--text-secondary)]">
                    <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                    <span>
                      Password Anda dienkripsi satu arah menggunakan algoritma <strong>Argon2id</strong> sehingga tidak pernah tersimpan dalam bentuk teks biasa di database.
                    </span>
                  </div>

                  <div className="pt-2 flex justify-end">
                    <button
                      type="submit"
                      disabled={savingPass}
                      className="px-4 py-2.5 rounded-lg text-xs font-semibold bg-amber-500 text-black hover:bg-amber-400 disabled:opacity-50 flex items-center gap-2 transition-colors"
                    >
                      {savingPass ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Lock className="w-4 h-4" />
                      )}
                      <span>Perbarui Password</span>
                    </button>
                  </div>
                </form>
              </div>
            </>
          )}
        </main>
      </div>
    </div>
  );
}
