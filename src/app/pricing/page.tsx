import Link from "next/link";
import { DEFAULT_PLAN } from "@/lib/config";

export default function PricingPage() {
  return (
    <main className="shell py-10 md:py-16">
      <div className="mb-8">
        <div className="chip">Pricing</div>
        <h1 className="mt-4 text-4xl font-semibold md:text-6xl">Paket Aktivasi</h1>
        <p className="mt-3 max-w-2xl muted">
          V1 memakai satu paket bulanan yang mengaktifkan akses Telegram bot, futures desk, spot desk, dan admin approval workflow.
        </p>
      </div>

      <div className="card max-w-3xl p-8">
        <div className="grid gap-6 md:grid-cols-[1fr,auto] md:items-end">
          <div>
            <p className="chip">30 Hari</p>
            <h2 className="mt-4 text-3xl font-semibold">{DEFAULT_PLAN.name}</h2>
            <p className="mt-3 muted">
              Futures execution-ready, spot market context, live status tracking, dan approval berbasis username Telegram.
            </p>
          </div>
          <div className="text-left md:text-right">
            <p className="text-4xl font-semibold">{DEFAULT_PLAN.priceDisplay}</p>
            <p className="muted">aktif {DEFAULT_PLAN.days} hari</p>
          </div>
        </div>

        <div className="mt-8 flex flex-wrap gap-3">
          <Link className="button-primary" href="/payment">
            Lanjut Pembayaran
          </Link>
          <Link className="button-secondary" href="/">
            Kembali
          </Link>
        </div>
      </div>
    </main>
  );
}
