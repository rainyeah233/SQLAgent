import { Button, Empty } from 'antd'
import { useNavigate } from 'react-router-dom'

// 404 页：路由未匹配时的兜底
export default function NotFoundPage() {
  const navigate = useNavigate()
  return (
    <section className="page-placeholder" aria-label="页面不存在">
      <Empty description="页面不存在（404）">
        <Button type="primary" onClick={() => navigate('/')}>
          返回对话
        </Button>
      </Empty>
    </section>
  )
}
