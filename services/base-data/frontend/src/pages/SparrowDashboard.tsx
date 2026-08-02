import { IconFeather } from '@tabler/icons-react'

export default function SparrowDashboard() {
  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <IconFeather className="h-7 w-7" />
        <div>
          <h1 className="text-lg font-semibold">小麻雀</h1>
          <p className="text-sm text-muted-foreground">小麻雀产品线管理面板</p>
        </div>
      </div>
      <div className="rounded-md border p-6 text-sm text-muted-foreground">
        欢迎使用集解综合管理后台。请从左侧导航选择需要管理的模块。
      </div>
    </div>
  )
}
