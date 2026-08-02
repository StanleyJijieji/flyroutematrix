import { useState, useEffect } from 'react'
import { toast } from 'sonner'
import { IconSearch, IconChevronLeft, IconChevronRight, IconLoader2, IconKey } from '@tabler/icons-react'
import { api, ApiError, type User } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'

export default function UserManagement() {
  const [users, setUsers] = useState<User[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [limit] = useState(50)
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(false)
  const [resetUser, setResetUser] = useState<User | null>(null)
  const [newPassword, setNewPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    setLoading(true)
    api.listUsers({ page, limit, search: search || undefined })
      .then(r => { setUsers(r.data); setTotal(r.total) })
      .catch(e => toast.error(e instanceof ApiError ? e.message : '加载失败'))
      .finally(() => setLoading(false))
  }, [page, limit, search])

  const totalPages = Math.ceil(total / limit)

  async function handleReset(e: React.FormEvent) {
    e.preventDefault()
    if (!resetUser) return
    setSubmitting(true)
    try {
      await api.resetPassword(resetUser.id, newPassword)
      toast.success('密码已重置')
      setResetUser(null)
      setNewPassword('')
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : '重置失败')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold">用户管理</h1>
        <p className="text-sm text-muted-foreground">管理前台注册用户，可重置用户密码。</p>
      </div>

      <div className="flex items-center gap-2">
        <div className="relative flex-1 max-w-xs">
          <IconSearch className="absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="搜索邮箱…"
            value={search}
            onChange={e => { setSearch(e.target.value); setPage(1) }}
            className="pl-8"
          />
        </div>
      </div>

      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>ID</TableHead>
              <TableHead>邮箱</TableHead>
              <TableHead>注册时间</TableHead>
              <TableHead>最近登录</TableHead>
              <TableHead className="text-right">操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={5} className="h-24 text-center text-muted-foreground">
                  <IconLoader2 className="mx-auto h-4 w-4 animate-spin" />
                </TableCell>
              </TableRow>
            ) : users.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="h-24 text-center text-muted-foreground">暂无数据</TableCell>
              </TableRow>
            ) : (
              users.map(u => (
                <TableRow key={u.id}>
                  <TableCell className="whitespace-nowrap">{u.id}</TableCell>
                  <TableCell className="whitespace-nowrap">{u.email}</TableCell>
                  <TableCell className="whitespace-nowrap text-muted-foreground">{u.created_at || '—'}</TableCell>
                  <TableCell className="whitespace-nowrap text-muted-foreground">{u.last_login_at || '—'}</TableCell>
                  <TableCell className="text-right">
                    <Button variant="ghost" size="sm" onClick={() => { setResetUser(u); setNewPassword('') }}>
                      <IconKey className="mr-1 h-4 w-4" />
                      重置密码
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <div className="flex items-center justify-between text-sm">
        <span className="text-muted-foreground">共 {total} 条</span>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>
            <IconChevronLeft className="h-4 w-4" />
          </Button>
          <span>{page} / {totalPages || 1}</span>
          <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}>
            <IconChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <Dialog open={!!resetUser} onOpenChange={o => { if (!o) setResetUser(null) }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>重置密码</DialogTitle>
            <DialogDescription>为用户 {resetUser?.email} 设置新密码</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleReset} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="newPassword">新密码</Label>
              <Input id="newPassword" type="password" value={newPassword} onChange={e => setNewPassword(e.target.value)} placeholder="••••••••" required minLength={6} />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setResetUser(null)}>取消</Button>
              <Button type="submit" disabled={submitting}>{submitting ? '提交中…' : '确认重置'}</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
