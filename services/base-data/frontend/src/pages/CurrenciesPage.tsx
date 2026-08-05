import { useState, useEffect } from 'react'
import { toast } from 'sonner'
import {
  IconSearch, IconChevronLeft, IconChevronRight, IconLoader2, IconPencil,
} from '@tabler/icons-react'
import { api, ApiError } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import ResourceTable from './ResourceTable'

/** 货币国旗 URL：简化圆形国旗（circle-flags）。EUR→eu；其余取 flag_code 或第一个国家码 */
function flagUrl(row: any): string | null {
  const fc = row.flag_code
    || (row.code === 'EUR' ? 'eu' : (row.country_codes || '').split(',')[0])
  return fc ? `https://hatscripts.github.io/circle-flags/flags/${fc.toLowerCase()}.svg` : null
}

/** 货币代码 tab — 自定义表格展示 */
function CurrenciesTab() {
  const [rows, setRows] = useState<any[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [limit] = useState(50)
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(false)
  const [fHasRate, setFHasRate] = useState('')
  const [editOpen, setEditOpen] = useState(false)
  const [editRow, setEditRow] = useState<any>(null)
  const [flagCode, setFlagCode] = useState('')

  async function reload() {
    const params: Record<string, any> = { page, limit, search: search || undefined }
    if (fHasRate) params.has_rate = fHasRate
    const r = await api.list('currencies', params)
    setRows(r.data); setTotal(r.total)
  }

  useEffect(() => {
    setLoading(true)
    reload()
      .catch(e => toast.error(e instanceof ApiError ? e.message : '加载失败'))
      .finally(() => setLoading(false))
  }, [page, limit, search, fHasRate])

  const totalPages = Math.ceil(total / limit)

  function openEdit(row: any) {
    setEditRow(row)
    setFlagCode(row.flag_code || '')
    setEditOpen(true)
  }

  async function handleSaveFlag(e: React.FormEvent) {
    e.preventDefault()
    if (!editRow) return
    try {
      await api.update('currencies', String(editRow.code), { flag_code: flagCode || null })
      toast.success('国旗代码已更新')
      setEditOpen(false)
      await reload()
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : '更新失败')
    }
  }

  return (
    <div className="space-y-4">
      {/* 工具栏 */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px] max-w-xs">
          <IconSearch className="absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="搜索代码、货币名、国家…"
            value={search}
            onChange={e => { setSearch(e.target.value); setPage(1) }}
            className="pl-8"
          />
        </div>
        <select
          value={fHasRate}
          onChange={e => { setFHasRate(e.target.value); setPage(1) }}
          className="h-9 rounded-md border border-input bg-background px-3 text-sm"
        >
          <option value="">全部货币</option>
          <option value="1">有汇率数据</option>
          <option value="0">无汇率数据</option>
        </select>
      </div>

      {/* 表格 */}
      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>国旗</TableHead>
              <TableHead>代码</TableHead>
              <TableHead>数字代码</TableHead>
              <TableHead>中文名</TableHead>
              <TableHead>英文名</TableHead>
              <TableHead>符号</TableHead>
              <TableHead>小数位</TableHead>
              <TableHead>使用国家</TableHead>
              <TableHead>汇率</TableHead>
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
            ) : rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={10} className="h-24 text-center text-muted-foreground">暂无数据</TableCell>
              </TableRow>
            ) : (
              rows.map(row => {
                const url = flagUrl(row)
                return (
                  <TableRow key={row.code}>
                    <TableCell className="whitespace-nowrap">
                      {url
                        ? <img src={url} alt={row.code} className="h-5 w-5 rounded-full" loading="lazy" />
                        : <span className="text-muted-foreground">—</span>}
                    </TableCell>
                    <TableCell className="whitespace-nowrap font-mono font-medium">{row.code}</TableCell>
                    <TableCell className="whitespace-nowrap font-mono text-muted-foreground">{row.numeric_code || '—'}</TableCell>
                    <TableCell className="whitespace-nowrap">{row.name_zh || '—'}</TableCell>
                    <TableCell className="whitespace-nowrap text-muted-foreground">{row.name || '—'}</TableCell>
                    <TableCell className="whitespace-nowrap">{row.symbol || '—'}</TableCell>
                    <TableCell className="whitespace-nowrap text-muted-foreground">{row.minor_unit ?? '—'}</TableCell>
                    <TableCell className="max-w-[300px] truncate text-sm text-muted-foreground" title={row.countries || ''}>
                      {row.countries || '—'}
                    </TableCell>
                    <TableCell>
                      {row.has_rate === 1
                        ? <Badge>有</Badge>
                        : <Badge variant="outline">无</Badge>}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button variant="ghost" size="icon" onClick={() => openEdit(row)} title="编辑国旗代码">
                        <IconPencil className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                )
              })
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

      {/* 编辑国旗代码 */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>编辑国旗代码 · {editRow?.code}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveFlag} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="flag_code">国旗代码</Label>
              <Input
                id="flag_code"
                placeholder="如 us / cn / eu；留空则回退到默认（EUR→eu，其余取第一个国家）"
                value={flagCode}
                onChange={e => setFlagCode(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                ISO α2 小写。EUR 默认 eu（欧盟旗）。多国共用货币默认取第一个使用国家，可在此覆盖。
              </p>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setEditOpen(false)}>取消</Button>
              <Button type="submit">保存</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}

export default function CurrenciesPage() {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold">货币数据库</h1>
        <p className="text-sm text-muted-foreground">
          ISO 4217 货币代码 + 参考汇率（欧洲央行数据，每日更新）
        </p>
      </div>

      <Tabs defaultValue="currencies">
        <TabsList>
          <TabsTrigger value="currencies">货币代码</TabsTrigger>
          <TabsTrigger value="rates">汇率</TabsTrigger>
        </TabsList>
        <TabsContent value="currencies" className="pt-4">
          <CurrenciesTab />
        </TabsContent>
        <TabsContent value="rates" className="pt-4">
          <ResourceTable resource="exchange_rates" />
        </TabsContent>
      </Tabs>
    </div>
  )
}
