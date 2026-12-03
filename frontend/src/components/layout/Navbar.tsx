"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Menu, LogOut, Sun, Moon, Store, UserCircle2 } from "lucide-react";
import { clearAuthSession, getUser, AuthUser } from "@/lib/auth";
import { useTheme } from "next-themes";
import api from "@/lib/api";

interface NavbarProps {
  onToggleSidebar: () => void;
}

export default function Navbar({ onToggleSidebar }: NavbarProps) {
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [storeName, setStoreName] = useState("");

  const loadStoreName = useCallback(async () => {
    try {
      const res = await api.get("/settings");
      if (res.data?.success && res.data?.data?.store_name) {
        setStoreName(res.data.data.store_name);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    setMounted(true);
    setUser(getUser());
    loadStoreName();

    const handleSettings = () => loadStoreName();
    const handleUser = () => setUser(getUser());

    window.addEventListener("settings-updated", handleSettings);
    window.addEventListener("user-updated", handleUser);
    return () => {
      window.removeEventListener("settings-updated", handleSettings);
      window.removeEventListener("user-updated", handleUser);
    };
  }, [loadStoreName]);

  const handleLogout = () => {
    clearAuthSession();
    router.push("/login");
  };

  const roleName = user?.role?.name || "EMPLOYEE";

  return (
    <header className="h-16 bg-[var(--bg-surface)] border-b border-[var(--border)] sticky top-0 z-30 flex items-center justify-between px-4 lg:px-8 transition-colors duration-200">
      {/* Sisi Kiri: Tombol Menu Mobile & Identitas Aktif Toko */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          onClick={onToggleSidebar}
          aria-label="Buka menu navigasi"
          className="p-2 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-sunken)] lg:hidden transition-colors"
        >
          <Menu className="w-5 h-5" aria-hidden="true" />
        </button>
        {storeName && (
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)] truncate">
            <Store className="w-3.5 h-3.5 text-amber-500 shrink-0" />
            <span className="truncate">{storeName}</span>
          </div>
        )}
      </div>

      {/* Sisi Kanan: Tema, Pintasan Profil Akun & Tombol Keluar */}
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        {mounted && (
          <button
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            className="p-2 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-sunken)] border border-transparent hover:border-[var(--border)] transition-colors shrink-0"
            title="Ubah Tema Warna"
            aria-label="Ubah tema warna"
          >
            {theme === "dark" ? (
              <Sun className="w-4 h-4 text-amber-400" aria-hidden="true" />
            ) : (
              <Moon className="w-4 h-4 text-slate-700" aria-hidden="true" />
            )}
          </button>
        )}

        {/* Klik Nama / Badge Akun untuk Membuka Pengaturan Profil & Ganti Password */}
        <Link
          href="/profile"
          title="Pengaturan Profil & Ganti Password Saya"
          className="flex items-center gap-2 px-2.5 sm:px-3 py-1.5 rounded-lg bg-[var(--bg-sunken)] border border-[var(--border)] hover:border-amber-500/40 transition-colors min-w-0"
        >
          <UserCircle2 className="w-4 h-4 text-amber-500 shrink-0" />
          <span className="text-xs font-semibold text-[var(--text-primary)] max-w-[100px] sm:max-w-[180px] truncate">
            {mounted ? user?.name || "Profil Saya" : "Profil Saya"}
          </span>
          <span className="px-2 py-0.5 rounded text-[11px] font-semibold tracking-wide uppercase bg-[var(--bg-surface)] text-amber-500 border border-[var(--border)] shrink-0">
            {mounted ? roleName : "..."}
          </span>
        </Link>

        <button
          onClick={handleLogout}
          className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold text-rose-500 bg-rose-500/10 border border-rose-500/20 hover:bg-rose-500/20 transition-colors shrink-0"
        >
          <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">Keluar</span>
        </button>
      </div>
    </header>
  );
}
