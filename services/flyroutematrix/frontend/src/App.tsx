import { useState, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { profile } from '@/lib/api'
import type { UserProfile } from '@/types'
import AuthForm from '@/components/AuthForm'
import Header from '@/components/Header'
import Globe from '@/components/Globe'
import { PlanList } from '@/components/PlanList'
import { PlanDetail } from '@/components/PlanDetail'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import { Toaster } from '@/components/ui/sonner'

type TabValue = 'plans' | 'fares' | 'costRefs'

export default function App() {
  const { t } = useTranslation()
  const [user, setUser] = useState<UserProfile | null>(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [activeTab, setActiveTab] = useState<TabValue>('plans')
  const [selectedPlanId, setSelectedPlanId] = useState<number | null>(null)

  async function loadUser() {
    setAuthLoading(true)
    try {
      const res = await profile.get()
      setUser((res as any)?.user ?? null)
    } catch {
      setUser(null)
    } finally {
      setAuthLoading(false)
    }
  }

  useEffect(() => {
    loadUser()
    const onUnauthorized = () => setUser(null)
    window.addEventListener('unauthorized', onUnauthorized)
    return () => window.removeEventListener('unauthorized', onUnauthorized)
  }, [])

  function handleLogout() {
    setUser(null)
    setActiveTab('plans')
    setSelectedPlanId(null)
  }

  let body: React.ReactNode
  if (authLoading) {
    body = (
      <div className="flex min-h-screen items-center justify-center text-muted-foreground">
        {t('common.loading')}
      </div>
    )
  } else if (!user) {
    body = <AuthForm onDone={loadUser} />
  } else {
    body = (
      <div className="flex min-h-screen flex-col bg-background">
        <Header user={user} onLogout={handleLogout} onSettingsUpdate={loadUser} />
        <main className="flex-1 flex overflow-hidden">
          {/* 3D Globe - always visible */}
          <div className="flex-1 relative min-w-0">
            <Globe className="absolute inset-0" />
          </div>

          {/* Right panel - 1/3 width, min 400px */}
          <aside className="w-1/3 min-w-[400px] max-w-[600px] border-l border-border bg-card flex flex-col overflow-hidden">
            <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as TabValue)} className="flex flex-col h-full overflow-hidden">
              <TabsList className="rounded-none border-b border-border justify-start px-2">
                <TabsTrigger value="plans">{t('tabs.plans')}</TabsTrigger>
                <TabsTrigger value="fares">{t('tabs.fares')}</TabsTrigger>
                <TabsTrigger value="costRefs">{t('tabs.costRefs')}</TabsTrigger>
              </TabsList>
              <TabsContent value="plans" className="mt-0 flex-1 overflow-hidden">
                {selectedPlanId !== null ? (
                  <PlanDetail planId={selectedPlanId} onBack={() => setSelectedPlanId(null)} />
                ) : (
                  <PlanList onSelect={setSelectedPlanId} />
                )}
              </TabsContent>
              <TabsContent value="fares" className="mt-0 flex-1 overflow-y-auto p-4">
                <div className="flex h-64 items-center justify-center text-muted-foreground">
                  {t('common.comingSoon')}
                </div>
              </TabsContent>
              <TabsContent value="costRefs" className="mt-0 flex-1 overflow-y-auto p-4">
                <div className="flex h-64 items-center justify-center text-muted-foreground">
                  {t('common.comingSoon')}
                </div>
              </TabsContent>
            </Tabs>
          </aside>
        </main>
      </div>
    )
  }

  return (
    <>
      {body}
      <Toaster />
    </>
  )
}
