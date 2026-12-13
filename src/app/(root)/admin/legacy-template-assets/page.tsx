import AdminDashboardShell from "@/components/admin/AdminDashboardShell";
import ProtectedRoute from "@/components/auth/ProtectedRoute";
import StudioTemplateManagement from "@/components/admin/StudioTemplateManagement";
export const dynamic = "force-dynamic";

export default function Page() {
  return (
    <ProtectedRoute>
      <AdminDashboardShell>
        <StudioTemplateManagement initialSection="assets" />
      </AdminDashboardShell>
    </ProtectedRoute>
  );
}
