import { useState, useEffect, useMemo } from 'react'
import { toast } from 'sonner'
import { IconPlus, IconPencil, IconTrash, IconSearch, IconChevronLeft, IconChevronRight, IconLoader2 } from '@tabler/icons-react'
import { api, ApiError } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectTrigger, SelectValue, SelectContent, SelectGroup, SelectLabel, SelectItem } from '@/components/ui/select'
import { groupByContinent } from '@/lib/continent-map'

const RESOURCE = 'manufacturers'

const DISPLAY_COLS = ['name', 'name_zh', 'country_code', 'logo_url', 'plane_count'] as const

const COL_LABELS: Record<string, string> = {
  name: '英文名',
  name_zh: '中文名',
  country_code: '国家/地区',
  logo_url: 'Logo',
  plane_count: '机型数',
}

const EDIT_COLS = ['name', 'name_zh', 'country_code', 'logo_url', 'description'] as const

function CountrySelectBase({ value, onChange, countries, placeholder }: {
  value: string
  onChange: (v: string) => void
  countries: {code: string, name: string, name_zh: string}[]
  placeholder?: string
}) {
  const grouped = useMemo(() => groupByContinent(countries), [countries])

  return (
    <Select value={value || null} onValueChange={(v) => onChange((v as string) || '')}>
      <SelectTrigger>
        <SelectValue placeholder={placeholder || '— 点击选择 —'}>
          {(val: string | null) => {
            if (!val) return placeholder || '— 点击选择 —'
            const c = countries.find(c => c.code === val)
            return c ? `${c.name_zh} (${c.code})` : val
          }}
        </SelectValue>
      </SelectTrigger>
      <SelectContent className="max-h-[50vh]">
        {grouped.map(group => (
          <SelectGroup key={group.continent}>
            <SelectLabel>{group.label}</SelectLabel>
            {group.countries.map(c => (
              <SelectItem key={c.code} value={c.code}>
                {c.name_zh} ({c.code})
              </SelectItem>
            ))}
          </SelectGroup>
        ))}
      </SelectContent>
    </Select>
  )
}

export default function ManufacturersPage() {
  const [rows, setRows] = useState<any[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [limit] = useState(50)
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(false)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<any>(null)
  const [form, setForm] = useState<Record<string, any>>({})

  // 机型数统计
  const [planeCounts, setPlaneCounts] = useState<Record<string, number>>({})

  // 国家选项
  const [countries, setCountries] = useState<{code: string, name: string, name_zh: string}[]>([])
  const countryMap = useMemo(() => {
    const m: Record<string, string> = {}
    countries.forEach(c => { m[c.code] = c.name_zh || c.name })
    return m
  }, [countries])

  useEffect(() => {
    api.list('countries', { limit: 500 }).then(r => {
      setCountries(r.data.map((c: any) => ({ code: c.code, name: c.name, name_zh: c.name_zh || c.name })))
    }).catch(() => {})
    // 加载机型数统计
    api.list('planes', { limit: 10000 }).then(r => {
      const counts: Record<string, number> = {}
      r.data.forEach((p: any) => {
        if (p.manufacturer) counts[p.manufacturer] = (counts[p.manufacturer] || 0) + 1
      })
      setPlaneCounts(counts)
    }).catch(() => {})
  }, [])

  const queryParams = useMemo(() => {
    const params: Record<string, any> = { page, limit }
    if (search) params.search = search
    return params
  }, [page, limit, search])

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

  useEffect(() => { setPage(1) }, [search])

  const totalPages = Math.ceil(total / limit)

  function openCreate() {
    setEditing(null)
    setForm({})
    setDialogOpen(true)
  }
  function openEdit(row: any) {
    setEditing(row)
    const f: Record<string, any> = {}
    EDIT_COLS.forEach(c => { f[c] = row[c] ?? '' })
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
    if (!confirm(`确认删除制造商：${row.name}？`)) return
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
      {/* 标题 + 搜索 */}
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold">飞机制造商</h1>
        <div className="flex items-center gap-2">
          <div className="relative w-64">
            <IconSearch className="absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="搜索制造商…"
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
                  <TableCell className="whitespace-nowrap font-medium">
                    {row.name || '—'}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    {row.name_zh || <span className="text-muted-foreground">—</span>}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-xs">
                    {row.country_code ? (countryMap[row.country_code] || row.country_code) : <span className="text-muted-foreground">—</span>}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    {row.logo_url
                      ? <img src={row.logo_url} alt={row.name} className="h-8 max-w-[80px] object-contain" />
                      : <span className="text-muted-foreground text-xs">—</span>}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-xs">
                    {planeCounts[row.name] || 0}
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

      {/* 编辑/新增弹窗 */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? `编辑制造商 — ${editing.name}` : '新增制造商'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-x-4 gap-y-3">
              {EDIT_COLS.map(col => (
                <div key={col} className="space-y-1.5">
                  <Label htmlFor={col} className="text-xs">
                    {COL_LABELS[col] || col}
                  </Label>
                  {col === 'country_code' ? (
                    <CountrySelectBase
                      value={form[col] ?? ''}
                      onChange={v => setForm(f => ({ ...f, [col]: v }))}
                      countries={countries}
                    />
                  ) : col === 'description' ? (
                    <textarea
                      id={col}
                      className="flex min-h-[60px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                      value={form[col] ?? ''}
                      onChange={e => setForm(f => ({ ...f, [col]: e.target.value }))}
                    />
                  ) : (
                    <Input
                      id={col}
                      value={form[col] ?? ''}
                      onChange={e => setForm(f => ({ ...f, [col]: e.target.value }))}
                    />
                  )}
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
