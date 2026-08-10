import { useState, useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { auth } from '@/lib/api'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

export default function AuthForm({ onDone }: { onDone: () => void }) {
  const { t } = useTranslation()
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [codeSent, setCodeSent] = useState(false)
  const [codeCooldown, setCodeCooldown] = useState(0)
  const timerRef = useRef<number | null>(null)

  useEffect(() => {
    if (codeCooldown <= 0) {
      if (timerRef.current) {
        clearInterval(timerRef.current)
        timerRef.current = null
      }
      return
    }
    timerRef.current = window.setInterval(() => {
      setCodeCooldown((c) => Math.max(0, c - 1))
    }, 1000)
    return () => {
      if (timerRef.current) clearInterval(timerRef.current)
    }
  }, [codeCooldown])

  function switchMode(m: 'login' | 'register') {
    setMode(m)
    setError('')
    setCode('')
    setPassword('')
    setCodeSent(false)
  }

  async function handleSendCode() {
    setError('')
    if (!email) {
      setError(t('auth.email'))
      return
    }
    setLoading(true)
    try {
      const res: any = await auth.sendCode(email, 'register')
      setCodeSent(true)
      setCodeCooldown(60)
      if (res?.devCode) {
        toast.success(`${t('auth.sendCode')}: ${res.devCode} (dev)`)
      } else {
        toast.success(t('auth.sendCode'))
      }
    } catch (e: any) {
      setError(e.message)
      toast.error(e.message)
    } finally {
      setLoading(false)
    }
  }

  async function handleLogin() {
    setError('')
    if (!email || !password) {
      setError(`${t('auth.email')} / ${t('auth.password')}`)
      return
    }
    setLoading(true)
    try {
      await auth.login(email, password)
      toast.success(t('auth.login'))
      onDone()
    } catch (e: any) {
      setError(e.message)
      toast.error(e.message)
    } finally {
      setLoading(false)
    }
  }

  async function handleRegister() {
    setError('')
    if (!email || !code || !password) {
      setError(`${t('auth.email')} / ${t('auth.code')} / ${t('auth.password')}`)
      return
    }
    setLoading(true)
    try {
      await auth.register(email, code, password)
      toast.success(t('auth.register'))
      onDone()
    } catch (e: any) {
      setError(e.message)
      toast.error(e.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="text-center text-2xl text-brand">{t('app.title')}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {/* Mode toggle */}
          <div className="grid grid-cols-2 gap-1 rounded-full bg-muted p-1">
            <button
              type="button"
              className={cn(
                'rounded-full py-1.5 text-sm font-medium transition-colors',
                mode === 'login' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
              )}
              onClick={() => switchMode('login')}
            >
              {t('auth.login')}
            </button>
            <button
              type="button"
              className={cn(
                'rounded-full py-1.5 text-sm font-medium transition-colors',
                mode === 'register' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
              )}
              onClick={() => switchMode('register')}
            >
              {t('auth.register')}
            </button>
          </div>

          {error && <p className="text-sm text-destructive">{error}</p>}

          <div className="flex flex-col gap-2">
            <Label htmlFor="email">{t('auth.email')}</Label>
            <Input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="email@example.com"
            />
          </div>

          {mode === 'login' ? (
            <>
              <div className="flex flex-col gap-2">
                <Label htmlFor="password">{t('auth.password')}</Label>
                <Input
                  id="password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleLogin()}
                />
              </div>
              <Button variant="brand" onClick={handleLogin} disabled={loading}>
                {loading ? t('common.loading') : t('auth.loginBtn')}
              </Button>
            </>
          ) : (
            <>
              <div className="flex flex-col gap-2">
                <Label htmlFor="code">{t('auth.code')}</Label>
                <div className="flex gap-2">
                  <Input
                    id="code"
                    type="text"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                  />
                  <Button
                    type="button"
                    variant="secondary"
                    className="shrink-0"
                    onClick={handleSendCode}
                    disabled={loading || codeCooldown > 0}
                  >
                    {codeCooldown > 0 ? `${codeCooldown}s` : t('auth.sendCode')}
                  </Button>
                </div>
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="reg-password">{t('auth.password')}</Label>
                <Input
                  id="reg-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleRegister()}
                />
              </div>
              <Button variant="brand" onClick={handleRegister} disabled={loading}>
                {loading ? t('common.loading') : t('auth.registerBtn')}
              </Button>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
