import { NavLink } from 'react-router-dom'
import HealthIndicator from './HealthIndicator'

const NAV_ITEMS = [
  { to: '/', label: '对话' },
  { to: '/training', label: '训练数据' },
  { to: '/schema', label: '表结构' },
]

// 顶部 48px 细顶栏：左产品名 / 中 3 导航 / 右健康指示灯
export default function AppHeader() {
  return (
    <header className="app-header">
      <div className="app-header__brand">SQLAgent</div>
      <nav className="app-header__nav" aria-label="主导航">
        {NAV_ITEMS.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/'}
            className={({ isActive }) =>
              `app-header__link${isActive ? ' app-header__link--active' : ''}`
            }
          >
            {item.label}
          </NavLink>
        ))}
      </nav>
      <div className="app-header__right">
        <HealthIndicator />
      </div>
    </header>
  )
}
