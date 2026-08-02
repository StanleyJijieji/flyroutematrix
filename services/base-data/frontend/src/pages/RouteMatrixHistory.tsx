import { IconRoute } from '@tabler/icons-react'

export default function RouteMatrixHistory() {
  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <IconRoute className="h-7 w-7" />
        <div>
          <h1 className="text-lg font-semibold">优飞极解</h1>
          <p className="text-sm text-muted-foreground">航线矩阵计算历史记录</p>
        </div>
      </div>
      <div className="rounded-md border p-6 text-sm text-muted-foreground">
        暂无历史记录。
      </div>
    </div>
  )
}
