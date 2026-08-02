import { useState, useEffect, useMemo } from 'react'
import { toast } from 'sonner'
import { IconPlus, IconPencil, IconTrash, IconSearch, IconChevronLeft, IconChevronRight, IconLoader2, IconExternalLink } from '@tabler/icons-react'
import { api, ApiError } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { NativeSelect } from '@/components/ui/native-select'
import { Select, SelectTrigger, SelectValue, SelectContent, SelectGroup, SelectLabel, SelectItem } from '@/components/ui/select'
import { groupByContinent } from '@/lib/continent-map'

const RESOURCE = 'airports'

// 表格展示列（不含 latitude_deg / longitude_deg）
const DISPLAY_COLS = ['ident', 'type', 'name', 'name_zh', 'iata_code', 'icao_code', 'iso_country', 'municipality', 'scheduled_service'] as const

const COL_LABELS: Record<string, string> = {
  ident: '标识码',
  type: '类型',
  name: '英文名称',
  name_zh: '中文名称',
  iata_code: 'IATA',
  icao_code: 'ICAO',
  iso_country: '国家',
  municipality: '城市',
  scheduled_service: '定期航班',
}

// 机场类型中文映射
const TYPE_LABELS: Record<string, string> = {
  large_airport: '大型机场',
  medium_airport: '中型机场',
  small_airport: '小型机场',
  heliport: '直升机场',
  seaplane_base: '水上机场',
  balloonport: '气球港',
  closed: '已关闭',
}

// 大洲选项
const CONTINENTS = [
  { value: '', label: '全部大洲' },
  { value: 'AS', label: '亚洲' },
  { value: 'EU', label: '欧洲' },
  { value: 'NA', label: '北美洲' },
  { value: 'SA', label: '南美洲' },
  { value: 'AF', label: '非洲' },
  { value: 'OC', label: '大洋洲' },
  { value: 'AN', label: '南极洲' },
]

// 机场类型选项
const TYPE_OPTIONS = [
  { value: '', label: '全部类型' },
  { value: 'large_airport', label: '大型机场' },
  { value: 'medium_airport', label: '中型机场' },
  { value: 'small_airport', label: '小型机场' },
  { value: 'heliport', label: '直升机场' },
  { value: 'seaplane_base', label: '水上机场' },
  { value: 'closed', label: '已关闭' },
]

// 编辑表单字段（分两列）
const EDIT_COLS_LEFT = ['ident', 'type', 'name', 'name_zh', 'iso_country', 'continent', 'iso_region', 'municipality'] as const
const EDIT_COLS_RIGHT = ['iata_code', 'icao_code', 'gps_code', 'local_code', 'scheduled_service', 'elevation_ft', 'runway_count', 'longest_runway_ft', 'home_link', 'slug', 'keywords'] as const

const NUMERIC_COLS = new Set(['elevation_ft', 'runway_count', 'longest_runway_ft', 'scheduled_service'])

// 使用 base-ui Select 的国家选择器，按大洲分组，支持滚动和键盘搜索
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

export default function AirportsPage() {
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
  const [fContinent, setFContinent] = useState('')
  const [fCountry, setFCountry] = useState('')
  const [fType, setFType] = useState('')
  const [fHasIATA, setFHasIATA] = useState('')
  const [fHasICAO, setFHasICAO] = useState('')

  // 国家选项（从后端动态加载）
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
  }, [])

  // 构建查询参数
  const queryParams = useMemo(() => {
    const params: Record<string, any> = { page, limit }
    if (search) params.search = search
    if (fContinent) params.continent = fContinent
    if (fCountry) params.iso_country = fCountry
    if (fType) params.type = fType
    if (fHasIATA === '1') params.iata_code__notnull = '1'
    if (fHasIATA === '0') params.iata_code__null = '1'
    if (fHasICAO === '1') params.icao_code__notnull = '1'
    if (fHasICAO === '0') params.icao_code__null = '1'
    return params
  }, [page, limit, search, fContinent, fCountry, fType, fHasIATA, fHasICAO])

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

  useEffect(() => { setPage(1) }, [search, fContinent, fCountry, fType, fHasIATA, fHasICAO])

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
    if (!confirm(`确认删除机场：${row.ident} - ${row.name}？`)) return
    try {
      await api.remove(RESOURCE, String(row.id))
      toast.success('删除成功')
      await reload()
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : '删除失败')
    }
  }

  function renderFormField(col: string) {
    const isPk = col === 'id'
    const numeric = NUMERIC_COLS.has(col)

    if (col === 'type') {
      return (
        <select
          className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
          value={form[col] ?? ''}
          disabled={isPk && !!editing}
          onChange={e => setForm(f => ({ ...f, [col]: e.target.value }))}
        >
          <option value="">—</option>
          {Object.entries(TYPE_LABELS).map(([v, label]) => (
            <option key={v} value={v}>{label}</option>
          ))}
        </select>
      )
    }

    if (col === 'scheduled_service') {
      return (
        <select
          className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
          value={form[col] ?? 0}
          onChange={e => setForm(f => ({ ...f, [col]: Number(e.target.value) }))}
        >
          <option value={0}>否</option>
          <option value={1}>是</option>
        </select>
      )
    }

    if (col === 'continent') {
      return (
        <select
          className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
          value={form[col] ?? ''}
          onChange={e => setForm(f => ({ ...f, [col]: e.target.value }))}
        >
          <option value="">—</option>
          {CONTINENTS.filter(c => c.value).map(c => (
            <option key={c.value} value={c.value}>{c.label} ({c.value})</option>
          ))}
        </select>
      )
    }

    if (col === 'iso_country') {
      return (
        <CountrySelectBase
          value={form[col] ?? ''}
          onChange={v => setForm(f => ({ ...f, [col]: v }))}
          countries={countries}
        />
      )
    }

    return (
      <Input
        id={col}
        type={numeric ? 'number' : 'text'}
        value={form[col] ?? ''}
        disabled={isPk && !!editing}
        onChange={e => setForm(f => ({ ...f, [col]: e.target.value }))}
      />
    )
  }

  return (
    <div className="space-y-4">
      {/* 标题 + 搜索（同一行） */}
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold">机场数据库</h1>
        <div className="flex items-center gap-2">
          <div className="relative w-64">
            <IconSearch className="absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="搜索标识码、名称、IATA…"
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
          value={fContinent}
          onChange={e => setFContinent(e.target.value)}
        >
          {CONTINENTS.map(c => (
            <option key={c.value} value={c.value}>{c.label}</option>
          ))}
        </NativeSelect>

        <CountrySelectBase
          value={fCountry}
          onChange={v => setFCountry(v)}
          countries={countries}
          placeholder="全部国家"
        />

        <NativeSelect
          value={fType}
          onChange={e => setFType(e.target.value)}
        >
          {TYPE_OPTIONS.map(t => (
            <option key={t.value} value={t.value}>{t.label}</option>
          ))}
        </NativeSelect>

        <NativeSelect
          value={fHasIATA}
          onChange={e => setFHasIATA(e.target.value)}
        >
          <option value="">IATA 不限</option>
          <option value="1">有 IATA</option>
          <option value="0">无 IATA</option>
        </NativeSelect>

        <NativeSelect
          value={fHasICAO}
          onChange={e => setFHasICAO(e.target.value)}
        >
          <option value="">ICAO 不限</option>
          <option value="1">有 ICAO</option>
          <option value="0">无 ICAO</option>
        </NativeSelect>

        {(fContinent || fCountry || fType || fHasIATA || fHasICAO) && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => { setFContinent(''); setFCountry(''); setFType(''); setFHasIATA(''); setFHasICAO('') }}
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
                  <TableCell className="whitespace-nowrap font-mono text-xs">{row.ident || '—'}</TableCell>
                  <TableCell className="whitespace-nowrap">
                    {row.type ? (
                      <Badge variant="outline">{TYPE_LABELS[row.type] || row.type}</Badge>
                    ) : <span className="text-muted-foreground">—</span>}
                  </TableCell>
                  <TableCell className="whitespace-nowrap max-w-[200px] truncate" title={row.name}>
                    {row.home_link ? (
                      <a href={row.home_link} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline inline-flex items-center gap-0.5">
                        {row.name}
                        <IconExternalLink className="h-3 w-3 shrink-0" />
                      </a>
                    ) : (row.name || '—')}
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
                    {row.iso_country ? (countryMap[row.iso_country] || row.iso_country) : <span className="text-muted-foreground">—</span>}
                  </TableCell>
                  <TableCell className="whitespace-nowrap max-w-[120px] truncate" title={row.municipality}>
                    {row.municipality || <span className="text-muted-foreground">—</span>}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    {row.scheduled_service === 1
                      ? <Badge>是</Badge>
                      : <Badge variant="outline">否</Badge>}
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
            <DialogTitle>{editing ? `编辑机场 — ${editing.ident}` : '新增机场'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-x-4 gap-y-3">
              {/* 左列 */}
              {EDIT_COLS_LEFT.map(col => (
                <div key={col} className="space-y-1.5">
                  <Label htmlFor={col} className="text-xs">
                    {COL_LABELS[col] || col}
                  </Label>
                  {renderFormField(col)}
                </div>
              ))}
              {/* 右列 */}
              {EDIT_COLS_RIGHT.map(col => (
                <div key={col} className="space-y-1.5">
                  <Label htmlFor={col} className="text-xs">
                    {COL_LABELS[col] || col}
                  </Label>
                  {renderFormField(col)}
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
