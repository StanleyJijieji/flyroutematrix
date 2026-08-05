import { useState, useEffect, useMemo, useRef } from 'react'
import { toast } from 'sonner'
import { IconSearch, IconChevronLeft, IconChevronRight, IconLoader2, IconFilterX, IconX } from '@tabler/icons-react'
import { api, ApiError } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table'
import { NativeSelect } from '@/components/ui/native-select'

const RESOURCE = 'flight_schedules'

const SOURCE_LABELS: Record<string, string> = {
  '国内': '国内', '国际': '国际', '港澳台': '港澳台',
  '飞越': '飞越', '外国定期': '外国定期', '港澳台定期': '港澳台定期',
}

// 起飞时段：全天拆为6段
const TIME_SLOTS = [
  { value: '', label: '起飞时段不限' },
  { value: '0', label: '红眼 00:00-04:00', start: 0, end: 4 },
  { value: '1', label: '早班 04:00-08:00', start: 4, end: 8 },
  { value: '2', label: '上午 08:00-12:00', start: 8, end: 12 },
  { value: '3', label: '下午 12:00-16:00', start: 12, end: 16 },
  { value: '4', label: '傍晚 16:00-20:00', start: 16, end: 20 },
  { value: '5', label: '夜间 20:00-24:00', start: 20, end: 24 },
]

// ---- 可搜索下拉选择器 ----
interface SearchableOption { code: string; label: string }
interface SearchableSelectProps {
  placeholder: string
  options: SearchableOption[]
  value: string
  onChange: (code: string) => void
}
function SearchableSelect({ placeholder, options, value, onChange }: SearchableSelectProps) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false)
        setQuery('')
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const selected = options.find(o => o.code === value)
  const lowerQuery = query.toLowerCase().trim()
  const filtered = lowerQuery
    ? options.filter(o =>
        o.label.toLowerCase().includes(lowerQuery) ||
        o.code.toLowerCase().includes(lowerQuery)
      )
    : options

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="flex h-9 w-full items-center justify-between gap-1 rounded-md border border-input bg-background px-3 text-xs hover:bg-muted/50"
      >
        <span className={selected ? '' : 'text-muted-foreground'}>
          {selected ? selected.label : placeholder}
        </span>
        {selected && (
          <IconX
            className="h-3 w-3 shrink-0 text-muted-foreground hover:text-foreground"
            onClick={(e) => { e.stopPropagation(); onChange(''); setOpen(false) }}
          />
        )}
      </button>
      {open && (
        <div className="absolute z-50 mt-1 w-64 rounded-md border bg-popover shadow-md">
          <div className="p-2 border-b">
            <Input
              autoFocus
              placeholder="输入中英文搜索…"
              value={query}
              onChange={e => setQuery(e.target.value)}
              className="h-8 text-xs"
            />
          </div>
          <div className="max-h-60 overflow-y-auto">
            {filtered.length === 0 ? (
              <div className="px-3 py-2 text-xs text-muted-foreground">无匹配结果</div>
            ) : (
              filtered.slice(0, 200).map(o => (
                <button
                  key={o.code}
                  type="button"
                  onClick={() => { onChange(o.code); setOpen(false); setQuery('') }}
                  className={`flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left text-xs hover:bg-muted ${
                    o.code === value ? 'bg-muted font-medium' : ''
                  }`}
                >
                  <span className="truncate">{o.label}</span>
                  <span className="shrink-0 text-muted-foreground">{o.code}</span>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export default function FlightSchedulesPage() {
  const [rows, setRows] = useState<any[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [limit] = useState(50)
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(false)

  // 筛选项
  const [fAirline, setFAirline] = useState('')
  const [fDepAirport, setFDepAirport] = useState('')
  const [fArrAirport, setFArrAirport] = useState('')
  const [fTimeSlot, setFTimeSlot] = useState('')
  const [fSource, setFSource] = useState('')
  const [fSegment, setFSegment] = useState('')
  const [fDays, setFDays] = useState<string[]>([])

  // 下拉选项数据（从航班数据中提取去重）
  const [airlineOptions, setAirlineOptions] = useState<SearchableOption[]>([])
  const [depAirportOptions, setDepAirportOptions] = useState<SearchableOption[]>([])
  const [arrAirportOptions, setArrAirportOptions] = useState<SearchableOption[]>([])

  // 页面加载时从航班数据提取去重的航司/机场列表
  useEffect(() => {
    api.list(RESOURCE, { limit: 10000 }).then(r => {
      // 提取航司
      const airlineMap = new Map<string, SearchableOption>()
      const depMap = new Map<string, SearchableOption>()
      const arrMap = new Map<string, SearchableOption>()
      for (const row of r.data) {
        if (row.airline_code && !airlineMap.has(row.airline_code)) {
          const zh = row.airline_name_zh || ''
          const en = row.airline_name || ''
          airlineMap.set(row.airline_code, {
            code: row.airline_code,
            label: zh ? `${zh}-${en}` : (en || row.airline_code),
          })
        }
        if (row.dep_airport && !depMap.has(row.dep_airport)) {
          const zh = row.dep_airport_name_zh || ''
          const en = row.dep_airport_name || ''
          depMap.set(row.dep_airport, {
            code: row.dep_airport,
            label: zh ? `${zh}-${en}` : (en || row.dep_airport),
          })
        }
        if (row.arr_airport && !arrMap.has(row.arr_airport)) {
          const zh = row.arr_airport_name_zh || ''
          const en = row.arr_airport_name || ''
          arrMap.set(row.arr_airport, {
            code: row.arr_airport,
            label: zh ? `${zh}-${en}` : (en || row.arr_airport),
          })
        }
      }
      // 按中文/英文名排序
      const sortByLabel = (a: SearchableOption, b: SearchableOption) => a.label.localeCompare(b.label, 'zh')
      setAirlineOptions(Array.from(airlineMap.values()).sort(sortByLabel))
      setDepAirportOptions(Array.from(depMap.values()).sort(sortByLabel))
      setArrAirportOptions(Array.from(arrMap.values()).sort(sortByLabel))
    }).catch(() => {})
  }, [])

  // 搜索防抖
  const [searchDebounced, setSearchDebounced] = useState('')
  useEffect(() => {
    const t = setTimeout(() => setSearchDebounced(search), 300)
    return () => clearTimeout(t)
  }, [search])

  const queryParams = useMemo(() => {
    const params: Record<string, any> = { page, limit }
    if (searchDebounced) params.search = searchDebounced
    if (fAirline) params.airline_code = fAirline
    if (fDepAirport) params.dep_airport = fDepAirport
    if (fArrAirport) params.arr_airport = fArrAirport
    if (fSource) params.source = fSource
    if (fSegment) params.segment_no = fSegment
    if (fDays.length) params.days_of_week__in = fDays.join(',')
    return params
  }, [page, limit, searchDebounced, fAirline, fDepAirport, fArrAirport, fSource, fSegment, fDays])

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

  useEffect(() => { setPage(1) }, [searchDebounced, fAirline, fDepAirport, fArrAirport, fSource, fSegment, fDays])

  // 起飞时段客户端过滤
  const filteredRows = useMemo(() => {
    if (!fTimeSlot) return rows
    const slot = TIME_SLOTS[parseInt(fTimeSlot) + 1]
    if (!slot) return rows
    return rows.filter(r => {
      if (!r.dep_time) return false
      const h = parseInt(r.dep_time.slice(0, 2))
      return h >= (slot.start ?? 0) && h < (slot.end ?? 24)
    })
  }, [rows, fTimeSlot])

  const totalPages = Math.ceil(total / limit)

  function formatAirline(row: any) {
    if (row.airline_name_zh) return `${row.airline_name_zh}-${row.airline_name} (${row.airline_code || ''})`
    if (row.airline_name) return `${row.airline_name} (${row.airline_code || ''})`
    return row.airline_code || '—'
  }

  function formatAirport(row: any, prefix: 'dep' | 'arr') {
    const name = row[`${prefix}_airport_name`]
    const nameZh = row[`${prefix}_airport_name_zh`]
    const code = row[`${prefix}_airport`]
    if (nameZh) return `${nameZh}-${name} (${code})`
    if (name) return `${name} (${code})`
    return code || '—'
  }

  function formatAircraft(row: any) {
    if (row.aircraft_name_zh) return `${row.aircraft_name_zh}-${row.aircraft_name} (${row.aircraft_type})`
    if (row.aircraft_name) return `${row.aircraft_name} (${row.aircraft_type})`
    return row.aircraft_type || '—'
  }

  function formatDays(days: string) {
    if (!days) return '—'
    const dayNames = ['', '一', '二', '三', '四', '五', '六', '日']
    return days.split(',').map(d => dayNames[parseInt(d)] || d).join('、')
  }

  function formatDuration(mins: number | null) {
    if (!mins) return '—'
    const h = Math.floor(mins / 60)
    const m = mins % 60
    return m > 0 ? `${h}h${m}m` : `${h}h`
  }

  function toggleDay(day: string) {
    setFDays(prev => prev.includes(day) ? prev.filter(d => d !== day) : [...prev, day])
  }

  function clearAllFilters() {
    setFAirline(''); setFDepAirport(''); setFArrAirport('')
    setFTimeSlot(''); setFSource(''); setFSegment(''); setFDays([])
  }

  const hasFilters = fAirline || fDepAirport || fArrAirport || fTimeSlot || fSource || fSegment || fDays.length

  return (
    <div className="space-y-4">
      {/* 标题 + 搜索 */}
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold">航班规划数据</h1>
        <div className="flex items-center gap-2">
          <div className="relative w-80">
            <IconSearch className="absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="搜索航班号、航司、机场中文名…"
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="pl-8"
            />
          </div>
        </div>
      </div>

      {/* 筛选区 */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="w-48">
          <SearchableSelect
            placeholder="选择航司"
            options={airlineOptions}
            value={fAirline}
            onChange={setFAirline}
          />
        </div>
        <div className="w-48">
          <SearchableSelect
            placeholder="出发机场"
            options={depAirportOptions}
            value={fDepAirport}
            onChange={setFDepAirport}
          />
        </div>
        <div className="w-48">
          <SearchableSelect
            placeholder="到达机场"
            options={arrAirportOptions}
            value={fArrAirport}
            onChange={setFArrAirport}
          />
        </div>
        <NativeSelect value={fTimeSlot} onChange={e => setFTimeSlot(e.target.value)} className="h-9">
          {TIME_SLOTS.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
        </NativeSelect>
        <NativeSelect value={fSource} onChange={e => setFSource(e.target.value)} className="h-9">
          <option value="">数据类型不限</option>
          {Object.entries(SOURCE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </NativeSelect>
        <NativeSelect value={fSegment} onChange={e => setFSegment(e.target.value)} className="h-9">
          <option value="">航段不限</option>
          <option value="1">第1段</option>
          <option value="2">第2段</option>
          <option value="3">第3段</option>
          <option value="4">第4段</option>
        </NativeSelect>
        {/* 班期多选 */}
        <div className="flex items-center gap-1">
          <span className="text-xs text-muted-foreground">班期</span>
          {['1','2','3','4','5','6','7'].map(d => (
            <button
              key={d}
              type="button"
              onClick={() => toggleDay(d)}
              className={`h-7 w-7 rounded text-xs font-medium transition-colors ${
                fDays.includes(d)
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-muted text-muted-foreground hover:bg-muted/80'
              }`}
            >
              {['一','二','三','四','五','六','日'][parseInt(d)-1]}
            </button>
          ))}
        </div>
        {hasFilters && (
          <Button variant="ghost" size="sm" onClick={clearAllFilters} className="h-9">
            <IconFilterX className="h-4 w-4 mr-1" />清除
          </Button>
        )}
      </div>

      {/* 表格 */}
      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="whitespace-nowrap">航班号</TableHead>
              <TableHead className="whitespace-nowrap">航司</TableHead>
              <TableHead className="whitespace-nowrap">机型</TableHead>
              <TableHead className="whitespace-nowrap">出发机场</TableHead>
              <TableHead className="whitespace-nowrap">到达机场</TableHead>
              <TableHead className="whitespace-nowrap">起飞</TableHead>
              <TableHead className="whitespace-nowrap">到达</TableHead>
              <TableHead className="whitespace-nowrap">航程</TableHead>
              <TableHead className="whitespace-nowrap">班期</TableHead>
              <TableHead className="whitespace-nowrap">有效期</TableHead>
              <TableHead className="whitespace-nowrap">来源</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={11} className="h-24 text-center text-muted-foreground">
                  <IconLoader2 className="mx-auto h-4 w-4 animate-spin" />
                </TableCell>
              </TableRow>
            ) : filteredRows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={11} className="h-24 text-center text-muted-foreground">暂无数据</TableCell>
              </TableRow>
            ) : (
              filteredRows.map(row => (
                <TableRow key={row.id}>
                  <TableCell className="whitespace-nowrap text-xs font-medium">
                    {row.flight_no}
                    {row.segment_no > 1 && <span className="text-muted-foreground"> #{row.segment_no}</span>}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-xs">{formatAirline(row)}</TableCell>
                  <TableCell className="whitespace-nowrap text-xs">{formatAircraft(row)}</TableCell>
                  <TableCell className="whitespace-nowrap text-xs">{formatAirport(row, 'dep')}</TableCell>
                  <TableCell className="whitespace-nowrap text-xs">{formatAirport(row, 'arr')}</TableCell>
                  <TableCell className="whitespace-nowrap text-xs">{row.dep_time || '—'}</TableCell>
                  <TableCell className="whitespace-nowrap text-xs">{row.arr_time || '—'}</TableCell>
                  <TableCell className="whitespace-nowrap text-xs text-muted-foreground">{formatDuration(row.flight_duration)}</TableCell>
                  <TableCell className="whitespace-nowrap text-xs">{formatDays(row.days_of_week)}</TableCell>
                  <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                    {row.effective_from || '—'} ~ {row.effective_to || '—'}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    <Badge variant="secondary">{SOURCE_LABELS[row.source] || row.source}</Badge>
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
