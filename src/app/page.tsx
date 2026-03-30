import Link from "next/link";
import { APP_NAME, APP_TAGLINE } from "@/lib/config";

export default function HomePage() {
  return (
    <main className="shell py-10 md:py-16">
      <section className="grid gap-8 lg:grid-cols-[1.1fr,0.9fr] lg:items-center">
        <div className="space-y-6">
          <div className="chip">Standalone Crypto Desk</div>
          <h1 className="max-w-3xl text-5xl font-semibold leading-tight md:text-7xl">
            {APP_NAME}
          </h1>
          <p className="max-w-2xl text-lg leading-8 muted">
            {APP_TAGLINE} Futures desk memberi setup LONG/SHORT yang siap dieksekusi. Spot desk memberi konteks market yang lebih tenang untuk observasi dan pengambilan keputusan.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link className="button-primary" href="/payment">
              Aktivasi Sekarang
            </Link>
            <Link className="button-secondary" href="/pricing">
              Lihat Paket
            </Link>
          </div>
        </div>

        <div className="card p-6 md:p-8">
          <div className="grid gap-4">
            <div className="rounded-3xl border border-emerald-500/25 bg-emerald-500/10 p-5">
              <p className="text-sm uppercase tracking-[0.2em] text-emerald-200">Futures Desk</p>
              <h2 className="mt-3 text-2xl font-semibold">Execution-ready</h2>
              <p className="mt-2 muted">
                LONG/SHORT, NOW/LIMIT, entry, stop loss, TP1, confidence, invalidation note, dan sizing sesuai modal Anda.
              </p>
            </div>
            <div className="rounded-3xl border border-amber-500/25 bg-amber-500/10 p-5">
              <p className="text-sm uppercase tracking-[0.2em] text-amber-200">Spot Desk</p>
              <h2 className="mt-3 text-2xl font-semibold">Context-only</h2>
              <p className="mt-2 muted">
                Market bias, momentum, support/resistance, watch zone, dan thesis singkat tanpa memaksa format entry/TP/SL.
              </p>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
