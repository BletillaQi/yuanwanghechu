"""六类场景政策效能指标核算程序。

读取 Excel 工作簿，按所选场景计算指标原值、分层得分及方案差值。

场景选择与计算
    场景名称可选“海上风电大规模接入”“海岛能源自平衡”“新能源高渗透率配电网”
    “极端天气下区域电网应对”“虚拟电厂”“电碳市场协同”，也可选“全部”。
    程序按“场景数据集”表匹配数据集，再按该场景的指标目录选取公式。
    各场景可使用各自的数据集。每个场景的基准与待评方案共用该场景的评分配置。
    选择“全部”会逐个场景核算，分别返回结果。

命令行调用（将脚本和工作簿放在同一目录，读取 Excel 需要 openpyxl）
    python policy_indicators.py --workbook 六类场景输入数据.xlsx --scene 海岛能源自平衡 --output 海岛结果.json
    python policy_indicators.py --workbook 六类场景输入数据.xlsx --scene 全部 --output 六场景结果.json
    省略 --scene 时，读取“使用说明”表中“场景”右侧的值。

功率 MW，电量 MWh，时间 h，金额元，排放 tCO2。百分数以0至100为尺度。
数据按三级指标名称和具名字段提供。缺失输入逐项记录，显式0作为有效输入。
年度时序使用同一平年8760个连续小时。评分须显式提供区间及逐级权重。
“用电负荷_MW”是所选计量边界的实际用电，基础用电负荷仅作外部条件。
“常规发电功率_MW”须包含风光以外全部发电机（含水电）的实际功率，
不含储能放电与外购电；仅与两列完整风光实际出力共同出现时推导电量渗透率。

"""
import calendar
import csv
from datetime import datetime, timedelta
import json
import math
from pathlib import Path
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
    },
    # 以下公式文本仅供人工核对。程序不解析这些文本，实际计算由 RULES 中的函数执行。
    "公式": {
        "供电电压合格率": "供电电压合格率＝（A、B、C、D类电压合格率按对应权重加权汇总）÷4 ×100%",
        "电压不合格时间": "电压不合格时间＝Σ（（A、B、C、D类电压不合格累计时间））÷4",
        "供电可靠率": "供电可靠率＝（1－用户平均停电时间÷统计期间小时数）×100%\n用户平均停电时间计入全部统计范围内的停电影响。",
        "N-1通过率": "N-1通过率＝通过N-1安全校核的故障场景数÷N-1校核故障场景总数×100%",
        "统调可用容量": "统调可用容量＝Σ（统调可用电源有功出力上限）",
        "备用容量": "备用容量＝Σ（机组可用出力上限－机组实际出力）",
        "灵活性电源装机占比": "灵活性电源装机占比＝灵活性电源装机容量÷新能源总装机容量×100%",
        "发电厂调峰能力": "发电厂调峰能力＝Σ（电厂最大可调出力－最小稳定出力）",
        "上调调节能力满足率": "上调调节能力满足率＝可用上调调节能力÷上调调节需求×100%",
        "下调调节能力满足率": "下调调节能力满足率＝可用下调调节能力÷下调调节需求×100%",
        "平均用电负荷率": "平均用电负荷率＝Σ（统计期内每日负荷率）÷统计天数×100%，每日负荷率＝日平均负荷÷日最大负荷",
        "最大峰谷差": "最大峰谷差＝统计期内最大负荷－统计期内最小负荷",
        "系统总运行成本": "系统总运行成本＝机组运行成本＋需求响应成本＋储能运行成本＋购电及其他纳入核算的运行成本",
        "单位供电成本": "单位供电成本＝系统总运行成本÷实际供电电量",
        "线路平均负载率": "线路平均负载率＝Σ（统计期内线路负载率）÷对应电压等级线路条数",
        "变压器平均负载率": "变压器平均负载率＝Σ（统计期内地区变压器负载率）÷地区变压器台数",
        "综合线损率": "综合线损率＝总损失电量÷总供电电量×100%",
        "新能源发电站投资回报率": "第y年发电量＝首年发电量×(1－年衰减率/100)^(y－1)；回报率＝Σ(第y年发电量×平均电价－年运营成本)÷初始及后续投资总额×100%",
        "储能设备投资回报率": "储能设备投资回报率＝储能全生命周期累计净收益÷储能初始投资及后续投资总额×100%",
        "工程成本降低率": "工程成本降低率＝（基准工程成本－实施方案工程成本）÷基准工程成本×100%",
        "各类主体净收益": "各类主体净收益＝各类主体经营收入＋政策补偿及交易收入－运行成本－投资及其他应计成本",
        "新能源容量渗透率": "新能源容量渗透率＝新能源装机容量÷总装机容量×100%",
        "新能源电量渗透率": "新能源电量渗透率＝新能源发电量÷总发电量×100%",
        "风电利用小时": "风电利用小时＝风电实际发电量÷风电总装机容量",
        "清洁能源发电量": "清洁能源发电量＝Σ（水电、风电、光伏等纳入统计范围的清洁能源发电量）",
        "相对基准情景碳减排量": "相对基准情景碳减排量＝基准情景系统碳排放量－评价情景系统碳排放量",
        "可调节负荷资源比例": "可调节负荷资源比例＝Σ（可调节负荷资源容量）÷统计期间最高负荷×100%",
        "需求响应累计调节电网负荷量": "需求响应累计调节电网负荷量＝Σ（各次需求响应事件实际调节负荷功率）",
        "需求响应累计响应电量": "需求响应累计响应电量＝Σ（各时段实际响应功率×时段长度）",
        "抽水蓄能发电量": "抽水蓄能发电量＝Σ（各时段抽水蓄能发电平均功率×时段长度）",
        "新型储能发电量": "新型储能发电量＝Σ（各时段储能放电平均功率×时段长度）",
        "虚拟电厂可调节容量": "虚拟电厂可调节容量＝Σ（各类资源有效可调节容量）－重复聚合容量",
        "聚合资源实际调用电量": "聚合资源实际调用电量＝Σ（各时段聚合资源实际调用平均功率×时段长度）",
        "绿电交易量": "绿电交易量＝Σ（统计期内完成结算的绿色电力交易电量）",
        "清洁能源发电权交易电量": "清洁能源发电权交易电量＝Σ（统计期内清洁能源发电权交易实际成交电量）",
        "省间交易电量": "省间交易电量＝Σ（统计期内省间实际成交电量），送电量与受电量按统一统计边界分别记录",
        "电力交换能力": "电力交换能力＝Σ（联络线或跨区通道可用最大交换功率）",
        "辅助服务市场交易量": "辅助服务市场交易量＝Σ（统计期内各类辅助服务产品实际成交量），容量型和电量型产品分别统计",
        "光伏利用小时": "光伏利用小时＝光伏实际发电量÷光伏总装机容量",
        "电能替代电量": "电能替代电量＝Σ（统计期内由电能替代燃煤、燃油、燃气等终端能源形成的新增用电量）",
        "电能替代净减排量": "电能替代净减排量＝被替代燃料对应的基准排放量－电能替代新增用电对应的排放量",
        "电能占终端能源消费比重": "电能占终端能源消费比重＝终端能源消费中的电能消费量÷终端能源消费总量×100%",
        "分布式光伏群调群控能力": "分布式光伏群调群控能力＝可被调控的分布式光伏装机容量÷分布式光伏总装机容量×100%",
        "隔墙售电量": "隔墙售电量＝Σ（统计期内分布式电源与隔墙用户之间实际结算电量）",
        "车联网用户互动指数": "车联网用户互动指数＝可参与V2G的充电设施容量÷充电设施总容量×100%",
        "V2G上网电量": "V2G上网电量＝Σ（各时段V2G向电网送电平均功率×时段长度）",
        "碳排放权交易量": "碳排放权交易量＝Σ（统计期内碳排放配额或碳排放权实际成交量）"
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


def calculate_all(policy, timeseries=None, data=None, bounds=None, weights=None):
    """从输入数据中选取各场景所需的指标，分别计算六个场景。"""
    unknown = (set(data or {}) | set(bounds or {}))-set(RULES)
    if unknown:
        raise ValueError(f'未知指标：{sorted(unknown)}')
    results = {}
    for scene in CATALOG['场景']:
        names = set(_leaves(scene))
        scene_weights = (weights or {}).get(scene, {})
        results[scene] = calculate_scenario(scene, policy, timeseries,
            {k:v for k,v in (data or {}).items() if k in names},
            {k:v for k,v in (bounds or {}).items() if k in names}, scene_weights)
    return results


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


def calculate(场景, 数据, 评分基准=None, 权重=None):
    """兼容旧中文版单场景入口，评分采用显式权重。"""
    return calculate_scenario(场景, {}, data=数据, bounds=评分基准, weights=权重)


def calculate_from_csv(scene, path, *, step_minutes=60, wind_mw=None, solar_mw=None,
                       data=None, bounds=None, weights=None, policy=None):
    """读取UTF-8 CSV，实际出力与可发功率分别核算。"""
    if step_minutes != 60:
        raise ValueError('全年核算的步长固定为1小时')
    with Path(path).open(encoding='utf-8-sig', newline='') as stream:
        reader = csv.DictReader(stream)
        fields = reader.fieldnames or []
        if len(fields) != len(set(fields)) or '时刻' not in fields:
            raise ValueError('CSV须有唯一列名和时刻列')
        timeseries = {field:[] for field in fields}
        for row in reader:
            for field in fields:
                try:
                    timeseries[field].append(row[field] if field=='时刻' else float(row[field]))
                except (TypeError, ValueError) as exc:
                    raise ValueError(f'CSV第{reader.line_num}行/{field}：需要有效数值') from exc
    supplied = {name:dict(values) for name,values in (data or {}).items()}
    for source, capacity in [('风电', wind_mw), ('光伏', solar_mw)]:
        if capacity is not None:
            if number(capacity) < 0:
                raise ValueError(f'{source}装机不得为负')
            if source+'利用小时' in _leaves(scene):
                target = supplied.setdefault(source+'利用小时', {})
                key = source+'总装机容量'
                if key in target and target[key] != capacity:
                    raise ValueError(f'{source}装机存在不一致输入')
                target[key] = capacity
    return calculate_scenario(scene, policy or {}, timeseries, supplied, bounds, weights)


def _table_rows(sheet):
    """按字段名定位输入表头，跳过 A 列序号。"""
    anchor = {'评分设置':'权重路径','补充输入':'数据字段','场景数据集':'场景','年度时序':'时刻','政策方案':'参数'}[sheet.title]
    rows = sheet.iter_rows(min_col=2, values_only=True)
    for line, header in enumerate(rows, 1):
        if anchor in header:
            break
    else:
        raise ValueError(f'{sheet.title} 缺少表头 {anchor}')
    columns = [(i, name) for i, name in enumerate(header) if name is not None]
    if not columns or len({name for _, name in columns}) != len(columns):
        raise ValueError(f'{sheet.title} 缺少表头或表头重复')
    for i, row in enumerate(rows, line + 1):
        record = {name: row[j] for j, name in columns}
        if any(value is not None for value in record.values()):
            yield i, record


def _input_value(value):
    if isinstance(value, str):
        value = value.strip()
        if not value:
            return None
        if value.startswith('='):
            raise ValueError('输入单元格须填数值或 JSON，请将公式计算结果粘贴为值')
        if value.startswith(('[', '{')):
            return json.loads(value)
    return value


# 同名的原始字段按业务对象区分。映射在 Python 内维护，输入工作簿只记录物理量。
LEDGER_NAMES = {
    ('新能源发电站投资回报率','初始及后续投资总额'): '新能源发电站全寿命投资总额',
    ('储能设备投资回报率','初始及后续投资总额'): '储能全寿命投资总额',
    ('抽水蓄能发电量','各时段小时数'): '抽蓄记录时长',
    ('抽水蓄能发电量','各时段发电功率'): '抽蓄记录发电功率',
    ('聚合资源实际调用电量','各时段小时数'): '聚合调用记录时长',
    ('聚合资源实际调用电量','各时段调用功率'): '聚合调用记录功率',
    ('V2G上网电量','各时段小时数'): '车辆送电记录时长',
    ('V2G上网电量','各时段送电功率'): '车辆送电记录功率',
    ('绿电交易量','各笔结算电量'): '绿电逐笔结算电量',
    ('清洁能源发电权交易电量','各笔成交电量'): '发电权逐笔成交电量',
    ('隔墙售电量','各笔实际结算电量'): '隔墙售电逐笔结算电量',
    ('碳排放权交易量','各笔成交量'): '碳配额逐笔成交量',
    ('需求响应累计响应电量','各时段小时数'): '需求响应记录时长',
    ('新型储能发电量','各时段小时数'): '储能放电记录时长',
}


def _read_dataset(book, dataset, single_dataset):
    shared = {'timeseries': {}, 'data': {}}
    cases = {name: {'timeseries': {}, 'data': {}, 'policy': {}} for name in ('基准','待评')}
    common_policy = {}
    for index, r in _table_rows(book['政策方案']):
        if r['数据集'] != dataset:
            continue
        key = r['参数']
        if key in common_policy or any(key in case['policy'] for case in cases.values()):
            raise ValueError(f'政策方案第 {index} 行重复定义 {key}')
        common = _input_value(r['共用值'])
        if common is not None:
            if any(r[side+'值'] is not None for side in cases):
                raise ValueError(f'{key} 同时填写共用和方案值')
            common_policy[key] = common
        for side, case in cases.items():
            case['policy'][key] = common if common is not None else _input_value(r[side+'值'])
    if not cases['基准']['policy']:
        raise ValueError(f'政策方案中无数据集 {dataset}')
    for indicator, field in [('风电利用小时','风电总装机容量'),('光伏利用小时','光伏总装机容量'),
                             ('新能源容量渗透率','总装机容量')]:
        if field in common_policy:
            shared['data'][indicator] = {field:common_policy[field]}
    ledger = {LEDGER_NAMES.get((name, field), field):(name, field)
              for name, rule in RULES.items() for field in rule[2:]}
    ledger['各次事件实际调节功率'] = ('需求响应累计调节电网负荷量', '各次事件实际调节功率')
    for field in ('各年发电收益', '各年运营成本'):
        ledger[field] = ('新能源发电站投资回报率', field)
    seen = set()
    for index, r in _table_rows(book['补充输入']):
        if '数据集' not in r and not single_dataset:
            raise ValueError('多个数据集共用工作簿时，补充输入须填写“数据集”列')
        if r.get('数据集', dataset) != dataset:
            continue
        raw_name = r['数据字段']
        if raw_name not in ledger or raw_name in seen:
            raise ValueError(f'补充输入第 {index} 行：数据字段未知或重复 {raw_name}')
        seen.add(raw_name)
        indicator, field = pair = ledger[raw_name]
        for column, target in [('共用值', shared), ('基准值', cases['基准']), ('待评值', cases['待评'])]:
            value = _input_value(r[column])
            if value is None:
                continue
            fields = target['data'].setdefault(indicator, {})
            if field in fields and fields[field] != value:
                raise ValueError(f'补充输入第 {index} 行与设备配置冲突：{pair}')
            if column != '共用值' and field in shared['data'].get(indicator, {}):
                raise ValueError(f'补充输入第 {index} 行同时定义共用及方案字段：{pair}')
            fields[field] = value
    series = {}
    for index, r in _table_rows(book['年度时序']):
        if r['数据集'] != dataset:
            continue
        if r['时段小时数'] != 1:
            raise ValueError(f'年度时序第 {index} 行的时段长度须为 1 h')
        for col, value in r.items():
            if col not in ('数据集','时段小时数'):
                series.setdefault(col, []).append(value)
    if series:
        for col, values in series.items():
            if all(v is None for v in values) and col != '时刻':
                continue
            if any(v is None for v in values):
                raise ValueError(f'数据集 {dataset} 的时序列 {col} 存在空值')
            side, sep, key = col.partition('_')
            if sep and side in cases:
                target = cases[side]
                key = '用电负荷_MW' if key == '响应后负荷_MW' else key
            else:
                target, key = shared, col
            target['timeseries'][key] = values
    return shared, cases


def _workbook_scoring(tree, rows):
    bounds, weights = {}, {}
    def children(parent, names):
        weights[parent] = {n: rows[f'{parent}/{n}']['局部权重'] for n in names}
    children('综合', tree)
    for dimension, groups in tree.items():
        children(dimension, groups)
        for group, names in groups.items():
            parent = f'{dimension}/{group}'
            children(parent, names)
            for name in names:
                row = rows[f'{parent}/{name}']
                interval = [row['零分原值'], row['满分原值']]
                part = row['评分分项']
                bounds[name] = {'分项': part, '区间': interval} if part else interval
    return bounds, weights


def run_workbook(path, output=None, scene=None):
    """读取固定格式 XLSX，返回以场景名为键的结果字典。

    scene 可指定一个场景或“全部”，省略时读取“使用说明”表中的“场景”。
    基准和待评方案共用工作簿中的评分区间和权重。任一适用三级指标缺分时，
    本批次报错；所有场景核算成功后才写入可选的 output JSON。
    """
    import os
    import tempfile
    from openpyxl import load_workbook

    source = Path(path).resolve(strict=True)
    dest = Path(output).resolve() if output is not None else None
    if dest is not None and (dest == source or dest.suffix.lower() != '.json'):
        raise ValueError('结果文件请指定独立的 .json 路径')
    book = load_workbook(source, read_only=True)
    try:
        settings = {}
        for key, value in book['使用说明'].iter_rows(min_col=2, max_col=3, values_only=True):
            if key in ('场景', '负荷口径'):
                if key in settings:
                    raise ValueError(f'使用说明中重复填写了“{key}”')
                settings[key] = value
        selection = scene or settings.get('场景')
        if not selection:
            raise ValueError('请在使用说明中填写“场景”，或用 --scene 指定场景')
        scenes = list(CATALOG['场景']) if selection == '全部' else [selection]
        scope = settings.get('负荷口径')
        if scope not in ('基础','响应后','基础用电负荷','响应后用电负荷'):
            raise ValueError('请在使用说明的“负荷口径”一行填写“基础”或“响应后”')
        mapping = {}
        for _, row in _table_rows(book['场景数据集']):
            name = row['场景']
            if name in mapping:
                raise ValueError(f'{name} 配置了多个数据集')
            mapping[name] = row['数据集']
        scoring = {}
        for _, row in _table_rows(book['评分设置']):
            path = row['权重路径']
            if path in scoring:
                raise ValueError(f'评分设置重复路径：{path}')
            scoring[path] = row
        datasets, results = {}, {}
        for name in scenes:
            if name not in CATALOG['场景'] or not mapping.get(name):
                raise ValueError(f'未知场景或未指定数据集：{name}')
            dataset = mapping[name]
            if dataset not in datasets:
                datasets[dataset] = _read_dataset(book, dataset, len(set(mapping.values())) == 1)
            shared, cases = datasets[dataset]
            names = {leaf for groups in CATALOG['场景'][name].values() for leaves in groups.values() for leaf in leaves}
            def select_fields(payload):
                return dict(payload, data={k:v for k,v in payload['data'].items() if k in names})
            common = select_fields(shared)
            common['负荷口径'] = '基础用电负荷' if scope.startswith('基础') else '响应后用电负荷'
            bounds, weights = _workbook_scoring(CATALOG['场景'][name], scoring)
            result = compare_policies(name, select_fields(cases['基准']), select_fields(cases['待评']),
                                      common, bounds, weights)
            for side in ('基准方案', '待评方案'):
                for indicator, entry in result[side]['三级指标'].items():
                    if entry['得分'] is None:
                        reason = entry['错误'] or entry['缺失字段'] or entry['评分状态']
                        raise ValueError(f'{name} / {side} / {indicator}：{reason}')
            results[name] = result
        if dest is not None:
            fd, temp_name = tempfile.mkstemp(dir=dest.parent, suffix='.json')
            try:
                with os.fdopen(fd, 'w', encoding='utf-8') as stream:
                    json.dump(results, stream, ensure_ascii=False, indent=2, allow_nan=False)
                os.replace(temp_name, dest)
            finally:
                Path(temp_name).unlink(missing_ok=True)
        return results
    finally:
        book.close()


def main():
    import argparse
    parser = argparse.ArgumentParser(description='读取固定格式 Excel，核算场景指标和分层得分。')
    parser.add_argument('--workbook', required=True, type=Path, help='含评分设置的输入工作簿')
    parser.add_argument('--output', type=Path, help='结果 JSON 路径，默认输出到终端')
    parser.add_argument('--scene', choices=['全部', *CATALOG['场景']], help='默认采用表内场景')
    args = parser.parse_args()
    results = run_workbook(args.workbook, args.output, args.scene)
    if args.output is None:
        print(json.dumps(results, ensure_ascii=False, indent=2, allow_nan=False))


if __name__ == '__main__':
    main()
