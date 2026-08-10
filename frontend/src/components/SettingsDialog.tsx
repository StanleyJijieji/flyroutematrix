import { useState, useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { auth, profile, upload } from '@/lib/api'
import type { UserProfile } from '@/types'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar'
import { Upload, Loader2 } from 'lucide-react'

interface Props {
  user: UserProfile
  open: boolean
  onOpenChange: (open: boolean) => void
  onSaved: () => void
}

export default function SettingsDialog({ user, open, onOpenChange, onSaved }: Props) {
  const { t, i18n } = useTranslation()
  const [nickname, setNickname] = useState(user.nickname || '')
  const [avatarUrl, setAvatarUrl] = useState(user.avatar_url || '')
  const [locale, setLocale] = useState(user.locale || i18n.language || 'zh')
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [savingProfile, setSavingProfile] = useState(false)
  const [savingPassword, setSavingPassword] = useState(false)
  const [uploading, setUploading] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  // Sync local state whenever the dialog opens or the user changes.
  useEffect(() => {
    if (open) {
      setNickname(user.nickname || '')
      setAvatarUrl(user.avatar_url || '')
      setLocale(user.locale || i18n.language || 'zh')
      setCurrentPassword('')
      setNewPassword('')
    }
  }, [open, user, i18n.language])

  async function handleAvatarChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setUploading(true)
    try {
      const res: any = await upload.avatar(file)
      if (res?.url) {
        setAvatarUrl(res.url)
        toast.success(t('profile.avatar'))
      } else {
        throw new Error('upload failed')
      }
    } catch (err: any) {
      toast.error(err.message)
    } finally {
      setUploading(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  function handleLocaleChange(lng: string) {
    setLocale(lng)
    i18n.changeLanguage(lng)
    localStorage.setItem('locale', lng)
  }

  async function handleSaveProfile() {
    setSavingProfile(true)
    try {
      await profile.update({ nickname, avatar_url: avatarUrl, locale })
      toast.success(t('profile.save'))
      onSaved()
    } catch (err: any) {
      toast.error(err.message)
    } finally {
      setSavingProfile(false)
    }
  }

  async function handleChangePassword() {
    if (!currentPassword || !newPassword) {
      toast.error(`${t('profile.currentPassword')} / ${t('profile.newPassword')}`)
      return
    }
    setSavingPassword(true)
    try {
      await auth.changePassword(currentPassword, newPassword)
      toast.success(t('profile.changePassword'))
      setCurrentPassword('')
      setNewPassword('')
    } catch (err: any) {
      toast.error(err.message)
    } finally {
      setSavingPassword(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{t('profile.settings')}</DialogTitle>
        </DialogHeader>

        <div className="flex flex-col gap-5">
          {/* Avatar */}
          <div className="flex items-center gap-4">
            <Avatar className="h-16 w-16">
              {avatarUrl ? <AvatarImage src={avatarUrl} /> : null}
              <AvatarFallback>
                {(nickname || user.email || '?').slice(0, 1).toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <div className="flex flex-col gap-2">
              <Label>{t('profile.avatar')}</Label>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => fileRef.current?.click()}
                disabled={uploading}
              >
                {uploading ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Upload className="mr-2 h-4 w-4" />
                )}
                {t('profile.avatar')}
              </Button>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleAvatarChange}
              />
            </div>
          </div>

          {/* Nickname */}
          <div className="flex flex-col gap-2">
            <Label htmlFor="nickname">{t('profile.nickname')}</Label>
            <Input
              id="nickname"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
            />
          </div>

          {/* Language */}
          <div className="flex flex-col gap-2">
            <Label htmlFor="locale">{t('profile.language')}</Label>
            <select
              id="locale"
              value={locale}
              onChange={(e) => handleLocaleChange(e.target.value)}
              className="flex h-10 w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="zh" className="bg-card text-card-foreground">中文</option>
              <option value="en" className="bg-card text-card-foreground">English</option>
            </select>
          </div>

          <Button variant="brand" onClick={handleSaveProfile} disabled={savingProfile}>
            {savingProfile ? t('common.loading') : t('profile.save')}
          </Button>

          {/* Change password */}
          <div className="flex flex-col gap-3 border-t border-border pt-4">
            <Label className="text-base font-semibold">{t('profile.changePassword')}</Label>
            <div className="flex flex-col gap-2">
              <Label htmlFor="current-password">{t('profile.currentPassword')}</Label>
              <Input
                id="current-password"
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="new-password">{t('profile.newPassword')}</Label>
              <Input
                id="new-password"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </div>
            <Button variant="outline" onClick={handleChangePassword} disabled={savingPassword}>
              {savingPassword ? t('common.loading') : t('profile.changePassword')}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
