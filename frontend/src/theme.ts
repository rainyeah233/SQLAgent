import type { ThemeConfig } from 'antd'

// 设计规范落地的 AntD 主题定制：冷灰白底 + 单一专业蓝，去默认皮肤
export const appTheme: ThemeConfig = {
  token: {
    colorPrimary: '#2D6CDF',
    colorInfo: '#2D6CDF',
    colorBgLayout: '#F5F6F8',
    colorBgContainer: '#FFFFFF',
    colorText: '#1A1D24',
    colorTextSecondary: '#6E7681',
    colorBorder: '#E4E7EC',
    colorBorderSecondary: '#EEF0F3',
    borderRadius: 8,
    borderRadiusLG: 10,
    borderRadiusSM: 6,
    fontSize: 14,
    controlHeight: 34,
    // 默认无阴影：antd v6 的卡片阴影走 boxShadowTertiary 全局别名（组件 token 已无 boxShadow/borderColor）
    boxShadowTertiary: 'none',
  },
  components: {
    Table: { headerBg: '#F5F6F8', cellPaddingBlock: 10 },
    Card: { headerBg: '#FFFFFF' },
    Button: { primaryShadow: 'none' },
    Input: { activeBorderColor: '#2D6CDF' },
  },
}
