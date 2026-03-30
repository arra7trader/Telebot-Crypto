"use client";

import { useState } from "react";

export default function AdminLoginPage() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setMessage(null);

    try {
      const response = await fetch("/api/admin/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ username, password })
      });
      const data = (await response.json()) as { ok?: boolean; message?: string };
      if (!response.ok || !data.ok) {
        setMessage(data.message || "Login gagal.");
        return;
      }
      window.location.href = "/admin";
    } catch {
      setMessage("Network error saat login admin.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="shell py-16">
      <div className="mx-auto max-w-lg card p-8">
        <div className="chip">Admin Login</div>
        <h1 className="mt-4 text-4xl font-semibold">Masuk ke Dashboard</h1>
        <p className="mt-3 muted text-sm">
          Gunakan kredensial admin dari environment variables.
        </p>

        <form className="mt-8 space-y-4" onSubmit={handleSubmit}>
          <div>
            <label className="mb-2 block text-sm muted">Username</label>
            <input value={username} onChange={(event) => setUsername(event.target.value)} required />
          </div>
          <div>
            <label className="mb-2 block text-sm muted">Password</label>
            <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} required />
          </div>

          <button className="button-primary w-full" type="submit" disabled={saving}>
            {saving ? "Memproses..." : "Login"}
          </button>
        </form>

        {message ? (
          <div className="mt-4 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-200">
            {message}
          </div>
        ) : null}
      </div>
    </main>
  );
}
