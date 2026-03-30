import { redirect } from "next/navigation";
import { AdminDashboard } from "@/components/admin-dashboard";
import { initDatabase, listMemberships, listPaymentConfirmations, syncExpiredMemberships } from "@/lib/db";
import { requireAdminSession } from "@/lib/admin-auth";

export default async function AdminPage() {
  const isAdmin = await requireAdminSession();
  if (!isAdmin) {
    redirect("/admin/login");
  }

  await initDatabase();
  await syncExpiredMemberships();
  const [memberships, payments] = await Promise.all([listMemberships(), listPaymentConfirmations()]);

  return (
    <main className="shell py-10 md:py-16">
      <div className="mb-8">
        <div className="chip">Admin</div>
        <h1 className="mt-4 text-4xl font-semibold md:text-6xl">Crypto Desk Control</h1>
      </div>
      <AdminDashboard initialMemberships={memberships} initialPayments={payments} />
    </main>
  );
}
