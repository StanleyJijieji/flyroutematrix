import { useState, useEffect } from 'react'
import { toast } from 'sonner'
import {
  IconSearch, IconChevronLeft, IconChevronRight, IconLoader2,
} from '@tabler/icons-react'
import { api, ApiError } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import ResourceTable from './ResourceTable'

/** 货币代码 tab — 自定义表格展示 */
function CurrenciesTab() {
  const [rows, setRows] = useState<any[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [limit] = useState(50)
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(false)
  const [fHasRate, setFHasRate] = useState('')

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
              <TableHead>代码</TableHead>
              <TableHead>数字代码</TableHead>
              <TableHead>中文名</TableHead>
              <TableHead>英文名</TableHead>
              <TableHead>符号</TableHead>
              <TableHead>小数位</TableHead>
              <TableHead>使用国家</TableHead>
              <TableHead>汇率</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={8} className="h-24 text-center text-muted-foreground">
                  <IconLoader2 className="mx-auto h-4 w-4 animate-spin" />
                </TableCell>
              </TableRow>
            ) : rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="h-24 text-center text-muted-foreground">暂无数据</TableCell>
              </TableRow>
            ) : (
              rows.map(row => (
                <TableRow key={row.code}>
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
        <TabsList className="w-full">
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
