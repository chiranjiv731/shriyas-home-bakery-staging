export function AdminNavigation({ active }: { active: "orders" | "inquiries" }) {
  return <nav className="admin-nav" aria-label="Admin sections">
    <a href="/admin?view=orders" aria-current={active === "orders" ? "page" : undefined}>Orders</a>
    <a href="/admin?view=inquiries" aria-current={active === "inquiries" ? "page" : undefined}>Custom Cake Inquiries</a>
  </nav>
}
