import { useState, useEffect } from 'react'
import { Outlet, NavLink, useNavigate } from 'react-router-dom'
import { Database, BookOpen, LogOut, Menu } from 'lucide-react'
import { api, setToken, type ResourceInfo } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export default function Layout() {
  const nav = useNavigate()
  const [resources, setResources] = useState<Record<string, ResourceInfo>>({})
  const [adminEmail, setAdminEmail] = useState('')
  const [sidebarOpen, setSidebarOpen] = useState(false)

  useEffect(() => {
    api.docs().then(r => setResources(r.resources)).catch(() => {})
    api.me().then(r => setAdminEmail(r.admin?.email || '')).catch(() => {})
  }, [])

  function logout() {
    setToken(null)
    nav('/login')
  }

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    cn(
      'flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors',
      isActive ? 'bg-primary text-primary-foreground' : 'hover:bg-accent',
    )

  return (
    <div className="flex min-h-screen">
      {/* 侧边栏 */}
      <aside className={cn(
        'fixed inset-y-0 left-0 z-40 w-60 flex-col border-r bg-card transition-transform md:static md:flex',
        sidebarOpen ? 'flex translate-x-0' : 'hidden -translate-x-full md:flex md:translate-x-0',
      )}>
        <div className="flex h-14 items-center gap-2 border-b px-4">
          <Database className="h-5 w-5" />
          <span className="font-semibold">基础数据中心</span>
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto p-2">
          {Object.entries(resources).map(([key, info]) => (
            <NavLink key={key} to={`/${key}`} className={linkClass} onClick={() => setSidebarOpen(false)}>
              {info.label}
            </NavLink>
          ))}
          <div className="my-2 border-t" />
          <NavLink to="/docs" className={linkClass} onClick={() => setSidebarOpen(false)}>
            <BookOpen className="h-4 w-4" />
            API 文档
          </NavLink>
        </nav>
        <div className="border-t p-3">
          <div className="mb-2 truncate text-xs text-muted-foreground">{adminEmail}</div>
          <Button variant="outline" size="sm" className="w-full" onClick={logout}>
            <LogOut className="mr-1 h-4 w-4" />
            退出
          </Button>
        </div>
      </aside>

      {/* 主内容 */}
      <div className="flex flex-1 flex-col">
        <header className="flex h-14 items-center gap-3 border-b px-4 md:hidden">
          <Button variant="ghost" size="icon" onClick={() => setSidebarOpen(!sidebarOpen)}>
            <Menu className="h-5 w-5" />
          </Button>
          <span className="font-semibold">基础数据中心</span>
        </header>
        <main className="flex-1 overflow-y-auto p-4 md:p-6">
          <Outlet />
        </main>
      </div>

      {/* 移动端遮罩 */}
      {sidebarOpen && <div className="fixed inset-0 z-30 bg-black/50 md:hidden" onClick={() => setSidebarOpen(false)} />}
    </div>
  )
}
