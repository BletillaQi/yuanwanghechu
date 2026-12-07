"""平台年度指标目录、公式和分层评分。"""

import calendar
from datetime import datetime, timedelta
import math
from statistics import mean

CATALOG = {
    "场景": {
        "海上风电大规模接入": {
            "系统安全": {
                "供电质量": [
                    "供电电压合格率",
                    "电压不合格时间"
                ],
                "供电可靠性": [
                    "供电可靠率",
                    "N-1通过率"
                ],
                "备用与调节能力": [
                    "统调可用容量",
                    "备用容量",
                    "灵活性电源装机占比",
                    "发电厂调峰能力",
                    "上调调节能力满足率",
                    "下调调节能力满足率"
                ],
                "负荷运行特性": [
                    "平均用电负荷率",
                    "最大峰谷差"
                ]
            },
            "经济效率": {
                "系统运行经济性": [
                    "系统总运行成本",
                    "单位供电成本"
                ],
                "网络资源利用效率": [
                    "线路平均负载率",
                    "变压器平均负载率",
                    "综合线损率"
                ],
                "投资经济性": [
                    "新能源发电站投资回报率",
                    "储能设备投资回报率",
                    "工程成本降低率"
                ],
                "主体经济效益": [
                    "各类主体净收益"
                ]
            },
            "低碳转型": {
                "新能源发展结构": [
                    "新能源容量渗透率",
                    "新能源电量渗透率"
                ],
                "新能源利用水平": [
                    "风电利用小时"
                ],
                "清洁能源供给与减排": [
                    "清洁能源发电量",
                    "相对基准情景碳减排量"
                ]
            },
            "开放互动": {
                "资源接入与调节能力": [
                    "可调节负荷资源比例"
                ],
                "需求侧响应互动": [
                    "需求响应累计调节电网负荷量",
                    "需求响应累计响应电量"
                ],
                "储能与车网互动": [
                    "抽水蓄能发电量",
                    "新型储能发电量"
                ],
                "多元资源聚合": [
                    "虚拟电厂可调节容量",
                    "聚合资源实际调用电量"
                ],
                "市场交易互动": [
                    "绿电交易量",
                    "清洁能源发电权交易电量",
                    "省间交易电量",
                    "电力交换能力",
                    "辅助服务市场交易量"
                ]
            }
        },
        "海岛能源自平衡": {
            "系统安全": {
                "供电质量": [
                    "供电电压合格率",
                    "电压不合格时间"
                ],
                "供电可靠性": [
                    "供电可靠率",
                    "N-1通过率"
                ],
                "备用与调节能力": [
                    "统调可用容量",
                    "备用容量",
                    "灵活性电源装机占比",
                    "发电厂调峰能力",
                    "上调调节能力满足率",
                    "下调调节能力满足率"
                ],
                "负荷运行特性": [
                    "平均用电负荷率",
                    "最大峰谷差"
                ]
            },
            "经济效率": {
                "系统运行经济性": [
                    "系统总运行成本",
                    "单位供电成本"
                ],
                "网络资源利用效率": [
                    "线路平均负载率",
                    "变压器平均负载率",
                    "综合线损率"
                ],
                "投资经济性": [
                    "新能源发电站投资回报率",
                    "储能设备投资回报率",
                    "工程成本降低率"
                ],
                "主体经济效益": [
                    "各类主体净收益"
                ]
            },
            "低碳转型": {
                "新能源发展结构": [
                    "新能源容量渗透率",
                    "新能源电量渗透率"
                ],
                "新能源利用水平": [
                    "风电利用小时",
                    "光伏利用小时"
                ],
                "清洁能源供给与减排": [
                    "清洁能源发电量",
                    "相对基准情景碳减排量"
                ],
                "终端电能替代": [
                    "电能替代电量",
                    "电能替代净减排量",
                    "电能占终端能源消费比重"
                ]
            },
            "开放互动": {
                "资源接入与调节能力": [
                    "可调节负荷资源比例",
                    "分布式光伏群调群控能力"
                ],
                "需求侧响应互动": [
                    "需求响应累计调节电网负荷量",
                    "需求响应累计响应电量"
                ],
                "储能与车网互动": [
                    "抽水蓄能发电量",
                    "新型储能发电量"
                ],
                "多元资源聚合": [
                    "聚合资源实际调用电量"
                ]
            }
        },
        "新能源高渗透率配电网": {
            "系统安全": {
                "供电质量": [
                    "供电电压合格率",
                    "电压不合格时间"
                ],
                "供电可靠性": [
                    "供电可靠率",
                    "N-1通过率"
                ],
                "备用与调节能力": [
                    "统调可用容量",
                    "备用容量",
                    "灵活性电源装机占比",
                    "发电厂调峰能力",
                    "上调调节能力满足率",
                    "下调调节能力满足率"
                ],
                "负荷运行特性": [
                    "平均用电负荷率",
                    "最大峰谷差"
                ]
            },
            "经济效率": {
                "系统运行经济性": [
                    "系统总运行成本",
                    "单位供电成本"
                ],
                "网络资源利用效率": [
                    "线路平均负载率",
                    "变压器平均负载率",
                    "综合线损率"
                ],
                "投资经济性": [
                    "新能源发电站投资回报率",
                    "储能设备投资回报率",
                    "工程成本降低率"
                ],
                "主体经济效益": [
                    "各类主体净收益"
                ]
            },
            "低碳转型": {
                "新能源发展结构": [
                    "新能源容量渗透率",
                    "新能源电量渗透率"
                ],
                "新能源利用水平": [
                    "风电利用小时",
                    "光伏利用小时"
                ],
                "清洁能源供给与减排": [
                    "清洁能源发电量",
                    "相对基准情景碳减排量"
                ],
                "终端电能替代": [
                    "电能替代电量",
                    "电能替代净减排量",
                    "电能占终端能源消费比重"
                ]
            },
            "开放互动": {
                "资源接入与调节能力": [
                    "可调节负荷资源比例",
                    "分布式光伏群调群控能力"
                ],
                "需求侧响应互动": [
                    "需求响应累计调节电网负荷量",
                    "需求响应累计响应电量"
                ],
                "储能与车网互动": [
                    "新型储能发电量"
                ],
                "多元资源聚合": [
                    "虚拟电厂可调节容量",
                    "聚合资源实际调用电量"
                ],
                "市场交易互动": [
                    "绿电交易量",
                    "隔墙售电量",
                    "辅助服务市场交易量"
                ]
            }
        },
        "极端天气下区域电网应对": {
            "系统安全": {
                "供电质量": [
                    "供电电压合格率",
                    "电压不合格时间"
                ],
                "供电可靠性": [
                    "供电可靠率",
                    "N-1通过率"
                ],
                "备用与调节能力": [
                    "统调可用容量",
                    "备用容量",
                    "灵活性电源装机占比",
                    "发电厂调峰能力",
                    "上调调节能力满足率",
                    "下调调节能力满足率"
                ],
                "负荷运行特性": [
                    "平均用电负荷率",
                    "最大峰谷差"
                ]
            },
            "经济效率": {
                "系统运行经济性": [
                    "系统总运行成本",
                    "单位供电成本"
                ],
                "网络资源利用效率": [
                    "线路平均负载率",
                    "变压器平均负载率",
                    "综合线损率"
                ],
                "投资经济性": [
                    "储能设备投资回报率",
                    "工程成本降低率"
                ],
                "主体经济效益": [
                    "各类主体净收益"
                ]
            },
            "低碳转型": {
                "新能源发展结构": [
                    "新能源容量渗透率",
                    "新能源电量渗透率"
                ],
                "新能源利用水平": [
                    "风电利用小时",
                    "光伏利用小时"
                ],
                "清洁能源供给与减排": [
                    "清洁能源发电量",
                    "相对基准情景碳减排量"
                ]
            },
            "开放互动": {
                "资源接入与调节能力": [
                    "可调节负荷资源比例",
                    "分布式光伏群调群控能力"
                ],
                "需求侧响应互动": [
                    "需求响应累计调节电网负荷量",
                    "需求响应累计响应电量"
                ],
                "储能与车网互动": [
                    "抽水蓄能发电量",
                    "新型储能发电量"
                ],
                "多元资源聚合": [
                    "虚拟电厂可调节容量",
                    "聚合资源实际调用电量"
                ],
                "市场交易互动": [
                    "辅助服务市场交易量"
                ]
            }
        },
        "虚拟电厂": {
            "系统安全": {
                "供电可靠性": [
                    "供电可靠率",
                    "N-1通过率"
                ],
                "备用与调节能力": [
                    "统调可用容量",
                    "备用容量",
                    "灵活性电源装机占比",
                    "发电厂调峰能力",
                    "上调调节能力满足率",
                    "下调调节能力满足率"
                ],
                "负荷运行特性": [
                    "平均用电负荷率",
                    "最大峰谷差"
                ]
            },
            "经济效率": {
                "系统运行经济性": [
                    "系统总运行成本",
                    "单位供电成本"
                ],
                "投资经济性": [
                    "工程成本降低率"
                ],
                "主体经济效益": [
                    "各类主体净收益"
                ]
            },
            "低碳转型": {
                "新能源发展结构": [
                    "新能源容量渗透率",
                    "新能源电量渗透率"
                ],
                "新能源利用水平": [
                    "风电利用小时",
                    "光伏利用小时"
                ],
                "清洁能源供给与减排": [
                    "清洁能源发电量",
                    "相对基准情景碳减排量"
                ]
            },
            "开放互动": {
                "资源接入与调节能力": [
                    "可调节负荷资源比例",
                    "分布式光伏群调群控能力",
                    "车联网用户互动指数"
                ],
                "需求侧响应互动": [
                    "需求响应累计调节电网负荷量",
                    "需求响应累计响应电量"
                ],
                "储能与车网互动": [
                    "抽水蓄能发电量",
                    "新型储能发电量",
                    "V2G上网电量"
                ],
                "多元资源聚合": [
                    "虚拟电厂可调节容量",
                    "聚合资源实际调用电量"
                ],
                "市场交易互动": [
                    "绿电交易量",
                    "碳排放权交易量",
                    "清洁能源发电权交易电量",
                    "隔墙售电量",
                    "省间交易电量",
                    "电力交换能力",
                    "辅助服务市场交易量"
                ]
            }
        },
        "电碳市场协同": {
            "系统安全": {
                "供电可靠性": [
                    "供电可靠率",
                    "N-1通过率"
                ],
                "备用与调节能力": [
                    "备用容量",
                    "灵活性电源装机占比",
                    "上调调节能力满足率",
                    "下调调节能力满足率"
                ]
            },
            "经济效率": {
                "系统运行经济性": [
                    "系统总运行成本",
                    "单位供电成本"
                ],
                "投资经济性": [
                    "新能源发电站投资回报率",
                    "储能设备投资回报率"
                ],
                "主体经济效益": [
                    "各类主体净收益"
                ]
            },
            "低碳转型": {
                "新能源发展结构": [
                    "新能源容量渗透率",
                    "新能源电量渗透率"
                ],
                "新能源利用水平": [
                    "风电利用小时",
                    "光伏利用小时"
                ],
                "清洁能源供给与减排": [
                    "清洁能源发电量",
                    "相对基准情景碳减排量"
                ],
                "终端电能替代": [
                    "电能替代电量",
                    "电能替代净减排量",
                    "电能占终端能源消费比重"
                ]
            },
            "开放互动": {
                "资源接入与调节能力": [
                    "可调节负荷资源比例"
                ],
                "需求侧响应互动": [
                    "需求响应累计调节电网负荷量",
                    "需求响应累计响应电量"
                ],
                "储能与车网互动": [
                    "新型储能发电量"
                ],
                "多元资源聚合": [
                    "虚拟电厂可调节容量",
                    "聚合资源实际调用电量"
                ],
                "市场交易互动": [
                    "绿电交易量",
                    "碳排放权交易量",
                    "清洁能源发电权交易电量",
                    "隔墙售电量",
                    "省间交易电量",
                    "电力交换能力",
                    "辅助服务市场交易量"
                ]
            }
        }
    }
}

def number(x):
    if isinstance(x, bool) or not isinstance(x, (float, int)) or not math.isfinite(x):
        raise ValueError("需要有限数值")
    return x


def series(values):
    if not isinstance(values, (list, tuple)) or not values:
        raise ValueError("需要非空数值列表")
    return [number(v) for v in values]


def pairs(a, b):
    a, b = series(a), series(b)
    if len(a) != len(b):
        raise ValueError("配对列表长度不一致")
    return zip(a, b)


def ratio(a, b):
    if number(b) <= 0:
        raise ValueError("分母必须大于零")
    return number(a) / b


def percent(a, b):
    return 100 * ratio(a, b)


def plant_return(first_year_mwh, decline_pct, years, price, annual_cost, investment):
    if number(years) < 1 or int(years) != years:
        raise ValueError("评价年限须为正整数")
    if not 0 <= number(decline_pct) <= 100:
        raise ValueError("年衰减率须在0至100之间（百分数）")
    if min(number(first_year_mwh), number(annual_cost)) < 0:
        raise ValueError("首年发电量和年运营成本须非负")
    decline = decline_pct / 100
    # 等比数列的和；极小衰减率下用 log1p 和 expm1 避免相减损失精度。
    factor = years if decline == 0 else 1 if decline == 1 else -math.expm1(years * math.log1p(-decline)) / decline
    return percent(first_year_mwh * number(price) * factor - years * annual_cost, investment)


def total(a):
    return sum(series(a))


def energy(power, hours):
    terms = list(pairs(power, hours))
    if any(h <= 0 for _, h in terms):
        raise ValueError("每段时长必须大于零")
    return sum(p * h for p, h in terms)


def voltage(rates, weights):
    terms = list(pairs(rates, weights))
    if len(terms) != 4 or any(not 0 <= r <= 1 or w < 0 for r, w in terms):
        raise ValueError("需提供 A 至 D 四类合格率（0～1）和非负相对权重")
    # 将相对权重折算为合计 4 的系数，再按原表除以 4。
    return percent(sum(r * w for r, w in terms), sum(w for _, w in terms))


def voltage_hours(hours):
    values = series(hours)
    if len(values) != 4 or min(values) < 0:
        raise ValueError("需提供 A 至 D 四类非负累计小时数")
    return mean(values)


def difference(a, b):
    return number(a) - number(b)


def headroom(a, b):
    return sum(x - y for x, y in pairs(a, b))


def grouped(records, operation):
    if not isinstance(records, dict) or not records:
        raise ValueError("需要按类别提供非空字典")
    return {k: operation(v) for k, v in records.items()}


def profit(record):
    return (number(record["经营收入"]) + number(record["补偿及交易收入"])
            - number(record["运行成本"]) - number(record["投资及其他成本"]))


# 每行依次为计算函数、输出单位、调用该函数所需的具名字段。
RULES = {
    "供电电压合格率": (voltage, "%", "四类合格率", "四类权重"),
    "电压不合格时间": (voltage_hours, "h", "四类不合格小时数"),
    "供电可靠率": (lambda a,b: 100-percent(a,b), "%", "用户平均停电时间", "统计小时数"),
    "N-1通过率": (percent, "%", "通过场景数", "校核场景总数"),
    "统调可用容量": (total, "MW", "各电源有功出力上限"),
    "备用容量": (headroom, "MW", "各机组可用出力上限", "各机组实际出力"),
    "灵活性电源装机占比": (percent, "%", "灵活性电源装机", "新能源总装机"),
    "发电厂调峰能力": (headroom, "MW", "各电厂最大可调出力", "各电厂最小稳定出力"),
    "上调调节能力满足率": (percent, "%", "可用上调能力", "上调需求"),
    "下调调节能力满足率": (percent, "%", "可用下调能力", "下调需求"),
    "平均用电负荷率": (lambda a,b: mean(percent(x,y) for x,y in pairs(a,b)), "%", "各日平均负荷", "各日最大负荷"),
    "最大峰谷差": (difference, "MW", "统计期最大负荷", "统计期最小负荷"),
    "系统总运行成本": (lambda *xs: sum(map(number,xs)), "元", "机组运行成本", "需求响应成本", "储能运行成本", "购电及其他成本"),
    "单位供电成本": (ratio, "元/MWh", "系统总运行成本", "实际供电电量"),
    "线路平均负载率": (lambda a: mean(series(a)), "%", "同电压等级各线路负载率百分数"),
    "变压器平均负载率": (lambda a: mean(series(a)), "%", "各变压器负载率百分数"),
    "综合线损率": (percent, "%", "总损失电量", "总供电电量"),
    "新能源发电站投资回报率": (plant_return, "%", "首年发电量", "年衰减率", "评价年限", "平均电价", "年运营成本", "初始及后续投资总额"),
    "储能设备投资回报率": (percent, "%", "全生命周期累计净收益", "初始及后续投资总额"),
    "工程成本降低率": (lambda a,b: percent(difference(a,b),a), "%", "基准工程成本", "实施方案工程成本"),
    "各类主体净收益": (lambda a: grouped(a,profit), "元", "各主体收支"),
    "新能源容量渗透率": (percent, "%", "新能源装机容量", "总装机容量"),
    "新能源电量渗透率": (percent, "%", "新能源发电量", "总发电量"),
    "风电利用小时": (ratio, "h", "风电实际发电量", "风电总装机容量"),
    "光伏利用小时": (ratio, "h", "光伏实际发电量", "光伏总装机容量"),
    "清洁能源发电量": (total, "MWh", "各类清洁能源发电量"),
    "相对基准情景碳减排量": (difference, "tCO2", "基准情景碳排放量", "评价情景碳排放量"),
    "可调节负荷资源比例": (lambda a,b: percent(total(a),b), "%", "各可调节负荷容量", "统计期最高负荷"),
    "需求响应累计调节电网负荷量": (number, "MW", "事件实际调节功率合计"),
    "需求响应累计响应电量": (energy, "MWh", "各时段响应功率", "各时段小时数"),
    "抽水蓄能发电量": (energy, "MWh", "各时段发电功率", "各时段小时数"),
    "新型储能发电量": (energy, "MWh", "各时段放电功率", "各时段小时数"),
    "虚拟电厂可调节容量": (lambda a,b: total(a)-number(b), "MW", "各类资源有效可调容量", "重复聚合容量"),
    "聚合资源实际调用电量": (energy, "MWh", "各时段调用功率", "各时段小时数"),
    "绿电交易量": (total, "MWh", "各笔结算电量"),
    "清洁能源发电权交易电量": (total, "MWh", "各笔成交电量"),
    "省间交易电量": (lambda a,b: {"送电":total(a),"受电":total(b)}, "MWh", "送电成交电量列表", "受电成交电量列表"),
    "电力交换能力": (total, "MW", "各通道可用最大交换功率"),
    "辅助服务市场交易量": (lambda a: grouped(a,total), "按产品分别计量", "按产品及单位分组的成交量列表"),
    "电能替代电量": (total, "MWh", "各类替代新增用电量"),
    "电能替代净减排量": (difference, "tCO2", "被替代燃料基准排放量", "替代新增用电排放量"),
    "电能占终端能源消费比重": (percent, "%", "折算后电能消费量", "同单位终端能源消费总量"),
    "分布式光伏群调群控能力": (percent, "%", "可调控分布式光伏装机", "分布式光伏总装机"),
    "隔墙售电量": (total, "MWh", "各笔实际结算电量"),
    "车联网用户互动指数": (percent, "%", "可参与V2G充电设施容量", "充电设施总容量"),
    "V2G上网电量": (energy, "MWh", "各时段送电功率", "各时段小时数"),
    "碳排放权交易量": (total, "tCO2", "各笔成交量"),
}


def _indicator_rule(name, inputs):
    if name == '需求响应累计调节电网负荷量' and '各次事件实际调节功率' in inputs:
        if '事件实际调节功率合计' in inputs:
            raise ValueError('事件调节功率明细和合计只能填写一种')
        return (total, 'MW', '各次事件实际调节功率')
    if name == '新能源发电站投资回报率' and ('各年发电收益' in inputs or '各年运营成本' in inputs):
        if any(field in inputs for field in RULES[name][2:-1]):
            raise ValueError('逐年收支与首年发电量推算参数不能混填')
        return (lambda a,b,c: percent(headroom(a,b),c), '%', '各年发电收益','各年运营成本','初始及后续投资总额')
    return RULES[name]


def calculate_indicator(name, inputs):
    """读取该指标所需的字段并计算原值。"""
    if name not in RULES:
        raise ValueError(f"未知指标：{name}")
    operation, _, *fields = _indicator_rule(name, inputs)
    try:
        return operation(*(inputs[field] for field in fields))
    except (KeyError, TypeError, ValueError, ZeroDivisionError) as exc:
        raise ValueError(f"{name} 输入有误：{exc}") from exc


def _leaves(scene):
    if scene not in CATALOG['场景']:
        raise ValueError(f'未知场景：{scene}')
    return [name for groups in CATALOG['场景'][scene].values() for names in groups.values() for name in names]


def validate_timeseries(timeseries):
    """校验完整平年小时平均功率，返回datetime时间及数值列。"""
    if not isinstance(timeseries, dict) or '时刻' not in timeseries:
        raise ValueError('时序需要时刻列')
    times = []
    for value in timeseries['时刻']:
        try:
            stamp = value if isinstance(value, datetime) else datetime.fromisoformat(value)
        except (TypeError, ValueError) as exc:
            raise ValueError(f'无效时刻：{value}') from exc
        if stamp.tzinfo is not None:
            raise ValueError('时刻须为本地无时区时间')
        times.append(stamp)
    if len(times) != 8760:
        raise ValueError(f'全年核算需要8760条逐小时记录，实际为{len(times)}条')
    year = times[0].year
    if calendar.isleap(year) or times != [datetime(year, 1, 1)+timedelta(hours=h) for h in range(8760)]:
        raise ValueError('时刻须覆盖同一平年1月1日00:00至12月31日23:00，无重复、缺口或乱序')
    values = {}
    for column, sequence in timeseries.items():
        if column == '时刻':
            continue
        if not isinstance(sequence, (list, tuple)) or len(sequence) != len(times):
            raise ValueError(f'{column} 长度须与时刻列一致')
        try:
            values[column] = series(sequence)
        except ValueError as exc:
            raise ValueError(f'{column}：{exc}') from exc
        if column.endswith('_MW') and min(values[column]) < 0:
            raise ValueError(f'{column} 须为非负功率，充放电或送受电请分列提供')
    return times, values


def _derive(timeseries, supplied):
    inputs = {name: dict(fields) for name, fields in supplied.items()}
    summary = {}
    if not timeseries:
        return inputs, summary
    times, values = validate_timeseries(timeseries)
    summary = {'年份': times[0].year, '小时数': len(times), '电量汇总_MWh': {
        name: math.fsum(seq) for name, seq in values.items() if name.endswith('_MW')}}

    def put(name, fields):
        existing = inputs.setdefault(name, {})
        for key, value in fields.items():
            if key in existing and existing[key] != value:
                raise ValueError(f'{name}/{key} 同时收到不一致的时序与统计输入')
            existing[key] = value

    load = values.get('用电负荷_MW')
    if load is not None:
        days = [load[i:i+24] for i in range(0, 8760, 24)]
        put('最大峰谷差', {'统计期最大负荷': max(load), '统计期最小负荷': min(load)})
        put('平均用电负荷率', {'各日平均负荷': [mean(day) for day in days], '各日最大负荷': [max(day) for day in days]})
        put('可调节负荷资源比例', {'统计期最高负荷': max(load)})
    for source in ['风电', '光伏']:
        actual = values.get(source+'实际出力_MW')
        if actual is not None:
            put(source+'利用小时', {source+'实际发电量': math.fsum(actual)})
    generation_columns = ['风电实际出力_MW', '光伏实际出力_MW', '常规发电功率_MW']
    if all(column in values for column in generation_columns):
        renewable = math.fsum(values['风电实际出力_MW'])+math.fsum(values['光伏实际出力_MW'])
        generation = renewable+math.fsum(values['常规发电功率_MW'])
        put('新能源电量渗透率', {'新能源发电量':renewable, '总发电量':generation})
    mappings = {
        '储能放电功率_MW': ('新型储能发电量', '各时段放电功率'),
        '需求响应功率_MW': ('需求响应累计响应电量', '各时段响应功率'),
        '抽水蓄能发电功率_MW': ('抽水蓄能发电量', '各时段发电功率'),
        '聚合资源调用功率_MW': ('聚合资源实际调用电量', '各时段调用功率'),
        'V2G送电功率_MW': ('V2G上网电量', '各时段送电功率'),
    }
    for column, (name, field) in mappings.items():
        if column in values:
            put(name, {field: values[column], '各时段小时数': [1]*8760})
    if '实际供电功率_MW' in values:
        put('单位供电成本', {'实际供电电量': math.fsum(values['实际供电功率_MW'])})
    return inputs, summary


def score(value, bounds):
    if isinstance(value, dict):
        value = value[bounds['分项']]
        bounds = bounds['区间']
    if not isinstance(bounds, (list, tuple)) or len(bounds) != 2:
        raise ValueError('评分区间须包含零分与满分对应的两个原值')
    low, high = map(number, bounds)
    if low == high:
        raise ValueError('零分与满分基准不能相等')
    return max(0, min(100, 100*(number(value)-low)/(high-low)))


def _aggregate(path, scores, weights):
    if path not in weights:
        return None
    local = weights[path]
    if not isinstance(local, dict) or set(local) != set(scores):
        raise ValueError(f'{path} 权重须覆盖该节点全部子项')
    values = [number(w) for w in local.values()]
    if min(values) < 0 or math.fsum(values) <= 0:
        raise ValueError(f'{path} 权重须非负且合计大于零')
    if any(scores[name] is None for name, weight in local.items() if weight > 0):
        return None
    return math.fsum(scores[name]*weight for name, weight in local.items() if weight > 0)/math.fsum(values)


def calculate_scenario(scene, policy, timeseries=None, data=None, bounds=None, weights=None):
    """核算一个年度运行方案。policy 是政策记录，timeseries 是列名到逐小时数组的字典，
    data 是三级指标到具名台账字段的字典。缺项返回 None 和具体字段，真实零值保留。
    bounds 含每项零分与满分原值；weights 提供各父节点的局部权重。
    """
    names = _leaves(scene)
    if not isinstance(policy, dict):
        raise ValueError('policy须为政策参数字典')
    data, bounds, weights = data or {}, bounds or {}, weights or {}
    if not isinstance(data, dict):
        raise ValueError('data须按三级指标名称提供字典')
    unknown = (set(data)|set(bounds))-set(names)
    if unknown:
        raise ValueError(f'场景未配置这些指标：{sorted(unknown)}')
    if any(not isinstance(fields, dict) for fields in data.values()):
        raise ValueError('每项指标输入须为具名字段字典')
    tree = CATALOG['场景'][scene]
    paths = {'综合', *tree, *(f'{a}/{b}' for a, groups in tree.items() for b in groups)}
    if set(weights)-paths:
        raise ValueError(f'未知权重路径：{sorted(set(weights)-paths)}')
    inputs, summary = _derive(timeseries, data)
    raw = {}
    for name in names:
        fields = inputs.get(name, {})
        if name == '单位供电成本' and '系统总运行成本' not in fields and '系统总运行成本' in raw:
            cost = raw['系统总运行成本']['原始值']
            if cost is not None:
                fields = dict(fields, 系统总运行成本=cost)
        needed = _indicator_rule(name, fields)[2:]
        missing = [field for field in needed if field not in fields or fields[field] is None]
        entry = {'原始值': None, '单位': RULES[name][1], '状态': '缺少输入', '缺失字段': missing, '错误': None, '得分': None, '评分状态': '未提供评分基准'}
        if not missing:
            try:
                if name == '供电可靠率' and number(fields['统计小时数']) != 8760:
                    raise ValueError('年度核算的供电可靠率统计小时数须为8760')
                entry['原始值'] = calculate_indicator(name, fields)
                entry['状态'] = '已计算'
            except ValueError as exc:
                entry['状态'], entry['错误'] = '输入无效', str(exc)
        if name in bounds:
            entry['评分状态'] = '缺少有效原值'
            if entry['状态'] == '已计算':
                try:
                    entry['得分'] = score(entry['原始值'], bounds[name])
                    entry['评分状态'] = '已评分'
                except (KeyError, ValueError, TypeError) as exc:
                    entry['评分状态'] = '评分基准无效'
                    entry['错误'] = str(exc)
        raw[name] = entry
    middle, top = {}, {}
    for dimension, groups in tree.items():
        middle[dimension] = {}
        for group, leaves in groups.items():
            middle[dimension][group] = _aggregate(f'{dimension}/{group}', {n:raw[n]['得分'] for n in leaves}, weights)
        top[dimension] = _aggregate(dimension, middle[dimension], weights)
    return {'场景': scene, '政策参数': dict(policy), '三级指标': raw, '二级得分': middle, '一级得分': top,
            '综合得分': _aggregate('综合', top, weights), '时序汇总': summary,
            '核算统计': {'指标总数': len(raw), '已计算': sum(v['状态']=='已计算' for v in raw.values()),
                       '缺少输入': sum(v['状态']=='缺少输入' for v in raw.values()), '输入无效': sum(v['状态']=='输入无效' for v in raw.values())}}


def _merge_case(shared, case):
    if not isinstance(case, dict):
        raise ValueError('方案须为包含policy、timeseries、data的字典')
    shared = shared or {}
    time = dict(shared.get('timeseries') or {})
    time.update(case.get('timeseries') or {})
    data = {name:dict(fields) for name,fields in (shared.get('data') or {}).items()}
    for name, fields in (case.get('data') or {}).items():
        data.setdefault(name, {}).update(fields)
    return {'policy': case.get('policy') or {}, 'timeseries':time or None, 'data':data}


def _delta(before, after):
    if before is None or after is None:
        return None
    if isinstance(before, dict) and isinstance(after, dict):
        return {key:_delta(before.get(key), after.get(key)) for key in dict.fromkeys([*before, *after])}
    return number(after)-number(before)


def compare_policies(scene, baseline, candidate, shared=None, bounds=None, weights=None):
    """比较同年度的两套外部运行结果，变化量为待评减基准。
    baseline 和 candidate 各含 policy、timeseries、data；shared 可提供相同时刻、
    风光可发功率、基础负荷及设备台账。实际出力分别由两套方案传入。
    """
    shared = shared or {}
    basis = shared.get('负荷口径', '响应后用电负荷')
    if basis not in ['响应后用电负荷', '基础用电负荷']:
        raise ValueError('负荷口径应为响应后用电负荷或基础用电负荷')
    before_case, after_case = _merge_case(shared, baseline), _merge_case(shared, candidate)
    for case in [before_case, after_case]:
        sequence = case['timeseries']
        if basis == '基础用电负荷' and sequence:
            sequence.pop('用电负荷_MW', None)
            if '基础用电负荷_MW' in sequence:
                sequence['用电负荷_MW'] = sequence['基础用电负荷_MW']
    if before_case['timeseries'] and after_case['timeseries']:
        before_times, _ = validate_timeseries(before_case['timeseries'])
        after_times, _ = validate_timeseries(after_case['timeseries'])
        if before_times != after_times:
            raise ValueError('政策比较须使用同一年度和同一小时序列')
    emission_name = '相对基准情景碳减排量'
    baseline_emission = before_case['data'].get(emission_name, {}).get('评价情景碳排放量')
    if baseline_emission is not None:
        for case in [before_case, after_case]:
            fields = case['data'].setdefault(emission_name, {})
            if '基准情景碳排放量' in fields and fields['基准情景碳排放量'] != baseline_emission:
                raise ValueError('碳减排基准与基准方案排放不一致')
            fields['基准情景碳排放量'] = baseline_emission
    before = calculate_scenario(scene, **before_case, bounds=bounds, weights=weights)
    after = calculate_scenario(scene, **after_case, bounds=bounds, weights=weights)
    changes = {}
    for name, entry in before['三级指标'].items():
        other = after['三级指标'][name]
        changes[name] = {'基准值': entry['原始值'], '待评值': other['原始值'],
                         '变化量': _delta(entry['原始值'], other['原始值']), '单位': entry['单位'],
                         '变化量单位': '百分点' if entry['单位']=='%' else entry['单位'],
                         '基准状态': entry['状态'], '待评状态': other['状态'],
                         '基准缺失字段':entry['缺失字段'], '待评缺失字段':other['缺失字段'],
                         '得分变化量': _delta(entry['得分'], other['得分'])}
    return {'场景':scene, '负荷口径':basis, '基准方案':before, '待评方案':after, '三级指标变化':changes,
            '一级得分变化':_delta(before['一级得分'], after['一级得分']),
            '综合得分变化':_delta(before['综合得分'], after['综合得分'])}


