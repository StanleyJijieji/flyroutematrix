import { useState, useEffect } from 'react'
import { toast } from 'sonner'
import {
  IconPencil, IconSearch, IconChevronLeft, IconChevronRight,
  IconLoader2, IconEye, IconEyeOff,
} from '@tabler/icons-react'
import { api, ApiError } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'

const RESOURCE = 'countries'

/** 展示顺序：中文名在前，可见性最后 */
const DISPLAY_COLS = ['name_zh', 'name', 'code', 'alpha_3', 'numeric_code', 'iso3166_2', 'is_sovereign'] as const

const COL_LABELS: Record<string, string> = {
  name_zh: '中文名',
  name: '英文名',
  code: 'α2',
  alpha_3: 'α3',
  numeric_code: '数字代码',
  iso3166_2: 'ISO 3166-2',
  is_sovereign: '主权',
}

/** 可编辑字段 */
const EDITABLE_FIELDS = ['name_zh', 'is_sovereign', 'flag_code', 'visible'] as const

type FlagMode = 'realistic' | 'circle'

function Flag({ flagCode, mode }: { flagCode: string; mode: FlagMode }) {
  const lc = flagCode.toLowerCase()
  if (mode === 'circle') {
    return (
      <img
        src={`https://hatscripts.github.io/circle-flags/flags/${lc}.svg`}
        alt={flagCode}
        className="inline-block h-5 w-5"
        loading="lazy"
      />
    )
  }
  return <span className={cn('fi', `fi-${lc}`)} title={flagCode} />
}

export default function CountriesPage() {
  const [rows, setRows] = useState<any[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [limit] = useState(50)
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(false)
  const [flagMode, setFlagMode] = useState<FlagMode>('realistic')
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<any>(null)
  const [form, setForm] = useState<Record<string, any>>({})

  async function reload() {
    const r = await api.list(RESOURCE, { page, limit, search: search || undefined })
    setRows(r.data); setTotal(r.total)
  }

  useEffect(() => {
    setLoading(true)
    reload()
      .catch(e => toast.error(e instanceof ApiError ? e.message : '加载失败'))
      .finally(() => setLoading(false))
  }, [page, limit, search])

  const totalPages = Math.ceil(total / limit)

  function openEdit(row: any) {
    setEditing(row)
    const f: Record<string, any> = {}
    EDITABLE_FIELDS.forEach(c => { f[c] = row[c] ?? '' })
    setForm(f)
    setDialogOpen(true)
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    try {
      await api.update(RESOURCE, String(editing.code), form)
      toast.success('更新成功')
      setDialogOpen(false)
      await reload()
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : '操作失败')
    }
  }

  async function toggleVisible(row: any) {
    try {
      await api.update(RESOURCE, String(row.code), { visible: row.visible === 1 ? 0 : 1 })
      await reload()
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : '操作失败')
    }
  }

  return (
    <div className="space-y-4">
      {/* 标题 */}
      <div>
        <h1 className="text-lg font-semibold">国家与地区</h1>
        <p className="text-sm text-muted-foreground">
          采用 ISO 3166-1 规范，支持搜索代码、国家名称
        </p>
      </div>

      {/* 工具栏 */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1 max-w-xs">
          <IconSearch className="absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="搜索代码、国家名…"
            value={search}
            onChange={e => { setSearch(e.target.value); setPage(1) }}
            className="pl-8"
          />
        </div>
        {/* 国旗样式切换 */}
        <div className="flex items-center gap-1 rounded-md border p-0.5">
          <button
            onClick={() => setFlagMode('realistic')}
            className={cn(
              'rounded px-2 py-1 text-xs font-medium transition-colors',
              flagMode === 'realistic' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            标准国旗
          </button>
          <button
            onClick={() => setFlagMode('circle')}
            className={cn(
              'rounded px-2 py-1 text-xs font-medium transition-colors',
              flagMode === 'circle' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            简化国旗
          </button>
        </div>
      </div>

      {/* 表格 */}
      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-12">旗帜</TableHead>
              {DISPLAY_COLS.map(col => (
                <TableHead key={col} className="whitespace-nowrap">
                  {COL_LABELS[col] || col}
                  {col === 'code' && <Badge variant="secondary" className="ml-1">PK</Badge>}
                </TableHead>
              ))}
              <TableHead className="w-20 text-right">操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={DISPLAY_COLS.length + 2} className="h-24 text-center text-muted-foreground">
                  <IconLoader2 className="mx-auto h-4 w-4 animate-spin" />
                </TableCell>
              </TableRow>
            ) : rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={DISPLAY_COLS.length + 2} className="h-24 text-center text-muted-foreground">
                  暂无数据
                </TableCell>
              </TableRow>
            ) : (
              rows.map(row => (
                <TableRow key={row.code} className={row.visible === 0 ? 'opacity-50' : ''}>
                  <TableCell>
                    <Flag flagCode={row.flag_code || row.code} mode={flagMode} />
                  </TableCell>
                  {DISPLAY_COLS.map(col => (
                    <TableCell key={col} className="whitespace-nowrap max-w-[200px] truncate" title={String(row[col] ?? '')}>
                      {col === 'is_sovereign' ? (
                        row.is_sovereign === 1
                          ? <Badge>是</Badge>
                          : <Badge variant="outline">否</Badge>
                      ) : row[col] === null || row[col] === undefined ? (
                        <span className="text-muted-foreground">—</span>
                      ) : (
                        String(row[col])
                      )}
                    </TableCell>
                  ))}
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-1">
                      <Button variant="ghost" size="icon" onClick={() => toggleVisible(row)} title={row.visible === 1 ? '隐藏' : '显示'}>
                        {row.visible === 1
                          ? <IconEye className="h-4 w-4" />
                          : <IconEyeOff className="h-4 w-4 text-muted-foreground" />}
                      </Button>
                      <Button variant="ghost" size="icon" onClick={() => openEdit(row)} title="编辑">
                        <IconPencil className="h-4 w-4" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {/* 分页 */}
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

      {/* 编辑弹窗 */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>编辑国家 — {editing?.code}</DialogTitle>
            <DialogDescription>
              {editing?.name} · 中文名、主权状态、国旗代码、可见性可编辑，其余为 ISO 标准只读
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* 只读字段展示 */}
            <div className="grid grid-cols-2 gap-3 rounded-md border p-3 text-sm">
              <div>
                <span className="text-muted-foreground">英文名</span>
                <p className="font-medium">{editing?.name}</p>
              </div>
              <div>
                <span className="text-muted-foreground">α2 代码</span>
                <p className="font-mono font-medium">{editing?.code}</p>
              </div>
              <div>
                <span className="text-muted-foreground">α3 代码</span>
                <p className="font-mono font-medium">{editing?.alpha_3 || '—'}</p>
              </div>
              <div>
                <span className="text-muted-foreground">数字代码</span>
                <p className="font-mono font-medium">{editing?.numeric_code || '—'}</p>
              </div>
              <div className="col-span-2">
                <span className="text-muted-foreground">ISO 3166-2</span>
                <p className="font-mono font-medium">{editing?.iso3166_2 || '—'}</p>
              </div>
            </div>

            {/* 可编辑字段 */}
            <div className="space-y-2">
              <Label htmlFor="name_zh">中文名</Label>
              <Input
                id="name_zh"
                value={form.name_zh ?? ''}
                onChange={e => setForm(f => ({ ...f, name_zh: e.target.value }))}
                placeholder="—"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="is_sovereign">主权独立</Label>
              <select
                id="is_sovereign"
                value={form.is_sovereign ?? 1}
                onChange={e => setForm(f => ({ ...f, is_sovereign: Number(e.target.value) }))}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
              >
                <option value={1}>是</option>
                <option value={0}>否</option>
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="flag_code">
                国旗代码
                <span className="ml-1 text-xs text-muted-foreground">默认同 α2 代码，可自定义</span>
              </Label>
              <Input
                id="flag_code"
                value={form.flag_code ?? ''}
                onChange={e => setForm(f => ({ ...f, flag_code: e.target.value }))}
                placeholder={editing?.code}
              />
              {/* 预览 */}
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <span>预览：</span>
                <Flag flagCode={form.flag_code || editing?.code || ''} mode={flagMode} />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="visible">是否可见</Label>
              <select
                id="visible"
                value={form.visible ?? 1}
                onChange={e => setForm(f => ({ ...f, visible: Number(e.target.value) }))}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
              >
                <option value={1}>可见</option>
                <option value={0}>隐藏</option>
              </select>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>取消</Button>
              <Button type="submit">保存</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
