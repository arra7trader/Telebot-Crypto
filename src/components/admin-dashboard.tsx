"use client";

import { useState } from "react";
import { PaymentConfirmation, TelegramMembership } from "@/lib/types";

interface AdminDashboardProps {
  initialMemberships: TelegramMembership[];
  initialPayments: PaymentConfirmation[];
}

interface DashboardState {
  memberships: TelegramMembership[];
  payments: PaymentConfirmation[];
}

export function AdminDashboard({ initialMemberships, initialPayments }: AdminDashboardProps) {
  const [state, setState] = useState<DashboardState>({
    memberships: initialMemberships,
    payments: initialPayments
  });
  const [days, setDays] = useState(30);
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function refreshDashboard() {
    const response = await fetch("/api/admin/dashboard", { cache: "no-store" });
    if (!response.ok) return;
    const data = (await response.json()) as DashboardState;
    setState(data);
  }

  async function runAction(action: string, telegramUsername: string) {
    setSaving(true);
    setMessage(null);
    try {
      const response = await fetch("/api/admin/membership-action", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ action, telegramUsername, days })
      });
      const data = (await response.json()) as { ok?: boolean; message?: string };
      setMessage(data.message || (response.ok ? "Aksi selesai." : "Aksi gagal."));
      await refreshDashboard();
    } catch {
      setMessage("Network error saat menjalankan aksi admin.");
    } finally {
      setSaving(false);
    }
  }

  async function logout() {
    await fetch("/api/admin/logout", { method: "POST" });
    window.location.href = "/admin/login";
  }

  const pendingPayments = state.payments.filter((item) => item.status === "submitted");

  return (
    <div className="grid gap-6 xl:grid-cols-[1.1fr,1.4fr]">
      <div className="card p-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="chip">Admin Desk</div>
            <h2 className="mt-4 text-2xl font-semibold">Approval Control</h2>
          </div>
          <button className="button-secondary" type="button" onClick={logout}>
            Logout
          </button>
        </div>

        <div className="mt-6">
          <label className="mb-2 block text-sm muted">Durasi aksi default (hari)</label>
          <input type="number" min={1} max={365} value={days} onChange={(event) => setDays(Number(event.target.value) || 30)} />
        </div>

        {message ? (
          <div className="mt-4 rounded-2xl border border-cyan-500/30 bg-cyan-500/10 p-4 text-sm text-cyan-100">
            {message}
          </div>
        ) : null}

        <div className="mt-8 space-y-4">
          <h3 className="text-lg font-semibold">Pending Payment</h3>
          {pendingPayments.length === 0 ? (
            <p className="muted text-sm">Belum ada konfirmasi pembayaran yang menunggu approval.</p>
          ) : (
            pendingPayments.map((item) => (
              <div key={item.id} className="rounded-2xl border border-white/10 bg-black/10 p-4">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="font-semibold">@{item.telegramUsername}</p>
                    <p className="muted text-sm">{item.displayName || "-"}</p>
                    <p className="muted text-sm">{item.planCode} · {item.durationCode}</p>
                  </div>
                  <div className="text-right text-sm">
                    <p>{new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(item.amountIdr)}</p>
                    <p className="muted">{item.submittedAt || "-"}</p>
                  </div>
                </div>
                <div className="mt-4 grid gap-3 sm:grid-cols-3">
                  <button className="button-secondary" type="button" disabled={saving} onClick={() => void runAction("invite", item.telegramUsername)}>
                    Pending
                  </button>
                  <button className="button-primary" type="button" disabled={saving} onClick={() => void runAction("activate", item.telegramUsername)}>
                    Activate
                  </button>
                  <button className="button-secondary" type="button" disabled={saving} onClick={() => void runAction("revoke", item.telegramUsername)}>
                    Reject
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      <div className="card p-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="chip">Membership</div>
            <h2 className="mt-4 text-2xl font-semibold">Live Member Table</h2>
          </div>
          <button className="button-secondary" type="button" onClick={() => void refreshDashboard()}>
            Refresh
          </button>
        </div>

        <div className="mt-6 space-y-4">
          {state.memberships.length === 0 ? (
            <p className="muted text-sm">Belum ada membership yang tersimpan.</p>
          ) : (
            state.memberships.map((item) => (
              <div key={item.id} className="rounded-2xl border border-white/10 bg-black/10 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold">@{item.telegramUsername}</p>
                    <p className="muted text-sm">{item.displayName || "-"}</p>
                    <p className="muted text-sm">Chat ID: {item.telegramChatId || "belum terhubung"}</p>
                  </div>
                  <div className="text-right text-sm">
                    <p className="font-semibold">{item.status.toUpperCase()}</p>
                    <p className="muted">{item.expiresAt || "-"}</p>
                  </div>
                </div>

                <div className="mt-4 grid gap-3 sm:grid-cols-4">
                  <button className="button-primary" type="button" disabled={saving} onClick={() => void runAction("activate", item.telegramUsername)}>
                    Activate
                  </button>
                  <button className="button-secondary" type="button" disabled={saving} onClick={() => void runAction("extend", item.telegramUsername)}>
                    Extend
                  </button>
                  <button className="button-secondary" type="button" disabled={saving} onClick={() => void runAction("revoke", item.telegramUsername)}>
                    Revoke
                  </button>
                  <button className="button-secondary" type="button" disabled={saving} onClick={() => void runAction("delete", item.telegramUsername)}>
                    Delete
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
