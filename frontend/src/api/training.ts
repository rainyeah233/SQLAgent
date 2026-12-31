import { request } from './client'
import type { TrainingType, TrainingList, TrainingAdd, TrainingDelete } from '../types/api'

/**
 * 训练数据管理接口封装（契约 §4）。
 * type 取值 doc / ddl / sql；sql 类的 text 由上传表单拼成「问题：…\nSQL：…」再提交。
 */

/** 列表：按类型取全部训练数据 */
export function listTraining(type: TrainingType): Promise<TrainingList> {
  return request<TrainingList>(`/api/training?type=${encodeURIComponent(type)}`)
}

/** 新增一条：added=1 新增 / added=0 内容重复（幂等，total 不变） */
export function addTraining(type: TrainingType, text: string): Promise<TrainingAdd> {
  return request<TrainingAdd>('/api/training', {
    method: 'POST',
    body: JSON.stringify({ type, text }),
  })
}

/** 删除一条：deleted=1 删除成功；不存在时后端返回 404 not_found */
export function deleteTraining(type: TrainingType, id: string): Promise<TrainingDelete> {
  return request<TrainingDelete>(
    `/api/training/${encodeURIComponent(type)}/${encodeURIComponent(id)}`,
    { method: 'DELETE' },
  )
}
