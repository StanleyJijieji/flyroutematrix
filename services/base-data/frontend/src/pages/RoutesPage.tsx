import { useState, useEffect, useMemo } from 'react'
import { toast } from 'sonner'
import { IconSearch, IconChevronLeft, IconChevronRight, IconLoader2 } from '@tabler/icons-react'
import { api, ApiError } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table'
import { NativeSelect } from '@/components/ui/native-select'

const RESOURCE = 'routes'

export default function RoutesPage() {
  const [rows, setRows] = useState<any[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [limit] = useState(50)
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(false)

  // 筛选
  const [fCodeshare, setFCodeshare] = useState('')

  // 航司/机场/机型名称缓存
  const [airlineMap, setAirlineMap] = useState<Record<string, {name: string, name_zh: string}>>({})
  const [airportMap, setAirportMap] = useState<Record<string, {name: string, name_zh: string}>>({})
  const [planeMap, setPlaneMap] = useState<Record<string, {name: string, name_zh: string}>>({})

  useEffect(() => {
    // 预加载航司名称（按 IATA 索引）
    api.list('airlines', { limit: 10000 }).then(r => {
      const m: Record<string, {name: string, name_zh: string}> = {}
      r.data.forEach((a: any) => {
        if (a.iata) m[a.iata] = { name: a.name, name_zh: a.name_zh || '' }
      })
      setAirlineMap(m)
    }).catch(() => {})

    // 预加载机场名称（只加载有 IATA 代码的机场）
    api.list('airports', { limit: 10000, iata_code__notnull: '1' }).then(r => {
      const m: Record<string, {name: string, name_zh: string}> = {}
      r.data.forEach((a: any) => {
        if (a.iata_code) m[a.iata_code] = { name: a.name, name_zh: a.name_zh || '' }
      })
      setAirportMap(m)
    }).catch(() => {})

    // 预加载机型名称（按 IATA 代码索引）
    api.list('planes', { limit: 500 }).then(r => {
      const m: Record<string, {name: string, name_zh: string}> = {}
      r.data.forEach((p: any) => {
        if (p.iata_code) m[p.iata_code] = { name: p.name, name_zh: p.name_zh || '' }
      })
      setPlaneMap(m)
    }).catch(() => {})
  }, [])

  const mapsReady = Object.keys(airlineMap).length > 0

  // 将名称搜索转换为字段精确过滤
  // 返回 { type: 'airline'|'airport'|'plane'|'raw', code: string }
  function resolveSearch(term: string): { type: string; code: string } | null {
    if (!term.trim()) return null
    const trimmed = term.trim()
    const lower = trimmed.toLowerCase()

    // 检查航司
    for (const [code, a] of Object.entries(airlineMap)) {
      if (code.toLowerCase() === lower) return { type: 'airline', code }
      if (a.name_zh && a.name_zh.includes(trimmed)) return { type: 'airline', code }
      if (a.name && a.name.toLowerCase().includes(lower)) return { type: 'airline', code }
    }

    // 检查机场
    for (const [code, a] of Object.entries(airportMap)) {
      if (code.toLowerCase() === lower) return { type: 'airport', code }
      if (a.name_zh && a.name_zh.includes(trimmed)) return { type: 'airport', code }
      if (a.name && a.name.toLowerCase().includes(lower)) return { type: 'airport', code }
    }

    // 检查机型
    for (const [code, p] of Object.entries(planeMap)) {
      if (code.toLowerCase() === lower) return { type: 'plane', code }
      if (p.name_zh && p.name_zh.includes(trimmed)) return { type: 'plane', code }
      if (p.name && p.name.toLowerCase().includes(lower)) return { type: 'plane', code }
    }

    // 未匹配到名称，按原始输入搜索代码
    return { type: 'raw', code: trimmed }
  }

  const queryParams = useMemo(() => {
    const params: Record<string, any> = { page, limit }

    if (search && mapsReady) {
      const resolved = resolveSearch(search)
      if (resolved) {
        if (resolved.type === 'airline') {
          // 航司：用精确过滤，避免误匹配机场/机型
          params.airline_code = resolved.code
        } else {
          // 机场/机型/原始代码：用 search（LIKE 匹配 source_airport/dest_airport/equipment）
          params.search = resolved.code
        }
      }
    } else if (search) {
      params.search = search
    }

    if (fCodeshare === '1') params.codeshare__notnull = '1'
    if (fCodeshare === '0') params.codeshare__null = '1'
    return params
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, limit, search, fCodeshare, mapsReady])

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

  useEffect(() => { setPage(1) }, [search, fCodeshare])

  const totalPages = Math.ceil(total / limit)

  function formatAirline(code: string) {
    const a = airlineMap[code]
    if (!a) return code
    if (a.name_zh) return `${a.name_zh}-${a.name} (${code})`
    return `${a.name} (${code})`
  }

  function formatAirport(code: string) {
    const a = airportMap[code]
    if (!a) return code
    if (a.name_zh) return `${a.name_zh}-${a.name} (${code})`
    return `${a.name} (${code})`
  }

  function formatEquipment(equipment: string) {
    if (!equipment) return '—'
    const codes = equipment.trim().split(/\s+/)
    return codes.map(code => {
      const p = planeMap[code]
      if (!p) return code
      if (p.name_zh) return `${p.name_zh}-${p.name} (${code})`
      return `${p.name} (${code})`
    }).join('、')
  }

  return (
    <div className="space-y-4">
      {/* 标题 + 搜索 */}
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold">历史航线</h1>
        <div className="flex items-center gap-2">
          <div className="relative w-72">
            <IconSearch className="absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="搜索航司/机场名称或代码…"
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="pl-8"
            />
          </div>
        </div>
      </div>

      {/* 筛选项 */}
      <div className="flex flex-wrap items-center gap-2">
        <NativeSelect value={fCodeshare} onChange={e => setFCodeshare(e.target.value)}>
          <option value="">代码共享不限</option>
          <option value="1">代码共享</option>
          <option value="0">直飞</option>
        </NativeSelect>
        {fCodeshare && (
          <Button variant="ghost" size="sm" onClick={() => setFCodeshare('')}>清除筛选</Button>
        )}
      </div>

      {/* 表格 */}
      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="whitespace-nowrap">航司</TableHead>
              <TableHead className="whitespace-nowrap">出发机场</TableHead>
              <TableHead className="whitespace-nowrap">到达机场</TableHead>
              <TableHead className="whitespace-nowrap">代码共享</TableHead>
              <TableHead className="whitespace-nowrap">经停</TableHead>
              <TableHead className="whitespace-nowrap">机型</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={6} className="h-24 text-center text-muted-foreground">
                  <IconLoader2 className="mx-auto h-4 w-4 animate-spin" />
                </TableCell>
              </TableRow>
            ) : rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="h-24 text-center text-muted-foreground">暂无数据</TableCell>
              </TableRow>
            ) : (
              rows.map(row => (
                <TableRow key={row.id}>
                  <TableCell className="whitespace-nowrap text-xs">
                    {formatAirline(row.airline_code)}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-xs">
                    {formatAirport(row.source_airport)}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-xs">
                    {formatAirport(row.dest_airport)}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    {row.codeshare ? <Badge variant="secondary">代码共享</Badge> : <Badge>直飞</Badge>}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-xs">{row.stops}</TableCell>
                  <TableCell className="whitespace-nowrap text-xs">
                    {formatEquipment(row.equipment)}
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
