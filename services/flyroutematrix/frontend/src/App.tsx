import { useState, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { profile } from '@/lib/api'
import type { UserProfile } from '@/types'
import AuthForm from '@/components/AuthForm'
import Header from '@/components/Header'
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
        <main className="flex-1 p-6">
          <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as TabValue)}>
            <TabsList>
              <TabsTrigger value="plans">{t('tabs.plans')}</TabsTrigger>
              <TabsTrigger value="fares">{t('tabs.fares')}</TabsTrigger>
              <TabsTrigger value="costRefs">{t('tabs.costRefs')}</TabsTrigger>
            </TabsList>
            <TabsContent value="plans" className="mt-4">
              {selectedPlanId !== null ? (
                <div className="rounded-xl border border-border bg-card overflow-hidden h-[calc(100vh-12rem)]">
                  <PlanDetail planId={selectedPlanId} onBack={() => setSelectedPlanId(null)} />
                </div>
              ) : (
                <PlanList onSelect={setSelectedPlanId} />
              )}
            </TabsContent>
            <TabsContent value="fares" className="mt-4">
              <div className="flex h-64 items-center justify-center text-muted-foreground">
                {t('common.comingSoon')}
              </div>
            </TabsContent>
            <TabsContent value="costRefs" className="mt-4">
              <div className="flex h-64 items-center justify-center text-muted-foreground">
                {t('common.comingSoon')}
              </div>
            </TabsContent>
          </Tabs>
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
