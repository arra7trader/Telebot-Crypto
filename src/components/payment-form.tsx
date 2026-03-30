"use client";

import { useState } from "react";
import { DEFAULT_PLAN, getAdminTelegramUsername } from "@/lib/config";

export function PaymentForm() {
  const [telegramUsername, setTelegramUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [status, setStatus] = useState<"idle" | "saving" | "success" | "error">("idle");

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus("saving");
    setMessage(null);

    try {
      const response = await fetch("/api/public/payment-confirmation", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          telegramUsername,
          displayName,
          planCode: DEFAULT_PLAN.code,
          durationCode: DEFAULT_PLAN.durationCode
        })
      });

      const data = (await response.json()) as { ok?: boolean; message?: string };
      if (!response.ok || !data.ok) {
        setStatus("error");
        setMessage(data.message || "Gagal menyimpan konfirmasi pembayaran.");
        return;
      }

      const text = [
        "Halo Admin, saya sudah transfer untuk Crypto Telegram Desk.",
        "",
        `Username Telegram: @${telegramUsername.replace(/^@+/, "")}`,
        `Nama: ${displayName || "-"}`,
        `Paket: ${DEFAULT_PLAN.name} (${DEFAULT_PLAN.durationLabel})`,
        `Nominal: ${DEFAULT_PLAN.priceDisplay}`,
        "",
        "Mohon approve akses bot saya. Bukti transfer akan saya lampirkan."
      ].join("\n");

      window.open(`https://t.me/${getAdminTelegramUsername()}?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
      setStatus("success");
      setMessage("Konfirmasi tersimpan. Telegram admin sudah dibuka agar Anda bisa kirim bukti transfer.");
    } catch {
      setStatus("error");
      setMessage("Network error saat menyimpan konfirmasi.");
    }
  }

  return (
    <form onSubmit={handleSubmit} className="card p-6 md:p-8 space-y-5">
      <div>
        <p className="chip">Manual QRIS</p>
        <h2 className="mt-4 text-2xl font-semibold">Aktivasi Desk</h2>
        <p className="muted mt-2 text-sm">
          Isi username Telegram yang benar. Username ini akan menjadi identitas utama untuk approval dan akses bot.
        </p>
      </div>

      <div className="grid gap-4">
        <div>
          <label className="mb-2 block text-sm muted">Username Telegram</label>
          <input
            value={telegramUsername}
            onChange={(event) => setTelegramUsername(event.target.value)}
            placeholder="@username_telegram"
            required
          />
        </div>

        <div>
          <label className="mb-2 block text-sm muted">Nama tampilan</label>
          <input
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
            placeholder="Nama Anda"
          />
        </div>
      </div>

      <div className="rounded-2xl border border-white/10 bg-black/10 p-4">
        <p className="text-sm muted">Paket</p>
        <div className="mt-2 flex items-end justify-between gap-4">
          <div>
            <div className="text-lg font-semibold">{DEFAULT_PLAN.name}</div>
            <div className="muted text-sm">{DEFAULT_PLAN.durationLabel}</div>
          </div>
          <div className="text-right">
            <div className="text-2xl font-semibold">{DEFAULT_PLAN.priceDisplay}</div>
            <div className="muted text-sm">aktif {DEFAULT_PLAN.days} hari</div>
          </div>
        </div>
      </div>

      <button className="button-primary w-full" type="submit" disabled={status === "saving"}>
        {status === "saving" ? "Menyimpan..." : "Simpan & Buka Telegram Admin"}
      </button>

      {message ? (
        <div className={`rounded-2xl border p-4 text-sm ${status === "success" ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-200" : "border-rose-500/30 bg-rose-500/10 text-rose-200"}`}>
          {message}
        </div>
      ) : null}
    </form>
  );
}
