export function AdminNavigation({ active }: { active: "orders" | "inquiries" | "menu" | "payments" }) {
  return <nav className="admin-nav" aria-label="Admin sections">
    <a href="/admin?view=orders" aria-current={active === "orders" ? "page" : undefined}>Orders</a>
    <a href="/admin?view=inquiries" aria-current={active === "inquiries" ? "page" : undefined}>Custom Cake Inquiries</a>
    <a href="/admin?view=menu" aria-current={active === "menu" ? "page" : undefined}>Menu Management</a>
    <a href="/admin?view=payments" aria-current={active === "payments" ? "page" : undefined}>Payments</a>
  </nav>
}
