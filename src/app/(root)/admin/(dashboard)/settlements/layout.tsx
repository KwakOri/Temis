import SalesManagement from "@/components/admin/SalesManagement";

export default function SettlementsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <SalesManagement section="settlements">{children}</SalesManagement>;
}
