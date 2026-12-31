// 健康检查响应体，对应 docs/前端接口契约.md §2.1
export type HealthResponse = {
  status: string
  app: string
  version: string
}
