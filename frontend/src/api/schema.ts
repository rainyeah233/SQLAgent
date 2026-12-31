import { request } from './client'
import type { SchemaResponse } from '../types/api'

/** 表结构接口封装（契约 §5）：全库表结构，实时不缓存 */
export function listTables(): Promise<SchemaResponse> {
  return request<SchemaResponse>('/api/schema/tables')
}
