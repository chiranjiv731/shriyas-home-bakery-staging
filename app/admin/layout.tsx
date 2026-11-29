import './admin.css'
import { AdminAuthProvider } from '@/components/admin/admin-auth-provider'

export default function AdminLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <AdminAuthProvider><div className="admin-root">{children}</div></AdminAuthProvider>
}
