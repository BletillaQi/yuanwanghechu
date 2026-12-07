"""Go 平台调用的课题一年度核算入口。"""

import argparse
import hashlib
import json
import sys
from xml.etree.ElementTree import ParseError
from zipfile import BadZipFile

from .indicators import CATALOG, compare_policies, _leaves

SCENES = {
    "offshore": "海上风电大规模接入",
    "island": "海岛能源自平衡",
    "distribution": "新能源高渗透率配电网",
    "weather": "极端天气下区域电网应对",
    "vpp": "虚拟电厂",
    "carbon": "电碳市场协同",
}


def evaluate(scene, mode, path):
    if mode == "file":
        from .workbook import read_workbook
        payload, source = read_workbook(path, scene)
    else:
        from .stream import read_stream
        with open(path, encoding="utf-8-sig") as stream:
            payload, source = read_stream(stream)

    names = set(_leaves(scene))
    if payload["bounds"].keys() != names:
        missing = names - payload["bounds"].keys()
        extra = payload["bounds"].keys() - names
        raise ValueError(f"评分区间字段不匹配，缺少 {sorted(missing)}，多出 {sorted(extra)}")
    catalog = CATALOG["场景"][scene]
    paths = {"综合", *catalog, *(f"{dim}/{group}" for dim, groups in catalog.items() for group in groups)}
    if payload["weights"].keys() != paths:
        raise ValueError(f"评分权重缺少或多出了路径：{sorted(paths ^ payload['weights'].keys())}")
    result = compare_policies(scene, **payload)
    missing_scores = []
    for side in ("基准方案", "待评方案"):
        case = result[side]
        if case["时序汇总"].get("小时数") != 8760:
            raise ValueError(f"{side}须提供平年连续 8760 小时时序")
        for name, entry in case["三级指标"].items():
            if entry["得分"] is None:
                reason = entry["错误"] or "、".join(entry["缺失字段"]) or entry["评分状态"]
                missing_scores.append(f"{side}/{name}：{reason}")
    if missing_scores:
        details = "；".join(missing_scores[:8])
        raise ValueError(f"{len(missing_scores)} 项指标无法评分。{details}")

    scoring = json.dumps({key: payload[key] for key in ("bounds", "weights")},
                         ensure_ascii=False, sort_keys=True, allow_nan=False)
    return {
        "result": result,
        "catalog": catalog,
        "source": source,
        "scoringVersion": hashlib.sha256(scoring.encode()).hexdigest(),
    }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("mode", choices=("file", "stream"))
    parser.add_argument("scene_id", choices=SCENES)
    parser.add_argument("path")
    args = parser.parse_args()
    try:
        response = dict(status=200, data=evaluate(SCENES[args.scene_id], args.mode, args.path))
        output = json.dumps(response, ensure_ascii=False, allow_nan=False)
    except (ValueError, TypeError, KeyError, ArithmeticError, BadZipFile, ParseError) as exc:
        output = json.dumps(dict(status=422, data={"error": str(exc)}), ensure_ascii=False)
    print(output)


if __name__ == "__main__":
    main()

