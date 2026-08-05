import { useState, useEffect } from 'react'
import { Outlet, NavLink, useNavigate, useLocation } from 'react-router-dom'
import {
  IconLayoutDashboard, IconBook, IconLogout, IconMenu2, IconX,
  IconFeather, IconRoute, IconWorld, IconBuildingCommunity,
  IconBuildingAirport, IconPlaneInflight, IconPlaneTilt,
  IconCalendarTime, IconUsers, IconCurrencyDollar,
  IconChevronRight, IconDatabase, IconAlertCircle,
} from '@tabler/icons-react'
import { api, setToken } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

/** 可折叠分组 */
function CollapsibleGroup({
  label,
  icon,
  defaultOpen = false,
  activePatterns = [],
  children,
}: {
  label: string
  icon: React.ReactNode
  defaultOpen?: boolean
  activePatterns?: string[]
  children: React.ReactNode
}) {
  const location = useLocation()
  const isActive = activePatterns.some(p => location.pathname.startsWith(p))
  const [open, setOpen] = useState(defaultOpen || isActive)

  useEffect(() => {
    if (isActive) setOpen(true)
  }, [isActive])

  return (
    <>
      <button
        onClick={() => setOpen(o => !o)}
        className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors hover:bg-[#efeee8]"
      >
        {icon}
        <span className="flex-1 text-left">{label}</span>
        <IconChevronRight className={cn('h-4 w-4 shrink-0 text-muted-foreground transition-transform', open && 'rotate-90')} />
      </button>
      {open && <div className="ml-2 space-y-1 border-l pl-2">{children}</div>}
    </>
  )
}

/** 航班数据更新提醒（每年2月、9月） */
function UpdateReminder() {
  const now = new Date()
  const month = now.getMonth() + 1 // 1-12
  const isReminderMonth = month === 2 || month === 9
  if (!isReminderMonth) return null

  return (
    <div className="flex items-center gap-2 border-b bg-amber-50 px-4 py-2 text-sm dark:bg-amber-950/30">
      <IconAlertCircle className="h-4 w-4 shrink-0 text-amber-600" />
      <span className="text-amber-800 dark:text-amber-400">
        航班规划数据更新提醒：当前为航季换季月，请前往
      </span>
      <a
        href="https://pre-flight.cn/"
        target="_blank"
        rel="noopener noreferrer"
        className="font-medium text-amber-600 underline hover:text-amber-700 dark:text-amber-400"
      >
        pre-flight.cn
      </a>
      <span className="text-amber-800 dark:text-amber-400">下载最新飞行计划数据并更新</span>
    </div>
  )
}

export default function Layout() {
  const nav = useNavigate()
  const [adminEmail, setAdminEmail] = useState('')
  const [sidebarOpen, setSidebarOpen] = useState(false)

  useEffect(() => {
    api.me().then(r => setAdminEmail(r.admin?.email || '')).catch(() => {})
  }, [])

  function logout() {
    setToken(null)
    nav('/login')
  }

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    cn(
      'flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors',
      isActive ? 'bg-primary text-primary-foreground' : 'hover:bg-[#efeee8]',
    )

  const groupLabel = 'px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground'

  const navItems = (
    <>
      {/* 产品线管理 */}
      <div className={groupLabel}>产品线管理</div>
      <NavLink to="/sparrow" className={linkClass} onClick={() => setSidebarOpen(false)}>
        <IconFeather className="h-4 w-4 shrink-0" />
        小麻雀
      </NavLink>
      <NavLink to="/flyroutematrix" className={linkClass} onClick={() => setSidebarOpen(false)}>
        <IconRoute className="h-4 w-4 shrink-0" />
        优飞极解
      </NavLink>

      {/* 基础数据库 */}
      <div className={cn(groupLabel, 'mt-4')}>基础数据库</div>
      <CollapsibleGroup label="通用数据" icon={<IconDatabase className="h-4 w-4 shrink-0" />} activePatterns={['/data/countries', '/data/china-cities', '/data/languages', '/data/timezones', '/data/currencies']}>
        <NavLink to="/data/countries" className={linkClass} onClick={() => setSidebarOpen(false)}>
          <IconWorld className="h-4 w-4 shrink-0" />
          国家与地区
        </NavLink>
        <NavLink to="/data/china-cities" className={linkClass} onClick={() => setSidebarOpen(false)}>
          <IconBuildingCommunity className="h-4 w-4 shrink-0" />
          城市数据库
        </NavLink>
        <NavLink to="/data/languages" className={linkClass} onClick={() => setSidebarOpen(false)}>
          <IconBook className="h-4 w-4 shrink-0" />
          语言数据库
        </NavLink>
        <NavLink to="/data/timezones" className={linkClass} onClick={() => setSidebarOpen(false)}>
          <IconCalendarTime className="h-4 w-4 shrink-0" />
          时区数据库
        </NavLink>
        <NavLink to="/data/currencies" className={linkClass} onClick={() => setSidebarOpen(false)}>
          <IconCurrencyDollar className="h-4 w-4 shrink-0" />
          货币数据库
        </NavLink>
      </CollapsibleGroup>
      <CollapsibleGroup label="航空数据" icon={<IconPlaneTilt className="h-4 w-4 shrink-0" />} activePatterns={['/data/airports', '/data/airlines', '/data/planes', '/data/routes', '/data/flight-schedules', '/data/manufacturers']}>
        <NavLink to="/data/airports" className={linkClass} onClick={() => setSidebarOpen(false)}>
          <IconBuildingAirport className="h-4 w-4 shrink-0" />
          机场数据库
        </NavLink>
        <NavLink to="/data/airlines" className={linkClass} onClick={() => setSidebarOpen(false)}>
          <IconPlaneInflight className="h-4 w-4 shrink-0" />
          航司数据库
        </NavLink>
        <NavLink to="/data/planes" className={linkClass} onClick={() => setSidebarOpen(false)}>
          <IconPlaneTilt className="h-4 w-4 shrink-0" />
          机型数据库
        </NavLink>
        <NavLink to="/data/manufacturers" className={linkClass} onClick={() => setSidebarOpen(false)}>
          <IconBuildingCommunity className="h-4 w-4 shrink-0" />
          飞机制造商
        </NavLink>
        <NavLink to="/data/routes" className={linkClass} onClick={() => setSidebarOpen(false)}>
          <IconRoute className="h-4 w-4 shrink-0" />
          历史航线
        </NavLink>
        <NavLink to="/data/flight-schedules" className={linkClass} onClick={() => setSidebarOpen(false)}>
          <IconCalendarTime className="h-4 w-4 shrink-0" />
          航班规划数据库
        </NavLink>
      </CollapsibleGroup>

      {/* 通用管理 */}
      <div className={cn(groupLabel, 'mt-4')}>通用管理</div>
      <NavLink to="/users" className={linkClass} onClick={() => setSidebarOpen(false)}>
        <IconUsers className="h-4 w-4 shrink-0" />
        用户管理
      </NavLink>
      <NavLink to="/docs" className={linkClass} onClick={() => setSidebarOpen(false)}>
        <IconBook className="h-4 w-4 shrink-0" />
        API 文档
      </NavLink>
    </>
  )

  const footer = (
    <div className="shrink-0 border-t p-3">
      <div className="mb-2 truncate text-xs text-muted-foreground">{adminEmail}</div>
      <Button variant="outline" size="sm" className="w-full" onClick={logout}>
        <IconLogout className="mr-1 h-4 w-4" />
        退出
      </Button>
    </div>
  )

  return (
    <div className="flex h-screen overflow-hidden">
      {/* 侧边栏 — 桌面 */}
      <aside className="hidden w-60 shrink-0 flex-col border-r bg-card md:flex">
        <div className="flex h-14 shrink-0 flex-col justify-center gap-0.5 border-b px-4">
          <div className="flex items-center gap-2">
            <IconLayoutDashboard className="h-5 w-5 shrink-0" />
            <span className="font-semibold">综合管理后台</span>
          </div>
          <span className="ml-7 text-[10px] text-muted-foreground">v1.0.1</span>
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto p-2">
          {navItems}
        </nav>
        {footer}
      </aside>

      {/* 侧边栏 — 移动端抽屉 */}
      {sidebarOpen && (
        <>
          <div className="fixed inset-0 z-30 bg-black/50 md:hidden" onClick={() => setSidebarOpen(false)} />
          <aside className="fixed inset-y-0 left-0 z-40 flex w-60 flex-col border-r bg-card md:hidden">
            <div className="flex h-14 shrink-0 items-center justify-between border-b px-4">
              <div className="flex items-center gap-2">
                <IconLayoutDashboard className="h-5 w-5 shrink-0" />
                <span className="font-semibold">综合管理后台</span>
              </div>
              <span className="text-[10px] text-muted-foreground">v1.0.1</span>
              <Button variant="ghost" size="icon" onClick={() => setSidebarOpen(false)}>
                <IconX className="h-5 w-5" />
              </Button>
            </div>
            <nav className="flex-1 space-y-1 overflow-y-auto p-2">
              {navItems}
            </nav>
            {footer}
          </aside>
        </>
      )}

      {/* 主内容 */}
      <div className="flex flex-1 flex-col overflow-hidden">
        <header className="flex h-14 shrink-0 items-center gap-3 border-b px-4 md:hidden">
          <Button variant="ghost" size="icon" onClick={() => setSidebarOpen(true)}>
            <IconMenu2 className="h-5 w-5" />
          </Button>
          <div className="flex flex-col">
            <span className="font-semibold leading-tight">综合管理后台</span>
            <span className="text-[10px] text-muted-foreground">v1.0.1</span>
          </div>
        </header>
        {/* 航班数据更新提醒（每年2月、9月） */}
        <UpdateReminder />
        <main className="flex-1 overflow-y-auto p-4 md:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
