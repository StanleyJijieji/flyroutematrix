import { useState, useEffect, useMemo } from 'react'
import { toast } from 'sonner'
import { IconPlus, IconPencil, IconTrash, IconSearch, IconChevronLeft, IconChevronRight, IconLoader2 } from '@tabler/icons-react'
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

const RESOURCE = 'airlines'

const DISPLAY_COLS = ['logo', 'iata', 'icao', 'name', 'name_zh', 'country_code', 'active'] as const

const COL_LABELS: Record<string, string> = {
  logo: 'Logo',
  iata: 'IATA',
  icao: 'ICAO',
  name: '名称',
  name_zh: '中文名',
  alias: '别名',
  country_code: '国家/地区',
  active: '状态',
}

const EDIT_COLS_LEFT = ['iata', 'icao', 'name', 'name_zh'] as const
const EDIT_COLS_RIGHT = ['alias', 'country_code', 'active'] as const

// Logo 类型选项
const LOGO_TYPES = [
  { value: 'radarbox_logo', label: 'RadarBox Logo' },
  { value: 'flightaware', label: 'FlightAware Logo' },
  { value: 'fr24_banner', label: 'FR24 Banner' },
  { value: 'radarbox_banner', label: 'RadarBox Banner' },
] as const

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

export default function AirlinesPage() {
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
  const [fCountry, setFCountry] = useState('')
  const [fHasIATA, setFHasIATA] = useState('')
  const [fHasICAO, setFHasICAO] = useState('')
  const [fActive, setFActive] = useState('')

  // Logo 类型筛选（默认 radarbox_logo，空字符串表示不限）
  const [logoType, setLogoType] = useState<string>('radarbox_logo')

  // 国家选项
  const [countries, setCountries] = useState<{code: string, name: string, name_zh: string}[]>([])
  const countryMap = useMemo(() => {
    const m: Record<string, string> = {}
    countries.forEach(c => { m[c.code] = c.name_zh || c.name })
    return m
  }, [countries])

  // Logo 数据：code → { logo_type → url }
  const [logoMap, setLogoMap] = useState<Record<string, Record<string, string>>>({})

  useEffect(() => {
    api.list('countries', { limit: 500 }).then(r => {
      setCountries(r.data.map((c: any) => ({ code: c.code, name: c.name, name_zh: c.name_zh || c.name })))
    }).catch(() => {})
    // 分页加载所有航司 logo
    loadAllLogos()
  }, [])

  async function loadAllLogos() {
    const allLogos: any[] = []
    let p = 1
    const pageSize = 500
    // logos 总共约 4598 条，分页加载
    while (true) {
      const r = await api.list('logos', { page: p, limit: pageSize, entity_type: 'airline' })
      allLogos.push(...r.data)
      if (allLogos.length >= r.total || r.data.length === 0) break
      p++
    }
    const m: Record<string, Record<string, string>> = {}
    for (const logo of allLogos) {
      if (!m[logo.entity_code]) m[logo.entity_code] = {}
      m[logo.entity_code][logo.logo_type] = logo.url
    }
    setLogoMap(m)
  }

  const queryParams = useMemo(() => {
    const params: Record<string, any> = { page, limit }
    if (search) params.search = search
    if (fCountry) params.country_code = fCountry
    if (fHasIATA === '1') params.iata__notnull = '1'
    if (fHasIATA === '0') params.iata__null = '1'
    if (fHasICAO === '1') params.icao__notnull = '1'
    if (fHasICAO === '0') params.icao__null = '1'
    if (fActive === '1') params.active = '1'
    if (fActive === '0') params.active = '0'
    return params
  }, [page, limit, search, fCountry, fHasIATA, fHasICAO, fActive])

  // 全量航司缓存（用于 Logo 筛选时前端过滤）
  const [allAirlines, setAllAirlines] = useState<any[] | null>(null)

  async function reload() {
    // 如果选了 Logo 类型，需要全量加载航司再前端过滤 + 分页
    if (logoType) {
      // 首次加载全部航司
      if (!allAirlines) {
        const r = await api.list(RESOURCE, { limit: 10000 })
        setAllAirlines(r.data)
        return // allAirlines 变化后会触发 re-render，下面会处理
      }
      // 按 Logo 类型过滤
      const filtered = allAirlines.filter((row: any) => {
        const logos = logoMap[row.iata] || logoMap[row.icao]
        return logos && logos[logoType]
      })
      // 同时应用其他筛选条件
      const filteredWithOther = filtered.filter((row: any) => {
        if (fCountry && row.country_code !== fCountry) return false
        if (fHasIATA === '1' && !row.iata) return false
        if (fHasIATA === '0' && row.iata) return false
        if (fHasICAO === '1' && !row.icao) return false
        if (fHasICAO === '0' && row.icao) return false
        if (fActive === '1' && row.active !== 1) return false
        if (fActive === '0' && row.active !== 0) return false
        if (search) {
          const s = search.toLowerCase()
          const hay = [row.iata, row.icao, row.name, row.name_zh, row.alias].filter(Boolean).join(' ').toLowerCase()
          if (!hay.includes(s)) return false
        }
        return true
      })
      setTotal(filteredWithOther.length)
      // 前端分页
      const start = (page - 1) * limit
      setRows(filteredWithOther.slice(start, start + limit))
    } else {
      // 无 Logo 筛选，走正常服务端分页
      const r = await api.list(RESOURCE, queryParams)
      setRows(r.data)
      setTotal(r.total)
    }
  }

  useEffect(() => {
    setLoading(true)
    reload()
      .catch(e => toast.error(e instanceof ApiError ? e.message : '加载失败'))
      .finally(() => setLoading(false))
  }, [queryParams, logoType, logoMap, allAirlines])

  useEffect(() => { setPage(1) }, [search, fCountry, fHasIATA, fHasICAO, fActive, logoType])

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
    if (!confirm(`确认删除航司：${row.iata || row.icao || ''} - ${row.name}？`)) return
    try {
      await api.remove(RESOURCE, String(row.id))
      toast.success('删除成功')
      await reload()
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : '删除失败')
    }
  }

  function renderFormField(col: string) {
    if (col === 'country_code') {
      return (
        <CountrySelectBase
          value={form[col] ?? ''}
          onChange={v => setForm(f => ({ ...f, [col]: v }))}
          countries={countries}
        />
      )
    }
    if (col === 'active') {
      return (
        <select
          className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
          value={form[col] ?? 1}
          onChange={e => setForm(f => ({ ...f, [col]: Number(e.target.value) }))}
        >
          <option value={1}>运营中</option>
          <option value={0}>停运</option>
        </select>
      )
    }
    return (
      <Input
        id={col}
        value={form[col] ?? ''}
        onChange={e => setForm(f => ({ ...f, [col]: e.target.value }))}
      />
    )
  }

  return (
    <div className="space-y-4">
      {/* 标题 + 搜索（同一行） */}
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold">航司数据库</h1>
        <div className="flex items-center gap-2">
          <div className="relative w-64">
            <IconSearch className="absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="搜索 IATA、ICAO、名称…"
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
        <CountrySelectBase
          value={fCountry}
          onChange={v => setFCountry(v)}
          countries={countries}
          placeholder="全部国家"
        />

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

        <NativeSelect
          value={fActive}
          onChange={e => setFActive(e.target.value)}
        >
          <option value="">状态不限</option>
          <option value="1">运营中</option>
          <option value="0">停运</option>
        </NativeSelect>

        <NativeSelect
          value={logoType}
          onChange={e => setLogoType(e.target.value)}
        >
          <option value="">Logo 不限</option>
          {LOGO_TYPES.map(t => (
            <option key={t.value} value={t.value}>{t.label}</option>
          ))}
        </NativeSelect>

        {(fCountry || fHasIATA || fHasICAO || fActive || logoType) && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => { setFCountry(''); setFHasIATA(''); setFHasICAO(''); setFActive(''); setLogoType('') }}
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
                  <TableCell className="whitespace-nowrap">
                    {(() => {
                      const logos = logoMap[row.iata] || logoMap[row.icao]
                      if (!logos) return <span className="text-muted-foreground text-xs">—</span>
                      const displayType = logoType || 'radarbox_logo'
                      const url = logos[displayType] || logos['radarbox_logo'] || Object.values(logos)[0]
                      return url
                        ? <img src={url} alt={row.iata || ''} className="h-6 max-w-[60px] object-contain" />
                        : <span className="text-muted-foreground text-xs">—</span>
                    })()}
                  </TableCell>
                  <TableCell className="whitespace-nowrap font-mono text-xs">
                    {row.iata || <span className="text-muted-foreground">—</span>}
                  </TableCell>
                  <TableCell className="whitespace-nowrap font-mono text-xs">
                    {row.icao || <span className="text-muted-foreground">—</span>}
                  </TableCell>
                  <TableCell className="whitespace-nowrap max-w-[200px] truncate" title={row.name}>
                    {row.name || '—'}
                  </TableCell>
                  <TableCell className="whitespace-nowrap max-w-[150px] truncate" title={row.name_zh}>
                    {row.name_zh || <span className="text-muted-foreground">—</span>}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-xs">
                    {row.country_code ? (countryMap[row.country_code] || row.country_code) : <span className="text-muted-foreground">—</span>}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    {row.active === 1
                      ? <Badge>运营中</Badge>
                      : <Badge variant="outline">停运</Badge>}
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
            <DialogTitle>{editing ? `编辑航司 — ${editing.iata || editing.icao || ''}` : '新增航司'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-x-4 gap-y-3">
              {EDIT_COLS_LEFT.map(col => (
                <div key={col} className="space-y-1.5">
                  <Label htmlFor={col} className="text-xs">
                    {COL_LABELS[col] || col}
                  </Label>
                  {renderFormField(col)}
                </div>
              ))}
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
