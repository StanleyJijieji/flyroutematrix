import { useState, useEffect } from 'react'
import { api, type ResourceInfo } from '@/lib/api'
import { Badge } from '@/components/ui/badge'
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table'
import {
  IconLoader2, IconChevronRight, IconCopy, IconCheck,
} from '@tabler/icons-react'
import { cn } from '@/lib/utils'
import { toast } from 'sonner'

// ---- 服务域名 ----
const SERVICES: Record<string, string> = {
  baseData: 'http://admin.jijieji.com',
  userCenter: 'http://user.jijieji.com',
  flyRoute: 'http://fly.jijieji.com',
}

// ---- 类型 ----
type ParamLocation = 'header' | 'query' | 'body' | 'path'
type AuthType = 'none' | 'optional' | 'jwt' | 'admin'

interface Param {
  name: string
  location: ParamLocation
  type: string
  required?: boolean
  desc: string
  example?: string
}

interface Endpoint {
  method: 'GET' | 'POST' | 'PUT' | 'DELETE'
  path: string
  desc: string
  auth: AuthType
  service: keyof typeof SERVICES
  params?: Param[]
  response: string
  exampleBody?: string
}

// ---- 接口定义 ----
const ENDPOINTS: Endpoint[] = [
  // ==================== 航线矩阵服务 ====================
  {
    method: 'GET', service: 'flyRoute', path: '/api/cities', desc: '城市列表（只读，来自 base.db）', auth: 'none',
    params: [
      { name: 'country', location: 'query', type: 'string', desc: '国家代码（如 CN、US）', example: 'CN' },
      { name: 'q', location: 'query', type: 'string', desc: '名称/代码模糊搜索', example: '北京' },
    ],
    response: '{ ok: true, data: [{ id, code, name, country_code, lat, lng, country_name }] }',
  },
  {
    method: 'GET', service: 'flyRoute', path: '/api/airports', desc: '机场列表（只读，来自 base.db）', auth: 'none',
    params: [
      { name: 'country', location: 'query', type: 'string', desc: '国家代码', example: 'CN' },
      { name: 'q', location: 'query', type: 'string', desc: '名称/IATA/城市名模糊搜索', example: 'PEK' },
      { name: 'large', location: 'query', type: 'string', desc: '=1 只返回大型机场', example: '1' },
    ],
    response: '{ ok: true, data: [{ id, iata, icao, name, lat, lng, type, scheduled_service, city_id, city_name, city_code, country_code }] }',
  },
  {
    method: 'GET', service: 'flyRoute', path: '/api/fares', desc: '票组列表', auth: 'none',
    params: [
      { name: 'type', location: 'query', type: 'string', desc: 'ow(单程) / rt(往返) / oj(开口程)', example: 'rt' },
      { name: 'origin', location: 'query', type: 'string', desc: '出发城市/机场代码', example: 'BJS' },
      { name: 'destination', location: 'query', type: 'string', desc: '到达城市/机场代码', example: 'SHA' },
    ],
    response: '{ ok: true, data: [{ id, type, origin, destination, price, currency, source, segments_json, segments }] }',
  },
  {
    method: 'POST', service: 'flyRoute', path: '/api/fares', desc: '创建票组', auth: 'none',
    params: [
      { name: 'type', location: 'body', type: 'string', required: true, desc: 'ow / rt / oj', example: 'rt' },
      { name: 'segments', location: 'body', type: 'array', required: true, desc: '航段数组，每段含 origin/dest/dep_time/arr_time 等', example: '[{"origin":"BJS","dest":"SHA","dep_time":"2024-01-01T08:00","arr_time":"2024-01-01T10:30"}]' },
      { name: 'price', location: 'body', type: 'number', required: true, desc: '价格', example: '1200' },
      { name: 'currency', location: 'body', type: 'string', desc: '默认 CNY', example: 'CNY' },
      { name: 'source', location: 'body', type: 'string', desc: '默认 manual', example: 'manual' },
    ],
    response: '{ ok: true, id: <number> }',
    exampleBody: `{
  "type": "rt",
  "segments": [
    { "origin": "BJS", "dest": "SHA", "dep_time": "2024-01-01T08:00", "arr_time": "2024-01-01T10:30" },
    { "origin": "SHA", "dest": "BJS", "dep_time": "2024-01-05T18:00", "arr_time": "2024-01-05T20:30" }
  ],
  "price": 1200,
  "currency": "CNY",
  "source": "manual"
}`,
  },
  {
    method: 'DELETE', service: 'flyRoute', path: '/api/fares/{id}', desc: '删除票组', auth: 'none',
    params: [
      { name: 'id', location: 'path', type: 'number', required: true, desc: '票组 ID', example: '1' },
    ],
    response: '{ ok: true }',
  },
  {
    method: 'GET', service: 'flyRoute', path: '/api/cost-refs', desc: '备用价格列表', auth: 'none',
    params: [
      { name: 'city', location: 'query', type: 'string', desc: '城市代码', example: 'SHA' },
      { name: 'category', location: 'query', type: 'string', desc: '分类', example: 'lodging' },
    ],
    response: '{ ok: true, data: [{ id, city_code, category, tier, price, currency, note }] }',
  },
  {
    method: 'POST', service: 'flyRoute', path: '/api/cost-refs', desc: '创建/更新备用价格（upsert）', auth: 'none',
    params: [
      { name: 'city_code', location: 'body', type: 'string', required: true, desc: '城市代码', example: 'SHA' },
      { name: 'category', location: 'body', type: 'string', required: true, desc: '分类', example: 'lodging' },
      { name: 'tier', location: 'body', type: 'string', required: true, desc: '等级', example: '3star_downtown' },
      { name: 'price', location: 'body', type: 'number', required: true, desc: '价格', example: '500' },
      { name: 'currency', location: 'body', type: 'string', desc: '默认 CNY', example: 'CNY' },
      { name: 'note', location: 'body', type: 'string', desc: '备注', example: '市中心三星' },
    ],
    response: '{ ok: true }',
    exampleBody: `{
  "city_code": "SHA",
  "category": "lodging",
  "tier": "3star_downtown",
  "price": 500,
  "currency": "CNY",
  "note": "市中心三星"
}`,
  },
  {
    method: 'DELETE', service: 'flyRoute', path: '/api/cost-refs/{id}', desc: '删除备用价格', auth: 'none',
    params: [
      { name: 'id', location: 'path', type: 'number', required: true, desc: '记录 ID', example: '1' },
    ],
    response: '{ ok: true }',
  },
  {
    method: 'GET', service: 'flyRoute', path: '/api/auth/me', desc: '当前用户信息（JWT 本地验签）', auth: 'optional',
    params: [
      { name: 'Authorization', location: 'header', type: 'string', desc: 'Bearer <JWT>，不传则返回 null', example: 'Bearer eyJhbG...' },
    ],
    response: '{ ok: true, user: { id, email } | null }',
  },
  {
    method: 'POST', service: 'flyRoute', path: '/api/solve', desc: '航线求解（需 JWT）', auth: 'jwt',
    params: [
      { name: 'Authorization', location: 'header', type: 'string', required: true, desc: 'Bearer <JWT>', example: 'Bearer eyJhbG...' },
      { name: 'origin', location: 'body', type: 'string', required: true, desc: '出发城市码', example: 'BJS' },
      { name: 'destination', location: 'body', type: 'string', required: true, desc: '目的地城市码', example: 'BJS' },
      { name: 'transit_cities', location: 'body', type: 'string[]', desc: '中转城市列表，默认 []', example: '["CTU","KMG"]' },
      { name: 'lodging_tier', location: 'body', type: 'string', desc: '住宿等级，默认 3star_downtown', example: '3star_downtown' },
      { name: 'daily_tier', location: 'body', type: 'string', desc: '日均消费等级，默认 budget', example: 'budget' },
      { name: 'weights', location: 'body', type: 'object', desc: '权重 { cost, comfort, desire }，默认 0.5/0.3/0.2', example: '{"cost":0.5,"comfort":0.3,"desire":0.2}' },
    ],
    response: '{ ok: true, data: [{ route, total_cost, comfort_penalty, score, legs, anchor }] }',
    exampleBody: `{
  "origin": "BJS",
  "destination": "BJS",
  "transit_cities": ["CTU", "KMG"],
  "lodging_tier": "3star_downtown",
  "daily_tier": "budget",
  "weights": { "cost": 0.5, "comfort": 0.3, "desire": 0.2 }
}`,
  },
  {
    method: 'POST', service: 'flyRoute', path: '/api/ai-pick', desc: 'AI 终选（需 JWT）', auth: 'jwt',
    params: [
      { name: 'Authorization', location: 'header', type: 'string', required: true, desc: 'Bearer <JWT>', example: 'Bearer eyJhbG...' },
      { name: 'candidates', location: 'body', type: 'array', required: true, desc: '候选方案数组（来自 /api/solve 返回）', example: '[{...}]' },
      { name: 'tripParams', location: 'body', type: 'object', desc: '行程参数（偏好等）', example: '{}' },
    ],
    response: '{ ok: true, data: { recommendation, reasoning } }',
    exampleBody: `{
  "candidates": [
    { "route": ["BJS","CTU","KMG","BJS"], "total_cost": 5000, "score": 85 }
  ],
  "tripParams": { "budget": 6000, "days": 10 }
}`,
  },

  // ==================== 用户中心服务 ====================
  {
    method: 'GET', service: 'userCenter', path: '/api/auth/health', desc: '健康检查', auth: 'none',
    response: '{ ok: true, service: "user-center" }',
  },
  {
    method: 'POST', service: 'userCenter', path: '/api/auth/send-code', desc: '发送验证码（有效期 10 分钟，冷却 60 秒）', auth: 'none',
    params: [
      { name: 'email', location: 'body', type: 'string', required: true, desc: '邮箱', example: 'user@example.com' },
      { name: 'type', location: 'body', type: 'string', desc: 'register(默认) / reset', example: 'register' },
    ],
    response: '{ ok: true }',
    exampleBody: `{ "email": "user@example.com", "type": "register" }`,
  },
  {
    method: 'POST', service: 'userCenter', path: '/api/auth/register', desc: '注册（成功返回 JWT）', auth: 'none',
    params: [
      { name: 'email', location: 'body', type: 'string', required: true, desc: '邮箱', example: 'user@example.com' },
      { name: 'code', location: 'body', type: 'string', required: true, desc: '验证码', example: '123456' },
      { name: 'password', location: 'body', type: 'string', required: true, desc: '密码（至少 6 位）', example: 'myPass123' },
    ],
    response: '{ ok: true, token: "xxx.yyy", user: { id, email } }',
    exampleBody: `{ "email": "user@example.com", "code": "123456", "password": "myPass123" }`,
  },
  {
    method: 'POST', service: 'userCenter', path: '/api/auth/login', desc: '登录（成功返回 JWT）', auth: 'none',
    params: [
      { name: 'email', location: 'body', type: 'string', required: true, desc: '邮箱', example: 'user@example.com' },
      { name: 'password', location: 'body', type: 'string', required: true, desc: '密码', example: 'myPass123' },
    ],
    response: '{ ok: true, token: "xxx.yyy", user: { id, email } }',
    exampleBody: `{ "email": "user@example.com", "password": "myPass123" }`,
  },
  {
    method: 'POST', service: 'userCenter', path: '/api/auth/reset', desc: '重置密码（成功返回 JWT）', auth: 'none',
    params: [
      { name: 'email', location: 'body', type: 'string', required: true, desc: '邮箱', example: 'user@example.com' },
      { name: 'code', location: 'body', type: 'string', required: true, desc: '验证码', example: '123456' },
      { name: 'newPassword', location: 'body', type: 'string', required: true, desc: '新密码（至少 6 位）', example: 'newPass123' },
    ],
    response: '{ ok: true, token: "xxx.yyy", user: { id, email } }',
    exampleBody: `{ "email": "user@example.com", "code": "123456", "newPassword": "newPass123" }`,
  },
  {
    method: 'GET', service: 'userCenter', path: '/api/auth/public-key', desc: '获取 Ed25519 公钥 PEM', auth: 'none',
    response: '-----BEGIN PUBLIC KEY-----\n...\n-----END PUBLIC KEY-----',
  },
  {
    method: 'GET', service: 'userCenter', path: '/api/auth/me', desc: '当前用户信息', auth: 'optional',
    params: [
      { name: 'Authorization', location: 'header', type: 'string', desc: 'Bearer <JWT>，不传则返回 null', example: 'Bearer eyJhbG...' },
    ],
    response: '{ ok: true, user: { id, email } | null }',
  },

  // ==================== 管理后台服务 ====================
  {
    method: 'GET', service: 'baseData', path: '/api/admin/health', desc: '健康检查', auth: 'none',
    response: '{ ok: true, service: "base-data", tables: [...] }',
  },
  {
    method: 'POST', service: 'baseData', path: '/api/admin/login', desc: '管理员登录（返回 admin token，12h 有效）', auth: 'none',
    params: [
      { name: 'email', location: 'body', type: 'string', required: true, desc: '管理员邮箱', example: 'admin@jijieji.com' },
      { name: 'password', location: 'body', type: 'string', required: true, desc: '密码', example: 'admin123' },
    ],
    response: '{ ok: true, token: "xxx", admin: { id, email } }',
    exampleBody: `{ "email": "admin@jijieji.com", "password": "admin123" }`,
  },
  {
    method: 'GET', service: 'baseData', path: '/api/admin/me', desc: '当前管理员信息', auth: 'optional',
    params: [
      { name: 'Authorization', location: 'header', type: 'string', desc: 'Bearer <admin-token>，不传则返回 null', example: 'Bearer xxx' },
    ],
    response: '{ ok: true, admin: { id, email } | null }',
  },
  {
    method: 'GET', service: 'baseData', path: '/api/admin/docs', desc: '获取所有资源元数据', auth: 'admin',
    params: [
      { name: 'Authorization', location: 'header', type: 'string', required: true, desc: 'Bearer <admin-token>', example: 'Bearer xxx' },
    ],
    response: '{ ok: true, resources: { [key]: ResourceInfo } }',
  },
  {
    method: 'GET', service: 'baseData', path: '/api/admin/users', desc: '用户列表（读取 user-center 的 users.db）', auth: 'admin',
    params: [
      { name: 'Authorization', location: 'header', type: 'string', required: true, desc: 'Bearer <admin-token>', example: 'Bearer xxx' },
      { name: 'page', location: 'query', type: 'number', desc: '页码，默认 1', example: '1' },
      { name: 'limit', location: 'query', type: 'number', desc: '每页条数，默认 50，上限 500', example: '50' },
      { name: 'search', location: 'query', type: 'string', desc: '邮箱模糊搜索', example: 'user' },
    ],
    response: '{ ok: true, data: [{ id, email, created_at, last_login_at }], total, page, limit }',
  },
  {
    method: 'POST', service: 'baseData', path: '/api/admin/users/reset-password', desc: '重置用户密码', auth: 'admin',
    params: [
      { name: 'Authorization', location: 'header', type: 'string', required: true, desc: 'Bearer <admin-token>', example: 'Bearer xxx' },
      { name: 'userId', location: 'body', type: 'number', required: true, desc: '用户 ID', example: '1' },
      { name: 'newPassword', location: 'body', type: 'string', required: true, desc: '新密码（至少 6 位）', example: 'newPass123' },
    ],
    response: '{ ok: true }',
    exampleBody: `{ "userId": 1, "newPassword": "newPass123" }`,
  },
  // ---- 通用 CRUD ----
  {
    method: 'GET', service: 'baseData', path: '/api/admin/{resource}', desc: '资源列表（分页+搜索+列过滤）', auth: 'admin',
    params: [
      { name: 'Authorization', location: 'header', type: 'string', required: true, desc: 'Bearer <admin-token>', example: 'Bearer xxx' },
      { name: 'resource', location: 'path', type: 'string', required: true, desc: '资源名：countries/regions/cities/airports/airlines/flight_schedules/city_metrics/attractions', example: 'countries' },
      { name: 'page', location: 'query', type: 'number', desc: '页码，默认 1', example: '1' },
      { name: 'limit', location: 'query', type: 'number', desc: '每页条数，默认 50，上限 500', example: '50' },
      { name: 'search', location: 'query', type: 'string', desc: '按资源 search 字段 LIKE 匹配', example: 'CN' },
      { name: '<column>', location: 'query', type: 'string', desc: '列级精确过滤，如 ?country_code=CN', example: 'country_code=CN' },
    ],
    response: '{ ok: true, data: [...], total, page, limit }',
  },
  {
    method: 'POST', service: 'baseData', path: '/api/admin/{resource}', desc: '创建资源记录', auth: 'admin',
    params: [
      { name: 'Authorization', location: 'header', type: 'string', required: true, desc: 'Bearer <admin-token>', example: 'Bearer xxx' },
      { name: 'resource', location: 'path', type: 'string', required: true, desc: '资源名', example: 'countries' },
      { name: '<fields>', location: 'body', type: 'object', required: true, desc: '资源字段键值对（见下方资源字段表）', example: '{"code":"VN","name":"Vietnam","name_zh":"越南"}' },
    ],
    response: '{ ok: true, id: number | string }',
    exampleBody: `{
  "code": "VN",
  "name": "Vietnam",
  "name_zh": "越南",
  "alpha_3": "VNM",
  "numeric_code": "704",
  "is_sovereign": 1
}`,
  },
  {
    method: 'PUT', service: 'baseData', path: '/api/admin/{resource}/{id}', desc: '更新资源记录', auth: 'admin',
    params: [
      { name: 'Authorization', location: 'header', type: 'string', required: true, desc: 'Bearer <admin-token>', example: 'Bearer xxx' },
      { name: 'resource', location: 'path', type: 'string', required: true, desc: '资源名', example: 'countries' },
      { name: 'id', location: 'path', type: 'string', required: true, desc: '主键值（类型取决于资源）', example: 'CN' },
      { name: '<fields>', location: 'body', type: 'object', required: true, desc: '要更新的字段键值对', example: '{"name_zh":"中国"}' },
    ],
    response: '{ ok: true, changes: number }',
    exampleBody: `{ "name_zh": "中国" }`,
  },
  {
    method: 'DELETE', service: 'baseData', path: '/api/admin/{resource}/{id}', desc: '删除资源记录', auth: 'admin',
    params: [
      { name: 'Authorization', location: 'header', type: 'string', required: true, desc: 'Bearer <admin-token>', example: 'Bearer xxx' },
      { name: 'resource', location: 'path', type: 'string', required: true, desc: '资源名', example: 'countries' },
      { name: 'id', location: 'path', type: 'string', required: true, desc: '主键值', example: 'VN' },
    ],
    response: '{ ok: true, changes: number }',
  },
]

const METHOD_COLORS: Record<string, string> = {
  GET: 'bg-blue-100 text-blue-700',
  POST: 'bg-green-100 text-green-700',
  PUT: 'bg-orange-100 text-orange-700',
  DELETE: 'bg-red-100 text-red-700',
}

const AUTH_LABELS: Record<AuthType, { label: string; variant: 'secondary' | 'default' | 'destructive' | 'outline' }> = {
  none: { label: '无需鉴权', variant: 'secondary' },
  optional: { label: '可选鉴权', variant: 'outline' },
  jwt: { label: '需 JWT', variant: 'default' },
  admin: { label: '需 Admin Token', variant: 'destructive' },
}

const SERVICE_GROUPS: { key: keyof typeof SERVICES; label: string; domain: string; desc: string }[] = [
  { key: 'baseData', label: '管理后台服务', domain: SERVICES.baseData, desc: '基础数据 CRUD + 用户管理 + API 文档（端口 3002）' },
  { key: 'userCenter', label: '用户中心服务', domain: SERVICES.userCenter, desc: '注册/登录/验证码/公钥（端口 3001）' },
  { key: 'flyRoute', label: '航线矩阵服务', domain: SERVICES.flyRoute, desc: '城市/机场/票组/求解/AI 终选（端口 3000）' },
]

// ---- 复制按钮 ----
function CopyButton({ text, label }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false)
  function copy() {
    navigator.clipboard.writeText(text)
    setCopied(true)
    toast.success('已复制')
    setTimeout(() => setCopied(false), 2000)
  }
  return (
    <button onClick={copy} className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-xs" title={label || '复制'}>
      {label}
      {copied ? <IconCheck className="h-3.5 w-3.5 text-green-600" /> : <IconCopy className="h-3.5 w-3.5" />}
    </button>
  )
}

// ---- curl 生成 ----
function buildCurl(ep: Endpoint, baseUrl: string): string {
  const fullUrl = `${baseUrl}${ep.path.replace(/\{[^}]+\}/g, 'VALUE')}`
  const parts: string[] = [`curl -X ${ep.method} '${fullUrl}'`]

  const hasHeader = ep.params?.some(p => p.location === 'header')
  if (hasHeader) {
    parts.push(`  -H 'Authorization: Bearer <token>'`)
  }

  const hasBody = ep.params?.some(p => p.location === 'body')
  if (hasBody) {
    parts.push(`  -H 'Content-Type: application/json'`)
    const bodyStr = ep.exampleBody || '{}'
    parts.push(`  -d '${bodyStr.replace(/\n/g, ' ')}'`)
  }

  return parts.join(' \\\n')
}

// ---- 单个接口卡片 ----
function EndpointCard({ ep }: { ep: Endpoint }) {
  const [open, setOpen] = useState(false)
  const baseUrl = SERVICES[ep.service]
  const fullUrl = `${baseUrl}${ep.path}`
  const authInfo = AUTH_LABELS[ep.auth]

  return (
    <div className="rounded-md border">
      <button
        onClick={() => setOpen(o => !o)}
        className="flex w-full items-center gap-3 p-3 text-left hover:bg-accent/50"
      >
        <IconChevronRight className={cn('h-4 w-4 shrink-0 text-muted-foreground transition-transform', open && 'rotate-90')} />
        <span className={cn('rounded px-1.5 py-0.5 font-mono text-xs font-bold shrink-0', METHOD_COLORS[ep.method])}>
          {ep.method}
        </span>
        <code className="font-mono text-xs">{ep.path}</code>
        <span className="ml-auto text-xs text-muted-foreground truncate hidden md:block">{ep.desc}</span>
        <Badge variant={authInfo.variant} className="shrink-0 text-xs">{authInfo.label}</Badge>
      </button>
      {open && (
        <div className="space-y-4 border-t p-4">
          {/* 说明 */}
          <p className="text-sm text-muted-foreground">{ep.desc}</p>

          {/* 完整链接 */}
          <div className="rounded-md bg-muted/50 p-3">
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground">完整链接</span>
              <CopyButton text={fullUrl} label="复制链接" />
            </div>
            <div className="flex items-center gap-2">
              <span className={cn('rounded px-1.5 py-0.5 font-mono text-xs font-bold', METHOD_COLORS[ep.method])}>
                {ep.method}
              </span>
              <code className="font-mono text-xs break-all">{fullUrl}</code>
            </div>
          </div>

          {/* 参数表 */}
          {ep.params && ep.params.length > 0 && (
            <div>
              <div className="mb-1.5 text-xs font-medium text-muted-foreground">请求参数</div>
              <div className="rounded-md border overflow-hidden">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="h-8 text-xs w-32">参数名</TableHead>
                      <TableHead className="h-8 text-xs w-20">位置</TableHead>
                      <TableHead className="h-8 text-xs w-24">类型</TableHead>
                      <TableHead className="h-8 text-xs w-16">必填</TableHead>
                      <TableHead className="h-8 text-xs">说明</TableHead>
                      <TableHead className="h-8 text-xs w-40">示例</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {ep.params.map(p => (
                      <TableRow key={p.name + p.location}>
                        <TableCell className="font-mono text-xs py-1.5">{p.name}</TableCell>
                        <TableCell className="text-xs py-1.5">
                          <Badge variant="outline" className="text-xs">{p.location}</Badge>
                        </TableCell>
                        <TableCell className="font-mono text-xs py-1.5">{p.type}</TableCell>
                        <TableCell className="py-1.5">
                          {p.required ? <Badge variant="destructive" className="text-xs">是</Badge> : <span className="text-xs text-muted-foreground">否</span>}
                        </TableCell>
                        <TableCell className="text-xs py-1.5">{p.desc}</TableCell>
                        <TableCell className="font-mono text-xs py-1.5 text-muted-foreground">{p.example || '—'}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>
          )}

          {/* 请求体示例 */}
          {ep.exampleBody && (
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">请求体示例 (Body)</span>
                <CopyButton text={ep.exampleBody} label="复制 JSON" />
              </div>
              <pre className="rounded-md bg-muted/50 p-3 font-mono text-xs overflow-x-auto">{ep.exampleBody}</pre>
            </div>
          )}

          {/* curl 命令 */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground">curl 命令（Postman 可直接导入）</span>
              <CopyButton text={buildCurl(ep, baseUrl)} label="复制 curl" />
            </div>
            <pre className="rounded-md bg-muted/50 p-3 font-mono text-xs overflow-x-auto">{buildCurl(ep, baseUrl)}</pre>
          </div>

          {/* 响应 */}
          <div>
            <div className="mb-1.5 text-xs font-medium text-muted-foreground">响应示例</div>
            <pre className="rounded-md bg-muted/50 p-3 font-mono text-xs overflow-x-auto">{ep.response}</pre>
          </div>
        </div>
      )}
    </div>
  )
}

// ---- 服务分组 ----
function ServiceGroup({ group, endpoints }: { group: typeof SERVICE_GROUPS[0]; endpoints: Endpoint[] }) {
  const [open, setOpen] = useState(true)

  return (
    <div className="rounded-md border bg-muted/30">
      <button
        onClick={() => setOpen(o => !o)}
        className="flex w-full items-center gap-2 p-3 text-left hover:bg-accent/50"
      >
        <IconChevronRight className={cn('h-5 w-5 shrink-0 text-muted-foreground transition-transform', open && 'rotate-90')} />
        <span className="text-base font-semibold">{group.label}</span>
        <Badge variant="outline" className="font-mono text-xs">{endpoints.length} 个接口</Badge>
        <code className="ml-auto font-mono text-xs text-muted-foreground hidden sm:block">{group.domain}</code>
      </button>
      {open && (
        <div className="space-y-2 p-3 pt-0">
          <p className="text-sm text-muted-foreground px-1 pb-1">{group.desc}</p>
          {endpoints.map((ep, i) => (
            <EndpointCard key={i} ep={ep} />
          ))}
        </div>
      )}
    </div>
  )
}

// ---- 资源字段 ----
function ResourceFields({ name, info }: { name: string; info: ResourceInfo }) {
  const [open, setOpen] = useState(false)

  return (
    <div className="rounded-md border">
      <button
        onClick={() => setOpen(o => !o)}
        className="flex w-full items-center gap-2 p-3 text-left hover:bg-accent/50"
      >
        <IconChevronRight className={cn('h-4 w-4 shrink-0 text-muted-foreground transition-transform', open && 'rotate-90')} />
        <span className="font-medium">{info.label}</span>
        <Badge variant="outline" className="font-mono text-xs">{name}</Badge>
        <span className="ml-auto text-xs text-muted-foreground hidden sm:block">
          {info.fields.length} 字段 · pk: {info.pk} ({info.pkType})
        </span>
      </button>
      {open && (
        <div className="border-t p-4 space-y-3">
          <p className="text-sm text-muted-foreground">{info.desc}</p>
          <div className="rounded-md border overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="h-8 text-xs w-40">字段</TableHead>
                  <TableHead className="h-8 text-xs w-40">类型</TableHead>
                  <TableHead className="h-8 text-xs">说明</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {info.fields.map(f => (
                  <TableRow key={f.name}>
                    <TableCell className="font-mono text-xs py-1.5">
                      {f.name}
                      {f.name === info.pk && <Badge variant="secondary" className="ml-1 text-xs">PK</Badge>}
                    </TableCell>
                    <TableCell className="font-mono text-xs py-1.5">{f.type}</TableCell>
                    <TableCell className="text-sm py-1.5">{f.desc}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span>可搜索字段：</span>
            {info.search.map(s => (
              <Badge key={s} variant="outline" className="font-mono text-xs">{s}</Badge>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

// ---- 主组件 ----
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
    return <div className="flex items-center gap-2 text-muted-foreground"><IconLoader2 className="h-4 w-4 animate-spin" /> 加载中…</div>
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-lg font-semibold">API 文档</h1>
        <p className="text-sm text-muted-foreground mt-1">
          全平台三服务完整接口说明，支持 curl 直接复制到 Postman 调试。
        </p>
      </div>

      {/* 鉴权说明 */}
      <div className="rounded-md border p-4 space-y-2">
        <h2 className="text-sm font-semibold">鉴权说明</h2>
        <div className="space-y-1 text-xs text-muted-foreground">
          <p>• <Badge variant="secondary" className="text-xs">无需鉴权</Badge> — 任何人可调用</p>
          <p>• <Badge variant="outline" className="text-xs">可选鉴权</Badge> — 带 token 返回用户信息，不带返回 null</p>
          <p>• <Badge className="text-xs">需 JWT</Badge> — 必须在 Header 携带 <code className="rounded bg-muted px-1 font-mono">Authorization: Bearer &lt;JWT&gt;</code>（user-center 签发的 Ed25519 令牌）</p>
          <p>• <Badge variant="destructive" className="text-xs">需 Admin Token</Badge> — 必须在 Header 携带 <code className="rounded bg-muted px-1 font-mono">Authorization: Bearer &lt;admin-token&gt;</code>（HMAC-SHA256，12h 有效）</p>
        </div>
      </div>

      {/* 按服务分组的接口列表 */}
      {SERVICE_GROUPS.map(group => (
        <div key={group.key} className="space-y-2">
          <ServiceGroup
            group={group}
            endpoints={ENDPOINTS.filter(ep => ep.service === group.key)}
          />
        </div>
      ))}

      {/* 资源字段说明 */}
      <div className="space-y-3">
        <h2 className="text-base font-semibold">资源字段说明</h2>
        <p className="text-sm text-muted-foreground">点击展开查看各资源的字段定义、类型及说明（适用于 /api/admin/&#123;resource&#125; 系列接口）</p>
        {Object.entries(resources).map(([key, info]) => (
          <ResourceFields key={key} name={key} info={info} />
        ))}
      </div>
    </div>
  )
}
