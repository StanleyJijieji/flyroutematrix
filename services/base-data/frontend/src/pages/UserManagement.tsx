import { useState, useEffect } from 'react'
import { toast } from 'sonner'
import { IconSearch, IconChevronLeft, IconChevronRight, IconLoader2, IconKey, IconPencil } from '@tabler/icons-react'
import { api, ApiError, type User } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'

const STATUS_MAP: Record<number, { label: string; variant: 'default' | 'secondary' | 'destructive' | 'outline' }> = {
  0: { label: '冻结', variant: 'destructive' },
  1: { label: '正常', variant: 'default' },
  2: { label: '未激活', variant: 'secondary' },
  3: { label: '已注销', variant: 'outline' },
}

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
  const [editUser, setEditUser] = useState<User | null>(null)
  const [editForm, setEditForm] = useState<Record<string, any>>({})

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

  function openEdit(u: User) {
    setEditUser(u)
    setEditForm({
      nickname: u.nickname || '',
      phone: u.phone || '',
      status: u.status ?? 1,
      timezone: u.timezone || '',
      locale: u.locale || '',
      avatar_url: u.avatar_url || '',
    })
  }

  async function handleEditSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!editUser) return
    try {
      // 通过 user-db 的 update 接口更新
      await api.updateUser(editUser.id, editForm)
      toast.success('更新成功')
      setEditUser(null)
      // 刷新列表
      setLoading(true)
      api.listUsers({ page, limit, search: search || undefined })
        .then(r => { setUsers(r.data); setTotal(r.total) })
        .finally(() => setLoading(false))
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : '更新失败')
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold">用户管理</h1>
        <p className="text-sm text-muted-foreground">管理前台注册用户，可编辑用户信息、重置密码。</p>
      </div>

      <div className="flex items-center gap-2">
        <div className="relative flex-1 max-w-xs">
          <IconSearch className="absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="搜索邮箱、昵称、手机号…"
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
              <TableHead>昵称</TableHead>
              <TableHead>邮箱</TableHead>
              <TableHead>手机号</TableHead>
              <TableHead>状态</TableHead>
              <TableHead>时区</TableHead>
              <TableHead>语言</TableHead>
              <TableHead>注册时间</TableHead>
              <TableHead>最近登录</TableHead>
              <TableHead className="text-right">操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={10} className="h-24 text-center text-muted-foreground">
                  <IconLoader2 className="mx-auto h-4 w-4 animate-spin" />
                </TableCell>
              </TableRow>
            ) : users.length === 0 ? (
              <TableRow>
                <TableCell colSpan={10} className="h-24 text-center text-muted-foreground">暂无数据</TableCell>
              </TableRow>
            ) : (
              users.map(u => {
                const st = STATUS_MAP[u.status] || STATUS_MAP[1]
                return (
                  <TableRow key={u.id}>
                    <TableCell className="whitespace-nowrap">{u.id}</TableCell>
                    <TableCell className="whitespace-nowrap">
                      {u.avatar_url && (
                        <img src={u.avatar_url} alt="" className="mr-1 inline-block h-5 w-5 rounded-full object-cover" />
                      )}
                      {u.nickname || '—'}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">{u.email}</TableCell>
                    <TableCell className="whitespace-nowrap text-muted-foreground">{u.phone || '—'}</TableCell>
                    <TableCell><Badge variant={st.variant}>{st.label}</Badge></TableCell>
                    <TableCell className="whitespace-nowrap text-muted-foreground">{u.timezone || '—'}</TableCell>
                    <TableCell className="whitespace-nowrap text-muted-foreground">{u.locale || '—'}</TableCell>
                    <TableCell className="whitespace-nowrap text-muted-foreground">{u.created_at || '—'}</TableCell>
                    <TableCell className="whitespace-nowrap text-muted-foreground">{u.last_login_at || '—'}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="icon" onClick={() => openEdit(u)} title="编辑">
                          <IconPencil className="h-4 w-4" />
                        </Button>
                        <Button variant="ghost" size="icon" onClick={() => { setResetUser(u); setNewPassword('') }} title="重置密码">
                          <IconKey className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                )
              })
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

      {/* 重置密码弹窗 */}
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

      {/* 编辑用户弹窗 */}
      <Dialog open={!!editUser} onOpenChange={o => { if (!o) setEditUser(null) }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>编辑用户 — {editUser?.email}</DialogTitle>
            <DialogDescription>修改用户昵称、手机号、状态、时区、语言等</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleEditSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="nickname">昵称</Label>
              <Input id="nickname" value={editForm.nickname ?? ''} onChange={e => setEditForm(f => ({ ...f, nickname: e.target.value }))} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="phone">手机号</Label>
              <Input id="phone" value={editForm.phone ?? ''} onChange={e => setEditForm(f => ({ ...f, phone: e.target.value }))} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="status">状态</Label>
              <select
                id="status"
                value={editForm.status ?? 1}
                onChange={e => setEditForm(f => ({ ...f, status: Number(e.target.value) }))}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
              >
                <option value={1}>正常</option>
                <option value={0}>冻结</option>
                <option value={2}>未激活</option>
                <option value={3}>已注销</option>
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="timezone">时区</Label>
              <Input id="timezone" value={editForm.timezone ?? ''} onChange={e => setEditForm(f => ({ ...f, timezone: e.target.value }))} placeholder="如 Asia/Shanghai" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="locale">语言</Label>
              <Input id="locale" value={editForm.locale ?? ''} onChange={e => setEditForm(f => ({ ...f, locale: e.target.value }))} placeholder="如 zh-CN" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="avatar_url">头像链接</Label>
              <Input id="avatar_url" value={editForm.avatar_url ?? ''} onChange={e => setEditForm(f => ({ ...f, avatar_url: e.target.value }))} placeholder="https://…" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setEditUser(null)}>取消</Button>
              <Button type="submit">保存</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
