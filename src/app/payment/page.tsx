import Link from "next/link";
import { DEFAULT_PLAN } from "@/lib/config";
import { PaymentForm } from "@/components/payment-form";

export default function PaymentPage() {
  return (
    <main className="shell py-10 md:py-16">
      <div className="grid gap-6 lg:grid-cols-[0.9fr,1.1fr]">
        <div className="card p-6 md:p-8">
          <div className="chip">Pembayaran</div>
          <h1 className="mt-4 text-4xl font-semibold">Manual QRIS + Approval Admin</h1>
          <p className="mt-3 muted">
            Setelah isi form, sistem akan menyimpan konfirmasi lokal lalu membuka Telegram admin agar Anda bisa kirim bukti transfer manual.
          </p>

          <div className="mt-8 rounded-3xl border border-white/10 bg-black/10 p-5">
            <p className="muted text-sm">Checklist</p>
            <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm">
              <li>Masukkan username Telegram yang aktif dan benar.</li>
              <li>Transfer sesuai nominal {DEFAULT_PLAN.priceDisplay}.</li>
              <li>Kirim bukti transfer ke admin Telegram.</li>
              <li>Admin approve username Anda.</li>
              <li>Kirim <code>/start</code> ke bot untuk auto-link chat ID.</li>
            </ol>
          </div>

          <div className="mt-6 flex gap-3">
            <Link href="/" className="button-secondary">Home</Link>
            <Link href="/pricing" className="button-secondary">Pricing</Link>
          </div>
        </div>

        <PaymentForm />
      </div>
    </main>
  );
}
