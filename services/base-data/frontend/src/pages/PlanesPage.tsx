import { useState, useEffect, useMemo } from 'react'
import { toast } from 'sonner'
import { IconPlus, IconPencil, IconTrash, IconSearch, IconChevronLeft, IconChevronRight, IconLoader2 } from '@tabler/icons-react'
import { api, ApiError } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { NativeSelect } from '@/components/ui/native-select'

const RESOURCE = 'planes'

const DISPLAY_COLS = ['name', 'name_zh', 'iata_code', 'icao_code', 'manufacturer', 'manufacturer_zh'] as const

const COL_LABELS: Record<string, string> = {
  name: '机型名称',
  name_zh: '中文名称',
  iata_code: 'IATA',
  icao_code: 'ICAO',
  manufacturer: '制造商',
  manufacturer_zh: '制造商(中文)',
}

const EDIT_COLS_LEFT = ['name', 'name_zh', 'iata_code', 'icao_code'] as const
const EDIT_COLS_RIGHT = ['manufacturer', 'manufacturer_zh'] as const

export default function PlanesPage() {
  const [rows, setRows] = useState<any[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [limit] = useState(50)
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(false)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<any>(null)
  const [form, setForm] = useState<Record<string, any>>({})

  // 筛选状态
  const [fManufacturer, setFManufacturer] = useState('')

  // 制造商选项（中文名，从数据库动态加载）
  const [manufacturers, setManufacturers] = useState<{en: string, zh: string}[]>([])

  useEffect(() => {
    // 获取所有制造商（通过大 limit 查询）
    api.list(RESOURCE, { limit: 500 }).then(r => {
      const mfrMap = new Map<string, string>()
      r.data.forEach((p: any) => {
        if (p.manufacturer) mfrMap.set(p.manufacturer, p.manufacturer_zh || '')
      })
      const mfrs = Array.from(mfrMap.entries()).map(([en, zh]) => ({ en, zh }))
      mfrs.sort((a, b) => (a.zh || a.en).localeCompare(b.zh || b.en, 'zh'))
      setManufacturers(mfrs)
    }).catch(() => {})
  }, [])

  const queryParams = useMemo(() => {
    const params: Record<string, any> = { page, limit }
    if (search) params.search = search
    if (fManufacturer) params.manufacturer = fManufacturer
    return params
  }, [page, limit, search, fManufacturer])

  async function reload() {
    const r = await api.list(RESOURCE, queryParams)
    setRows(r.data); setTotal(r.total)
  }

  useEffect(() => {
    setLoading(true)
    reload()
      .catch(e => toast.error(e instanceof ApiError ? e.message : '加载失败'))
      .finally(() => setLoading(false))
  }, [queryParams])

  useEffect(() => { setPage(1) }, [search, fManufacturer])

  const totalPages = Math.ceil(total / limit)

  function openCreate() {
    setEditing(null)
    setForm({})
    setDialogOpen(true)
  }
  function openEdit(row: any) {
    setEditing(row)
    const f: Record<string, any> = {}
    ;[...EDIT_COLS_LEFT, ...EDIT_COLS_RIGHT].forEach(c => { f[c] = row[c] ?? '' })
    setForm(f)
    setDialogOpen(true)
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    try {
      if (editing) {
        await api.update(RESOURCE, String(editing.id), form)
        toast.success('更新成功')
      } else {
        await api.create(RESOURCE, form)
        toast.success('创建成功')
      }
      setDialogOpen(false)
      await reload()
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : '操作失败')
    }
  }

  async function handleDelete(row: any) {
    if (!confirm(`确认删除机型：${row.name}？`)) return
    try {
      await api.remove(RESOURCE, String(row.id))
      toast.success('删除成功')
      await reload()
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : '删除失败')
    }
  }

  return (
    <div className="space-y-4">
      {/* 标题 + 搜索（同一行） */}
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold">机型数据库</h1>
        <div className="flex items-center gap-2">
          <div className="relative w-64">
            <IconSearch className="absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="搜索机型、制造商…"
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="pl-8"
            />
          </div>
          <Button onClick={openCreate} size="sm">
            <IconPlus className="mr-1 h-4 w-4" />
            新增
          </Button>
        </div>
      </div>

      {/* 筛选项 */}
      <div className="flex flex-wrap items-center gap-2">
        <NativeSelect
          value={fManufacturer}
          onChange={e => setFManufacturer(e.target.value)}
        >
          <option value="">全部制造商</option>
          {manufacturers.map(m => (
            <option key={m.en} value={m.en}>{m.zh ? `${m.zh} (${m.en})` : m.en}</option>
          ))}
        </NativeSelect>

        {fManufacturer && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setFManufacturer('')}
          >
            清除筛选
          </Button>
        )}
      </div>

      {/* 表格 */}
      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              {DISPLAY_COLS.map(col => (
                <TableHead key={col} className="whitespace-nowrap">
                  {COL_LABELS[col] || col}
                </TableHead>
              ))}
              <TableHead className="text-right">操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={DISPLAY_COLS.length + 1} className="h-24 text-center text-muted-foreground">
                  <IconLoader2 className="mx-auto h-4 w-4 animate-spin" />
                </TableCell>
              </TableRow>
            ) : rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={DISPLAY_COLS.length + 1} className="h-24 text-center text-muted-foreground">
                  暂无数据
                </TableCell>
              </TableRow>
            ) : (
              rows.map(row => (
                <TableRow key={row.id}>
                  <TableCell className="whitespace-nowrap max-w-[200px] truncate" title={row.name}>
                    {row.name || '—'}
                  </TableCell>
                  <TableCell className="whitespace-nowrap max-w-[150px] truncate" title={row.name_zh}>
                    {row.name_zh || <span className="text-muted-foreground">—</span>}
                  </TableCell>
                  <TableCell className="whitespace-nowrap font-mono text-xs">
                    {row.iata_code || <span className="text-muted-foreground">—</span>}
                  </TableCell>
                  <TableCell className="whitespace-nowrap font-mono text-xs">
                    {row.icao_code || <span className="text-muted-foreground">—</span>}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-xs">
                    {row.manufacturer || <span className="text-muted-foreground">—</span>}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-xs">
                    {row.manufacturer_zh || <span className="text-muted-foreground">—</span>}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-1">
                      <Button variant="ghost" size="icon" onClick={() => openEdit(row)} title="编辑">
                        <IconPencil className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="icon" onClick={() => handleDelete(row)} title="删除">
                        <IconTrash className="h-4 w-4 text-destructive" />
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

      {/* 编辑/新增弹窗 — 两列布局 */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? `编辑机型 — ${editing.name}` : '新增机型'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-x-4 gap-y-3">
              {EDIT_COLS_LEFT.map(col => (
                <div key={col} className="space-y-1.5">
                  <Label htmlFor={col} className="text-xs">
                    {COL_LABELS[col] || col}
                  </Label>
                  <Input
                    id={col}
                    value={form[col] ?? ''}
                    onChange={e => setForm(f => ({ ...f, [col]: e.target.value }))}
                  />
                </div>
              ))}
              {EDIT_COLS_RIGHT.map(col => (
                <div key={col} className="space-y-1.5">
                  <Label htmlFor={col} className="text-xs">
                    {COL_LABELS[col] || col}
                  </Label>
                  <Input
                    id={col}
                    value={form[col] ?? ''}
                    onChange={e => setForm(f => ({ ...f, [col]: e.target.value }))}
                  />
                </div>
              ))}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>取消</Button>
              <Button type="submit">{editing ? '保存' : '创建'}</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
