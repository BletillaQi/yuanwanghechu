export interface SceneProfile {
  actors: string[]
  policies: string[]
  focus: string[]
  indicators: string[]
  regions: string[]
  dataSources: string[]
  engineCapabilities: string[]
  gameModes: string[]
}

// Scene-specific subjects and study items follow the 0706 feature list, not computed results.
export const sceneProfiles: Record<string, SceneProfile> = {
  offshore: {
    actors: ['海上风电运营商', '电网公司', '大用户'],
    policies: ['绿证配额', '补贴退坡', '送出方案'],
    focus: ['交流 / 常规直流 / 柔性直流送出比选', '并网稳定性与最大消纳能力', '投资决策与消纳率影响'],
    indicators: ['最大消纳能力', '新能源消纳率', '暂态稳定性', '投资收益'],
    regions: ['长乐海上风电送出区'],
    dataSources: ['海上风电出力', '送出方案参数', '电网运行数据', '绿证与补贴参数'],
    engineCapabilities: ['交流 / 常规直流 / 柔性直流送出方案比选', '脱网故障暂态稳定与电能质量分析', '绿证配额和补贴退坡政策博弈'],
    gameModes: ['古诺竞争', 'Stackelberg主从博弈', '演化博弈'],
  },
  island: {
    actors: ['微电网运营商', '岛内用户', '储能投资商'],
    policies: ['储能容量补偿', '微电网并网电价'],
    focus: ['风光储柴时序运行', '黑启动与孤岛生存能力', '储能容量优化'],
    indicators: ['新能源发电占比', '柴油替代率', '供电可靠性', '孤岛保障时长'],
    regions: ['湄洲岛', '台山岛'],
    dataSources: ['风光储柴出力', '岛内负荷特性', '微电网拓扑', '气象与台风情景'],
    engineCapabilities: ['风光储柴多能互补和8760小时生产模拟', '黑启动与离网生存能力验证', '储能容量和并网电价政策博弈'],
    gameModes: ['Stackelberg主从博弈', '演化博弈'],
  },
  distribution: {
    actors: ['分布式光伏业主', '配电网公司', '储能运营商'],
    policies: ['并网管理政策', '灵活性资源激励'],
    focus: ['分布式电源承载力', '多层级协调调控', '配网 N-1 静态安全'],
    indicators: ['可接入容量', '反向过载风险', '源荷匹配程度', '安全校验'],
    regions: ['湄洲岛', '长乐海上风电送出区', '泰宁配网示范区', '江阴零碳园区'],
    dataSources: ['配网节点与线路', '分布式电源出力', '负荷时序', '灵活性资源参数'],
    engineCapabilities: ['节点分布式电源承载力和反向过载风险评估', '省-地-县-所四级协调调控模拟', '配网N-1静态安全与源荷时空匹配校验'],
    gameModes: ['古诺竞争', '演化博弈'],
  },
  weather: {
    actors: ['电网公司', '政府', '保险机构'],
    policies: ['防灾投资补贴', '灾害保险机制'],
    focus: ['台风路径与设施影响', '加固标准投资效益', '应急抢修与灾后复电'],
    indicators: ['设备损坏概率', '供电可靠性', '灾后复电时间', '防灾投资效益'],
    regions: ['湄洲岛', '台山岛', '泰宁配网示范区'],
    dataSources: ['台风路径与风速', '微地形微气象', '设备资产与脆弱性', '应急资源配置'],
    engineCapabilities: ['灾害路径、风速分布与设备影响推演', '防灾加固投资效益和保险机制评估', '应急抢修资源配置与灾后复电策略'],
    gameModes: ['Stackelberg主从博弈', '演化博弈'],
  },
  vpp: {
    actors: ['虚拟电厂聚合商', '分散资源业主', '电网调度'],
    policies: ['需求响应补偿', '市场准入政策', '收益分配机制'],
    focus: ['可调节资源聚合预测', '双循环梯级调控', '需求响应报价与分配'],
    indicators: ['可调节容量', '需求响应量', '响应速度', '收益分配'],
    regions: ['厦门虚拟电厂聚合区'],
    dataSources: ['工商业储能', '充电桩', '分布式光伏', '空调负荷与响应记录'],
    engineCapabilities: ['多类可调资源聚合与混合负荷预测', '约时+实时双循环梯级调控', '需求响应报价和收益分配政策博弈'],
    gameModes: ['古诺竞争', 'Stackelberg主从博弈', '演化博弈'],
  },
  carbon: {
    actors: ['火电商', '新能源电商', '碳交易商', '大用户'],
    policies: ['碳税与碳配额', '绿证交易', 'CBAM 应对'],
    focus: ['碳流追踪与排放核算', '碳价电价传导', '电碳市场主体博弈'],
    indicators: ['区域碳排放强度', '电价传导', '碳交易收益', '绿电占比'],
    regions: ['江阴零碳园区', '厦门虚拟电厂聚合区', '湄洲岛'],
    dataSources: ['分时分区电碳因子', '电力潮流', '碳配额与碳价', '绿证和市场交易'],
    engineCapabilities: ['源到荷碳流路径追踪与排放核算', '碳价变化对电价出清的传导模拟', '碳税、碳配额、绿证和CBAM政策博弈'],
    gameModes: ['古诺竞争', 'Stackelberg主从博弈', '演化博弈'],
  },
}
