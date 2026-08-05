import { useState, useEffect, useMemo } from 'react'
import { toast } from 'sonner'
import {
  IconPencil, IconSearch, IconChevronLeft, IconChevronRight,
  IconLoader2, IconEye, IconEyeOff, IconX,
} from '@tabler/icons-react'
import { api, ApiError } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import ResourceTable from './ResourceTable'
import { cn } from '@/lib/utils'

const RESOURCE = 'countries'

/** 展示列：中文名在前，详细信息在后 */
const DISPLAY_COLS = ['name_zh', 'name', 'code', 'alpha_3', 'capital', 'region', 'subregion', 'currency', 'phonecode', 'population', 'gdp'] as const

const COL_LABELS: Record<string, string> = {
  name_zh: '中文名',
  name: '英文名',
  code: 'α2',
  alpha_3: 'α3',
  numeric_code: '数字代码',
  capital: '首都',
  region: '大区',
  subregion: '二级区域',
  currency: '货币',
  phonecode: '电话代码',
  population: '人口',
  gdp: 'GDP(亿$)',
  is_sovereign: '主权',
  iso3166_2: 'ISO 3166-2',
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

/** 国家与地区 tab 内容 */
function CountriesTab() {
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
  // 筛选
  const [fRegion, setFRegion] = useState('')
  const [fSubregion, setFSubregion] = useState('')
  // 筛选选项
  const [regions, setRegions] = useState<any[]>([])
  const [subregions, setSubregions] = useState<any[]>([])

  // 加载大区和二级区域选项
  useEffect(() => {
    api.list('world_regions', { limit: 100 }).then(r => setRegions(r.data)).catch(() => {})
    api.list('world_subregions', { limit: 100 }).then(r => setSubregions(r.data)).catch(() => {})
  }, [])

  // 根据选中的大区过滤二级区域选项
  const filteredSubregions = useMemo(() => {
    if (!fRegion) return subregions
    return subregions.filter(s => String(s.region_id) === fRegion)
  }, [subregions, fRegion])

  async function reload() {
    const params: Record<string, any> = { page, limit, search: search || undefined }
    if (fRegion) params.region_id = fRegion
    if (fSubregion) params.subregion_id = fSubregion
    const r = await api.list(RESOURCE, params)
    setRows(r.data); setTotal(r.total)
  }

  useEffect(() => {
    setLoading(true)
    reload()
      .catch(e => toast.error(e instanceof ApiError ? e.message : '加载失败'))
      .finally(() => setLoading(false))
  }, [page, limit, search, fRegion, fSubregion])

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

  function clearFilters() {
    setFRegion('')
    setFSubregion('')
    setSearch('')
    setPage(1)
  }

  const hasFilters = search || fRegion || fSubregion

  return (
    <div className="space-y-4">
      {/* 工具栏 */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px] max-w-xs">
          <IconSearch className="absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="搜索代码、国家名、首都…"
            value={search}
            onChange={e => { setSearch(e.target.value); setPage(1) }}
            className="pl-8"
          />
        </div>
        {/* 大区筛选 */}
        <select
          value={fRegion}
          onChange={e => { setFRegion(e.target.value); setFSubregion(''); setPage(1) }}
          className="h-9 rounded-md border border-input bg-background px-3 text-sm"
        >
          <option value="">全部大区</option>
          {regions.map(r => (
            <option key={r.id} value={String(r.id)}>
              {r.name_zh ? `${r.name_zh} (${r.name})` : r.name}
            </option>
          ))}
        </select>
        {/* 二级区域筛选 */}
        <select
          value={fSubregion}
          onChange={e => { setFSubregion(e.target.value); setPage(1) }}
          className="h-9 rounded-md border border-input bg-background px-3 text-sm"
        >
          <option value="">全部二级区域</option>
          {filteredSubregions.map(s => (
            <option key={s.id} value={String(s.id)}>
              {s.name_zh ? `${s.name_zh} (${s.name})` : s.name}
            </option>
          ))}
        </select>
        {/* 清除筛选 */}
        {hasFilters && (
          <Button variant="ghost" size="sm" onClick={clearFilters} className="text-muted-foreground">
            <IconX className="mr-1 h-3.5 w-3.5" />
            清除筛选
          </Button>
        )}
        {/* 国旗样式切换 */}
        <div className="ml-auto flex items-center gap-1 rounded-md border p-0.5">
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
                  {DISPLAY_COLS.map(col => {
                    let display: string
                    const val = row[col]
                    if (val === null || val === undefined || val === '') {
                      display = '—'
                    } else if (col === 'population') {
                      display = Number(val).toLocaleString()
                    } else if (col === 'gdp') {
                      // CSV 中 gdp 单位为美元，转换为亿美元显示
                      const gdpNum = parseFloat(val)
                      display = gdpNum > 0 ? (gdpNum / 1e8).toFixed(1) : '—'
                    } else {
                      display = String(val)
                    }
                    return (
                      <TableCell key={col} className="whitespace-nowrap max-w-[200px] truncate" title={String(val ?? '')}>
                        {display === '—' ? <span className="text-muted-foreground">—</span> : display}
                      </TableCell>
                    )
                  })}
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
              {editing?.name} · 中文名、主权状态、国旗代码、可见性可编辑，其余为只读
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
              <div>
                <span className="text-muted-foreground">首都</span>
                <p className="font-medium">{editing?.capital || '—'}</p>
              </div>
              <div>
                <span className="text-muted-foreground">大区</span>
                <p className="font-medium">{editing?.region || '—'}</p>
              </div>
              <div>
                <span className="text-muted-foreground">二级区域</span>
                <p className="font-medium">{editing?.subregion || '—'}</p>
              </div>
              <div>
                <span className="text-muted-foreground">货币</span>
                <p className="font-medium">{editing?.currency || '—'}</p>
              </div>
              <div>
                <span className="text-muted-foreground">电话代码</span>
                <p className="font-mono font-medium">+{editing?.phonecode || '—'}</p>
              </div>
              <div>
                <span className="text-muted-foreground">人口</span>
                <p className="font-mono font-medium">{editing?.population ? Number(editing.population).toLocaleString() : '—'}</p>
              </div>
              <div>
                <span className="text-muted-foreground">GDP</span>
                <p className="font-mono font-medium">{editing?.gdp ? `$${(Number(editing.gdp) / 1e8).toFixed(1)} 亿` : '—'}</p>
              </div>
              <div>
                <span className="text-muted-foreground">面积(km²)</span>
                <p className="font-mono font-medium">{editing?.area_sq_km ? Number(editing.area_sq_km).toLocaleString() : '—'}</p>
              </div>
              <div>
                <span className="text-muted-foreground">顶级域名</span>
                <p className="font-mono font-medium">{editing?.tld || '—'}</p>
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

export default function CountriesPage() {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold">国家与地区</h1>
        <p className="text-sm text-muted-foreground">
          ISO 3166 标准，含国家、省级行政区、大区、二级区域
        </p>
      </div>

      <Tabs defaultValue="countries">
        <TabsList className="w-full">
          <TabsTrigger value="countries">国家地区</TabsTrigger>
          <TabsTrigger value="regions">省级行政区</TabsTrigger>
          <TabsTrigger value="world_regions">大洲</TabsTrigger>
          <TabsTrigger value="world_subregions">地理概念</TabsTrigger>
        </TabsList>
        <TabsContent value="countries" className="pt-4">
          <CountriesTab />
        </TabsContent>
        <TabsContent value="regions" className="pt-4">
          <ResourceTable resource="regions" />
        </TabsContent>
        <TabsContent value="world_regions" className="pt-4">
          <ResourceTable resource="world_regions" />
        </TabsContent>
        <TabsContent value="world_subregions" className="pt-4">
          <ResourceTable resource="world_subregions" />
        </TabsContent>
      </Tabs>
    </div>
  )
}
