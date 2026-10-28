export type MetricTone = 'blue' | 'green' | 'orange' | 'red'
export type TaskStatus = '运行中' | '已完成' | '排队中'

export interface DashboardMetric {
  label: string
  value: string
  suffix?: string
  hint: string
  trend?: string
  tone: MetricTone
}

export interface DashboardTask {
  key: string
  name: string
  phase: string
  progress: number
  status: TaskStatus
  updated: string
}

interface TrendSeries {
  name: string
  type: 'line' | 'bar'
  data: number[]
}

interface CompositionItem {
  name: string
  value: number
}

export interface ScenarioDashboardData {
  metrics: DashboardMetric[]
  trend: {
    eyebrow: string
    title: string
    unit: string
    labels: string[]
    series: TrendSeries[]
  }
  composition: {
    eyebrow: string
    title: string
    items: CompositionItem[]
  }
  tasks: DashboardTask[]
}

const dayLabels = ['00:00', '02:00', '04:00', '06:00', '08:00', '10:00', '12:00', '14:00', '16:00', '18:00', '20:00', '22:00']

export const scenarioDashboardData: Record<string, ScenarioDashboardData> = {
  offshore: {
    metrics: [
      { label: '规划装机容量', value: '2,100', suffix: 'MW', hint: '长乐外海示范规模', tone: 'blue' },
      { label: '最大消纳能力', value: '1,880', suffix: 'MW', hint: '送出方案评估结果', tone: 'green' },
      { label: '新能源消纳率', value: '94.2', suffix: '%', hint: '政策组合分析', trend: '+2.1%', tone: 'orange' },
      { label: '并网稳定校验', value: '通过', hint: '暂态稳定与电能质量', tone: 'red' },
    ],
    trend: {
      eyebrow: '运行态势', title: '海上风电送出与负荷平衡', unit: 'MW', labels: dayLabels,
      series: [
        { name: '风电出力', type: 'line', data: [820, 790, 760, 720, 850, 1030, 1240, 1320, 1210, 1100, 960, 890] },
        { name: '系统负荷', type: 'line', data: [610, 570, 540, 590, 780, 920, 1000, 940, 980, 1120, 960, 760] },
        { name: '送出功率', type: 'bar', data: [760, 730, 710, 690, 810, 970, 1130, 1160, 1090, 1040, 910, 850] },
      ],
    },
    composition: { eyebrow: '送出结构', title: '汇集送出方案构成', items: [{ name: '柔性直流', value: 52 }, { name: '交流送出', value: 28 }, { name: '常规直流', value: 20 }] },
    tasks: [
      { key: 'o1', name: '海上风电汇集送出方案评估', phase: '系统运行模拟', progress: 72, status: '运行中', updated: '刚刚' },
      { key: 'o2', name: '海上风电并网稳定性分析', phase: '结果汇总与校核', progress: 100, status: '已完成', updated: '18 分钟前' },
      { key: 'o3', name: '海上风电主体博弈与政策仿真', phase: '等待政策参数', progress: 0, status: '排队中', updated: '26 分钟前' },
    ],
  },
  island: {
    metrics: [
      { label: '新能源发电占比', value: '72.4', suffix: '%', hint: '风光储柴时序模拟', tone: 'blue' },
      { label: '柴油替代率', value: '68.1', suffix: '%', hint: '相对基准运行方式', trend: '+8.6%', tone: 'green' },
      { label: '供电可靠率', value: '99.92', suffix: '%', hint: '孤岛运行可靠性', tone: 'orange' },
      { label: '孤岛保障时长', value: '18.6', suffix: 'h', hint: '极端天气脱网运行', tone: 'red' },
    ],
    trend: {
      eyebrow: '多能协同', title: '海岛风光储柴功率平衡', unit: 'MW', labels: dayLabels,
      series: [
        { name: '风光出力', type: 'line', data: [12, 10, 9, 11, 19, 27, 34, 32, 25, 18, 15, 13] },
        { name: '岛内负荷', type: 'line', data: [18, 17, 16, 17, 21, 25, 28, 27, 29, 31, 26, 21] },
        { name: '储能功率', type: 'bar', data: [6, 7, 7, 6, 2, -3, -7, -5, 3, 8, 6, 5] },
      ],
    },
    composition: { eyebrow: '供能结构', title: '风光储柴能源构成', items: [{ name: '风电', value: 34 }, { name: '光伏', value: 28 }, { name: '储能释放', value: 18 }, { name: '柴油机组', value: 20 }] },
    tasks: [
      { key: 'i1', name: '海岛微电网建模与运行模拟', phase: '8760小时时序计算', progress: 46, status: '运行中', updated: '刚刚' },
      { key: 'i2', name: '黑启动与孤岛生存能力验证', phase: '场景与数据准备', progress: 15, status: '运行中', updated: '9 分钟前' },
      { key: 'i3', name: '海岛微电网主体博弈与政策仿真', phase: '等待计算资源', progress: 0, status: '排队中', updated: '31 分钟前' },
    ],
  },
  distribution: {
    metrics: [
      { label: '新能源渗透率', value: '63.8', suffix: '%', hint: '分布式电源装机占比', tone: 'blue' },
      { label: '新增承载能力', value: '286', suffix: 'MW', hint: '配电网承载力评估', tone: 'green' },
      { label: '电压合格率', value: '98.7', suffix: '%', hint: '节点电压校核结果', trend: '+1.2%', tone: 'orange' },
      { label: '弃光率', value: '2.4', suffix: '%', hint: '协调调控后结果', trend: '-3.5%', tone: 'red' },
    ],
    trend: {
      eyebrow: '配网运行', title: '分布式出力与配网负荷', unit: 'MW', labels: dayLabels,
      series: [
        { name: '分布式电源', type: 'line', data: [40, 35, 32, 46, 118, 196, 248, 236, 182, 116, 72, 48] },
        { name: '配网负荷', type: 'line', data: [182, 168, 160, 174, 218, 252, 270, 264, 286, 312, 268, 224] },
        { name: '灵活调节资源', type: 'bar', data: [24, 28, 30, 22, -18, -36, -48, -40, 16, 42, 36, 28] },
      ],
    },
    composition: { eyebrow: '资源结构', title: '分布式资源构成', items: [{ name: '分布式光伏', value: 48 }, { name: '分散式风电', value: 18 }, { name: '用户侧储能', value: 20 }, { name: '可调负荷', value: 14 }] },
    tasks: [
      { key: 'd1', name: '分布式电源承载力评估', phase: '网络模型计算', progress: 81, status: '运行中', updated: '刚刚' },
      { key: 'd2', name: '多层级协调调控模拟', phase: '结果汇总与校核', progress: 100, status: '已完成', updated: '12 分钟前' },
      { key: 'd3', name: '高渗透配电网主体博弈与政策仿真', phase: '等待政策参数', progress: 0, status: '排队中', updated: '35 分钟前' },
    ],
  },
  weather: {
    metrics: [
      { label: '受影响设备', value: '23', suffix: '台', hint: '灾害影响预判结果', tone: 'blue' },
      { label: '预计失电负荷', value: '86', suffix: 'MW', hint: '故障场景模拟结果', tone: 'green' },
      { label: '预计复电时间', value: '4.2', suffix: 'h', hint: '应急资源优化结果', tone: 'orange' },
      { label: '供电恢复率', value: '92.0', suffix: '%', hint: '目标时段恢复水平', tone: 'red' },
    ],
    trend: {
      eyebrow: '灾害应对', title: '故障后供电恢复过程', unit: 'MW', labels: ['0h', '1h', '2h', '3h', '4h', '5h', '6h', '8h', '10h', '12h'],
      series: [
        { name: '正常需求负荷', type: 'line', data: [320, 318, 315, 310, 308, 306, 304, 302, 300, 298] },
        { name: '已恢复负荷', type: 'line', data: [168, 184, 206, 232, 258, 276, 286, 292, 296, 298] },
        { name: '应急支援功率', type: 'bar', data: [18, 28, 42, 56, 64, 58, 46, 34, 22, 12] },
      ],
    },
    composition: { eyebrow: '应急资源', title: '应急支援资源构成', items: [{ name: '移动储能', value: 32 }, { name: '应急电源', value: 26 }, { name: '跨区支援', value: 24 }, { name: '负荷转供', value: 18 }] },
    tasks: [
      { key: 'w1', name: '灾害影响预判与推演', phase: '故障场景计算', progress: 64, status: '运行中', updated: '刚刚' },
      { key: 'w2', name: '防灾规划与应急资源优化', phase: '优化方案评估', progress: 38, status: '运行中', updated: '7 分钟前' },
      { key: 'w3', name: '灾害应对主体博弈与政策仿真', phase: '等待场景数据', progress: 0, status: '排队中', updated: '28 分钟前' },
    ],
  },
  vpp: {
    metrics: [
      { label: '聚合资源容量', value: '520', suffix: 'MW', hint: '已接入资源总容量', tone: 'blue' },
      { label: '可调节容量', value: '186', suffix: 'MW', hint: '当前可调用资源', tone: 'green' },
      { label: '负荷预测误差', value: '4.8', suffix: '%', hint: '日前负荷预测', tone: 'orange' },
      { label: '响应完成率', value: '93.6', suffix: '%', hint: '需求响应执行结果', tone: 'red' },
    ],
    trend: {
      eyebrow: '聚合调度', title: '预测负荷与调度响应', unit: 'MW', labels: dayLabels,
      series: [
        { name: '预测负荷', type: 'line', data: [420, 398, 386, 402, 458, 512, 548, 532, 566, 610, 556, 484] },
        { name: '实际负荷', type: 'line', data: [428, 392, 380, 410, 466, 524, 538, 544, 572, 596, 548, 476] },
        { name: '调节功率', type: 'bar', data: [12, 18, 22, 16, -18, -36, -42, -28, 24, 58, 36, 20] },
      ],
    },
    composition: { eyebrow: '聚合资源', title: '可调节资源构成', items: [{ name: '工商业储能', value: 34 }, { name: '充电桩', value: 26 }, { name: '分布式光伏', value: 22 }, { name: '空调负荷', value: 18 }] },
    tasks: [
      { key: 'v1', name: '可调节资源聚合与预测', phase: '负荷与出力预测', progress: 74, status: '运行中', updated: '刚刚' },
      { key: 'v2', name: '虚拟电厂调度优化', phase: '调度方案评估', progress: 100, status: '已完成', updated: '11 分钟前' },
      { key: 'v3', name: '虚拟电厂主体博弈与政策仿真', phase: '等待市场参数', progress: 0, status: '排队中', updated: '24 分钟前' },
    ],
  },
  carbon: {
    metrics: [
      { label: '实时电碳因子', value: '0.412', suffix: 'kgCO₂/kWh', hint: '分时分区核算结果', tone: 'blue' },
      { label: '区域碳排放量', value: '12,680', suffix: 'tCO₂', hint: '当前核算周期', tone: 'green' },
      { label: '碳配额价格', value: '87.5', suffix: '元/t', hint: '政策情景参数', trend: '+3.2%', tone: 'orange' },
      { label: '配额履约率', value: '96.2', suffix: '%', hint: '市场主体履约情况', tone: 'red' },
    ],
    trend: {
      eyebrow: '价格传导', title: '碳价与电价联动指数', unit: '指数', labels: ['基准', '情景1', '情景2', '情景3', '情景4', '情景5', '情景6', '情景7'],
      series: [
        { name: '碳价指数', type: 'line', data: [100, 104, 108, 113, 118, 124, 130, 138] },
        { name: '电价指数', type: 'line', data: [100, 101, 103, 105, 107, 110, 113, 116] },
        { name: '碳交易量指数', type: 'bar', data: [100, 108, 116, 126, 134, 142, 151, 158] },
      ],
    },
    composition: { eyebrow: '排放结构', title: '区域碳排放来源构成', items: [{ name: '工业负荷', value: 42 }, { name: '商业负荷', value: 24 }, { name: '居民负荷', value: 18 }, { name: '其他负荷', value: 16 }] },
    tasks: [
      { key: 'c1', name: '碳流追踪与排放核算', phase: '电碳因子计算', progress: 88, status: '运行中', updated: '刚刚' },
      { key: 'c2', name: '碳价—电价传导效应模拟', phase: '结果汇总与评估', progress: 100, status: '已完成', updated: '16 分钟前' },
      { key: 'c3', name: '电碳市场主体博弈与政策仿真', phase: '等待市场数据', progress: 0, status: '排队中', updated: '30 分钟前' },
    ],
  },
}
