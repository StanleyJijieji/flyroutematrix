import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { auth } from '@/lib/api'
import type { UserProfile } from '@/types'
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuLabel,
} from '@/components/ui/dropdown-menu'
import { Settings, LogOut } from 'lucide-react'
import SettingsDialog from './SettingsDialog'
import { cn } from '@/lib/utils'

export type HeaderTab = 'plans' | 'cityDb' | 'flightDb'

interface Props {
  user: UserProfile
  onLogout: () => void
  onSettingsUpdate: () => void
  activeTab: HeaderTab
  onTabChange: (tab: HeaderTab) => void
}

export default function Header({ user, onLogout, onSettingsUpdate, activeTab, onTabChange }: Props) {
  const { t } = useTranslation()
  const [settingsOpen, setSettingsOpen] = useState(false)

  async function handleLogout() {
    try {
      await auth.logout()
    } catch {
      // ignore network errors on logout
    }
    onLogout()
  }

  const tabs: { value: HeaderTab; label: string }[] = [
    { value: 'plans', label: t('tabs.plans') },
    { value: 'cityDb', label: t('tabs.cityDb') },
    { value: 'flightDb', label: t('tabs.flightDb') },
  ]

  return (
    <header className="flex h-14 items-center border-b border-border bg-card px-6 gap-6">
      <h1 className="text-lg font-semibold text-brand shrink-0">{t('app.title')}</h1>

      {/* Header tabs */}
      <nav className="flex items-center gap-1">
        {tabs.map((tab) => (
          <button
            key={tab.value}
            onClick={() => onTabChange(tab.value)}
            className={cn(
              'px-3 py-1.5 text-sm rounded-md transition-colors',
              activeTab === tab.value
                ? 'bg-accent text-accent-foreground font-medium'
                : 'text-muted-foreground hover:text-foreground hover:bg-accent/50',
            )}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      <div className="flex-1" />

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" className="flex items-center gap-2 px-2">
            <Avatar className="h-8 w-8">
              {user.avatar_url ? <AvatarImage src={user.avatar_url} /> : null}
              <AvatarFallback className="text-xs">
                {(user.nickname || user.email || '?').slice(0, 1).toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <span className="text-sm font-medium">{user.nickname || user.email}</span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuLabel className="truncate">{user.email}</DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => setSettingsOpen(true)}>
            <Settings className="mr-2 h-4 w-4" />
            {t('profile.settings')}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={handleLogout}>
            <LogOut className="mr-2 h-4 w-4" />
            {t('auth.logout')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <SettingsDialog
        user={user}
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        onSaved={onSettingsUpdate}
      />
    </header>
  )
}
