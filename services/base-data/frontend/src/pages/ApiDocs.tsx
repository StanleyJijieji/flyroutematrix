import { useState, useEffect } from 'react'
import { api, ApiError, type ResourceInfo } from '@/lib/api'
import { Badge } from '@/components/ui/badge'
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table'
import { Loader2 } from 'lucide-react'

export default function ApiDocs() {
  const [resources, setResources] = useState<Record<string, ResourceInfo>>({})
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api.docs()
      .then(r => setResources(r.resources))
      .catch(e => console.error(e))
      .finally(() => setLoading(false))
  }, [])

  if (loading) {
    return <div className="flex items-center gap-2 text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> 加载中…</div>
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-lg font-semibold">API 表文档</h1>
        <p className="text-sm text-muted-foreground">基础数据中心 · 各实体字段说明（对应 base.db schema 契约）</p>
      </div>

      {Object.entries(resources).map(([key, info]) => (
        <div key={key} className="space-y-2">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-semibold">{info.label}</h2>
            <Badge variant="outline">{key}</Badge>
            <span className="text-sm text-muted-foreground">table: {info.table} · pk: {info.pk}</span>
          </div>
          <p className="text-sm text-muted-foreground">{info.desc}</p>
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>字段</TableHead>
                  <TableHead>类型</TableHead>
                  <TableHead>说明</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {info.fields.map(f => (
                  <TableRow key={f.name}>
                    <TableCell className="font-mono text-xs">{f.name}</TableCell>
                    <TableCell className="font-mono text-xs">{f.type}</TableCell>
                    <TableCell className="text-sm">{f.desc}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      ))}

      <div className="space-y-2 rounded-md border p-4">
        <h2 className="text-base font-semibold">API 端点</h2>
        <div className="space-y-1 font-mono text-xs text-muted-foreground">
          <div>POST   /api/admin/login            — 登录（email, password → token）</div>
          <div>GET    /api/admin/me                — 当前登录 admin</div>
          <div>GET    /api/admin/docs              — 本文档</div>
          <div>GET    /api/admin/:resource         — 列表（?page=&limit=&search=）</div>
          <div>POST   /api/admin/:resource         — 创建</div>
          <div>PUT    /api/admin/:resource/:id     — 更新</div>
          <div>DELETE /api/admin/:resource/:id     — 删除</div>
        </div>
      </div>
    </div>
  )
}
