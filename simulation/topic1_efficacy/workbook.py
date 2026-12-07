"""把用户上传的年度核算工作簿转换为平台核算输入。"""

import json
from zipfile import ZipFile

from openpyxl import load_workbook

from .indicators import CATALOG, RULES, _leaves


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



def read_workbook(path, scene):
    """读取选定场景的输入，返回核算参数和工作簿来源信息。"""
    with ZipFile(path) as archive:
        if sum(info.file_size for info in archive.infolist()) > 128 << 20:
            raise ValueError("工作簿解压后超过 128 MiB")
    book = load_workbook(path, read_only=True)
    try:
        settings = {}
        for key, value in book["使用说明"].iter_rows(min_col=2, max_col=3, values_only=True):
            if key in ("负荷口径", "数据性质"):
                if key in settings:
                    raise ValueError(f"使用说明中重复填写了 {key}")
                settings[key] = value
        basis = {
            "基础": "基础用电负荷", "响应后": "响应后用电负荷",
            "基础用电负荷": "基础用电负荷", "响应后用电负荷": "响应后用电负荷",
        }.get(settings.get("负荷口径"))
        if basis is None:
            raise ValueError("请在使用说明中填写负荷口径：基础或响应后")

        mapping = {}
        for _, row in _table_rows(book["场景数据集"]):
            name = row["场景"]
            if name in mapping:
                raise ValueError(f"{name} 配置了多个数据集")
            mapping[name] = row
        entry = mapping.get(scene)
        if not entry or not entry["数据集"]:
            raise ValueError(f"场景数据集表未给 {scene} 指定数据集")
        dataset = entry["数据集"]

        scoring = {}
        for _, row in _table_rows(book["评分设置"]):
            path = row["权重路径"]
            if path in scoring:
                raise ValueError(f"评分设置重复路径：{path}")
            scoring[path] = row
        try:
            bounds, weights = _workbook_scoring(CATALOG["场景"][scene], scoring)
        except KeyError as exc:
            raise ValueError(f"评分设置缺少字段或路径：{exc.args[0]}") from exc

        single = len({row["数据集"] for row in mapping.values()}) == 1
        shared, cases = _read_dataset(book, dataset, single)
        names = set(_leaves(scene))
        for case in (shared, *cases.values()):
            case["data"] = {name: fields for name, fields in case["data"].items() if name in names}
        shared["负荷口径"] = basis
        nature = entry.get("数据性质") or settings.get("数据性质")
        source = {"dataset": str(dataset)}
        if nature:
            source["dataNature"] = str(nature)
        return dict(shared=shared, baseline=cases["基准"], candidate=cases["待评"],
                    bounds=bounds, weights=weights), source
    finally:
        book.close()


