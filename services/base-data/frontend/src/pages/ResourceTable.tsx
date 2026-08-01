import { useState, useEffect, useMemo } from 'react'
import { useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { Plus, Pencil, Trash2, Search, ChevronLeft, ChevronRight, Loader2 } from 'lucide-react'
import { api, ApiError, type ResourceInfo, type FieldInfo } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from '@/components/ui/dialog'

// 自动管理的字段，不在表单中显示
const AUTO_FIELDS = new Set(['updated_at', 'created_at'])

/** 从 fields 元数据推断列的输入类型 */
function getFieldType(col: string, fields: FieldInfo[]): string {
  const exact = fields.find(f => f.name === col)
  if (exact) return exact.type
  // 处理合并字段如 "lat/lng"
  const combined = fields.find(f => f.name.split('/').includes(col))
  return combined?.type || 'TEXT'
}

function isNumeric(type: string) {
  return /INTEGER|INT|REAL|FLOAT|DOUBLE|NUMERIC/i.test(type)
}

export default function ResourceTable() {
  const { resource = '' } = useParams()
  const [info, setInfo] = useState<ResourceInfo | null>(null)
  const [rows, setRows] = useState<any[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [limit] = useState(50)
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(false)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<any>(null)
  const [form, setForm] = useState<Record<string, any>>({})

  // 获取 docs 元数据（缓存一次）
  useEffect(() => {
    api.docs().then(r => {
      setInfo(r.resources[resource] || null)
    })
  }, [])

  // 列表加载
  useEffect(() => {
    if (!info) return
    setLoading(true)
    api.list(resource, { page, limit, search: search || undefined })
      .then(r => { setRows(r.data); setTotal(r.total) })
      .catch(e => toast.error(e instanceof ApiError ? e.message : '加载失败'))
      .finally(() => setLoading(false))
  }, [resource, info, page, limit, search])

  // resource 变化时重置
  useEffect(() => { setPage(1); setSearch('') }, [resource])

  const formCols = useMemo(() => {
    if (!info) return []
    return info.cols.filter(c => !AUTO_FIELDS.has(c))
  }, [info])

  const totalPages = Math.ceil(total / limit)

  function openCreate() {
    setEditing(null)
    setForm({})
    setDialogOpen(true)
  }
  function openEdit(row: any) {
    setEditing(row)
    const f: Record<string, any> = {}
    formCols.forEach(c => { f[c] = row[c] ?? '' })
    setForm(f)
    setDialogOpen(true)
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    try {
      if (editing) {
        await api.update(resource, String(editing[info!.pk]), form)
        toast.success('更新成功')
      } else {
        await api.create(resource, form)
        toast.success('创建成功')
      }
      setDialogOpen(false)
      // 重新加载
      const r = await api.list(resource, { page, limit, search: search || undefined })
      setRows(r.data); setTotal(r.total)
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : '操作失败')
    }
  }

  async function handleDelete(row: any) {
    if (!confirm(`确认删除 ${info?.label}：${row[info!.pk]}？`)) return
    try {
      await api.remove(resource, String(row[info!.pk]))
      toast.success('删除成功')
      const r = await api.list(resource, { page, limit, search: search || undefined })
      setRows(r.data); setTotal(r.total)
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : '删除失败')
    }
  }

  if (!info) {
    return <div className="flex items-center gap-2 text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> 加载中…</div>
  }

  return (
    <div className="space-y-4">
      {/* 标题 + 描述 */}
      <div>
        <h1 className="text-lg font-semibold">{info.label}</h1>
        <p className="text-sm text-muted-foreground">{info.desc}</p>
      </div>

      {/* 工具栏 */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1 max-w-xs">
          <Search className="absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder={`搜索 ${info.search.join(', ')}…`}
            value={search}
            onChange={e => { setSearch(e.target.value); setPage(1) }}
            className="pl-8"
          />
        </div>
        <Button onClick={openCreate} size="sm">
          <Plus className="mr-1 h-4 w-4" />
          新增
        </Button>
      </div>

      {/* 表格 */}
      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              {info.cols.map(c => (
                <TableHead key={c} className="whitespace-nowrap">
                  {c}
                  {c === info.pk && <Badge variant="secondary" className="ml-1">PK</Badge>}
                </TableHead>
              ))}
              <TableHead className="text-right">操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={info.cols.length + 1} className="h-24 text-center text-muted-foreground">
                  <Loader2 className="mx-auto h-4 w-4 animate-spin" />
                </TableCell>
              </TableRow>
            ) : rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={info.cols.length + 1} className="h-24 text-center text-muted-foreground">
                  暂无数据
                </TableCell>
              </TableRow>
            ) : (
              rows.map((row, i) => (
                <TableRow key={i}>
                  {info.cols.map(c => (
                    <TableCell key={c} className="whitespace-nowrap max-w-[200px] truncate" title={String(row[c] ?? '')}>
                      {row[c] === null || row[c] === undefined
                        ? <span className="text-muted-foreground">—</span>
                        : String(row[c])}
                    </TableCell>
                  ))}
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-1">
                      <Button variant="ghost" size="icon" onClick={() => openEdit(row)} title="编辑">
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="icon" onClick={() => handleDelete(row)} title="删除">
                        <Trash2 className="h-4 w-4 text-destructive" />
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
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span>{page} / {totalPages || 1}</span>
          <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* 新增/编辑 Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? `编辑${info.label}` : `新增${info.label}`}</DialogTitle>
            <DialogDescription>{info.desc}</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            {formCols.map(col => {
              const type = getFieldType(col, info.fields)
              const isPk = col === info.pk
              const numeric = isNumeric(type)
              return (
                <div key={col} className="space-y-2">
                  <Label htmlFor={col}>
                    {col}
                    {isPk && <Badge variant="secondary" className="ml-1">PK</Badge>}
                    <span className="ml-1 text-xs text-muted-foreground">{type}</span>
                  </Label>
                  <Input
                    id={col}
                    type={numeric ? 'number' : 'text'}
                    step={numeric && /REAL|FLOAT|DOUBLE/i.test(type) ? 'any' : undefined}
                    value={form[col] ?? ''}
                    disabled={isPk && !!editing}
                    onChange={e => setForm(f => ({ ...f, [col]: e.target.value }))}
                  />
                </div>
              )
            })}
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
