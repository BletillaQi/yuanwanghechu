"""Finite policy games using explicit, externally calibrated scenario payoffs.

The imported table supplies physical/economic outcomes for every strategy profile.
Policy settlement is a transparent transfer: price * quantity (percent / 100).
No VPP actor weights, physical forecasts or inferred coefficients are used here.
"""
import itertools
import json
from hashlib import sha256
from pathlib import Path

from .evaluation import InputError, bounded, fields, label

CATALOG = json.loads(Path(__file__).with_name("scene_catalog.json").read_text(encoding="utf-8"))
MODEL_VERSION = "finite-policy-game-v1"
RULE_VERSION = "explicit-transfers-v1"


def validate_scene(scene_id, scene):
    if not isinstance(scene_id, str) or scene_id not in CATALOG:
        raise InputError("当前场景尚未配置策略模型")
    fields(scene, ("id", "period", "provenance", "actors", "outcomes"), "scene")
    if scene.get("id") != scene_id:
        raise InputError("场景文件与当前场景不匹配")
    label(scene.get("period"), "结算周期")
    label(scene.get("provenance"), "数据来源")
    actors = scene.get("actors")
    expected = [a[0] for a in CATALOG[scene_id]["actors"]]
    if not isinstance(actors, list) or len(actors) != len(expected):
        raise InputError("参与主体数量与当前场景不匹配")
    for actor, name in zip(actors, expected):
        fields(actor, ("name", "strategies"), "actor")
        if actor.get("name") != name:
            raise InputError(f"参与主体应依次为：{'、'.join(expected)}")
        strategies = actor.get("strategies")
        if not isinstance(strategies, list) or not 2 <= len(strategies) <= 4:
            raise InputError("每个主体应提供 2 至 4 个策略")
        for strategy in strategies:
            label(strategy, "策略名称")
        if len(set(strategies)) != len(strategies):
            raise InputError("同一主体的策略名称不能重复")
    n = len(actors)
    profiles = set(itertools.product(*(range(len(a["strategies"])) for a in actors)))
    outcomes = scene.get("outcomes")
    if not isinstance(outcomes, list) or len(outcomes) != len(profiles):
        raise InputError(f"需要完整提供 {len(profiles)} 种策略组合的收益与结算数据")
    seen = set()
    allowed = {f["key"] for f in CATALOG[scene_id]["fields"]}
    for row in outcomes:
        fields(row, ("choices", "payoffsYuan", "effects"), "outcome")
        choices = row.get("choices")
        if not isinstance(choices, list) or len(choices) != n or any(type(v) is not int for v in choices):
            raise InputError("choices 应按主体顺序填写策略索引")
        key = tuple(choices)
        if key not in profiles or key in seen:
            raise InputError("策略组合重复或索引越界")
        seen.add(key)
        payoffs = row.get("payoffsYuan")
        if not isinstance(payoffs, list) or len(payoffs) != n:
            raise InputError("每个策略组合需要每个主体的基准净收益")
        for value in payoffs:
            bounded(value, "基准净收益（元）", -1e12, 1e12)
        effects = row.get("effects")
        if not isinstance(effects, list) or len(effects) > 64:
            raise InputError("effects 应为不超过 64 项的政策结算规则")
        for effect in effects:
            fields(effect, ("parameter", "quantity", "payer", "recipient"), "effect")
            if not isinstance(effect.get("parameter"), str) or effect["parameter"] not in allowed:
                raise InputError("结算规则包含其他场景或未知政策参数")
            bounded(effect.get("quantity"), "结算基数", 0, 1e12)
            for side in ("payer", "recipient"):
                value = effect.get(side)
                if side not in effect or (value is not None and (type(value) is not int or not 0 <= value < n)):
                    raise InputError("付款方和收款方应为主体索引，外部账户填 null")
            if effect["payer"] == effect["recipient"]:
                raise InputError("结算付款方与收款方不能相同")
    return scene


def validate_scheme(scene_id, scheme):
    fields(scheme, ("name", "source", "tools", "values", "workspacePolicy"), "scheme")
    label(scheme.get("name"), "方案名称")
    label(scheme.get("source"), "方案来源")
    spec = CATALOG[scene_id]
    tools = scheme.get("tools")
    allowed_tools = {f["tool"] for f in spec["fields"]}
    if not isinstance(tools, list) or any(not isinstance(t, str) or t not in allowed_tools for t in tools):
        raise InputError("请选择当前场景的政策工具")
    if len(set(tools)) != len(tools):
        raise InputError("政策工具重复")
    values = scheme.get("values")
    fields(values, (f["key"] for f in spec["fields"]), "scheme.values")
    rates = {}
    for field in spec["fields"]:
        key = field["key"]
        if field["tool"] in tools:
            rates[key] = bounded(values.get(key), field["label"], field["min"], field["max"]) * field["scale"]
        else:
            rates[key] = 0
    return rates


def solve(scene, rates, initial=None, prepared=None):
    actors = scene["actors"]
    n = len(actors)
    rows = {} if prepared is None else prepared
    for source in scene.get("outcomes", []) if prepared is None else []:
        received, paid = [0.0] * n, [0.0] * n
        external = 0.0
        settlements = []
        for effect in source["effects"]:
            amount = rates.get(effect["parameter"], 0) * effect["quantity"]
            payer, recipient = effect["payer"], effect["recipient"]
            if recipient is not None:
                received[recipient] += amount
            else:
                external -= amount
            if payer is not None:
                paid[payer] += amount
            else:
                external += amount
            settlements.append({**effect, "amountYuan": amount})
        payoffs = [base + received[i] - paid[i] for i, base in enumerate(source["payoffsYuan"])]
        rows[tuple(source["choices"])] = {
            "choices": source["choices"], "payoffsYuan": payoffs,
            "basePayoffsYuan": source["payoffsYuan"], "receivedYuan": received, "paidYuan": paid,
            "externalTransferYuan": external, "welfareYuan": sum(payoffs) - external,
            "settlements": settlements,
        }
    for key, row in rows.items():
        regrets = []
        for i, actor in enumerate(actors):
            best = max(rows[key[:i] + (a,) + key[i+1:]]["payoffsYuan"][i] for a in range(len(actor["strategies"])) if key[:i] + (a,) + key[i+1:] in rows)
            regrets.append(max(0.0, best - row["payoffsYuan"][i]))
        row["regretsYuan"] = regrets
        row["maxRegretYuan"] = max(regrets)
    equilibria = sorted(k for k, r in rows.items() if r["maxRegretYuan"] <= 1e-6)
    # A descriptive deterministic selection, not a claim that agents coordinate to
    # this outcome. Show all equilibria; otherwise return a minimum-regret candidate.
    selected = min(equilibria or rows, key=lambda k: (
        0 if equilibria else rows[k]["maxRegretYuan"], -rows[k]["welfareYuan"], k))
    chosen = rows[selected]
    current = tuple(initial) if initial is not None else tuple(0 for _ in actors)
    start_reason = "从基准策略开始，按主体顺序响应"
    if current not in rows:
        current = selected
        start_reason = "基准策略在本次约束下不可行，从选取的可行候选开始"
    path, seen = [list(current)], {current}
    status = "limit"
    for _ in range(128):
        moved = False
        for i, actor in enumerate(actors):
            options = [current[:i] + (a,) + current[i+1:] for a in range(len(actor["strategies"])) if current[:i] + (a,) + current[i+1:] in rows]
            best = max(options, key=lambda k: rows[k]["payoffsYuan"][i])
            if rows[best]["payoffsYuan"][i] <= rows[current]["payoffsYuan"][i] + 1e-6:
                continue
            current = best
            path.append(list(current))
            moved = True
            if current in seen:
                status = "cycle"
                break
            seen.add(current)
        if status == "cycle":
            break
        if not moved:
            status = "stable"
            break
    summary = {
        "kind": "strategic",
        "actorPayoffs": [{"name": a["name"], "value": chosen["payoffsYuan"][i]} for i, a in enumerate(actors)],
        "strategies": [a["strategies"][selected[i]] for i, a in enumerate(actors)],
        "totalPayoffYuan": sum(chosen["payoffsYuan"]),
        "externalTransferYuan": chosen["externalTransferYuan"],
        "welfareYuan": chosen["welfareYuan"],
        "maxRegretYuan": chosen["maxRegretYuan"],
        "equilibriumCount": len(equilibria),
    }
    return {"summary": summary, "selected": chosen, "equilibria": [rows[k] for k in equilibria],
            "candidates": [rows[k] for k in sorted(rows)],
            "trajectory": {"choices": path, "status": status, "startReason": start_reason},
            "selectionRule": "纯策略均衡中选择扣除外部净转移后的收益总和最大者，同值按策略索引排序；无纯策略均衡时展示最大单边改进收益最小的候选，不能视为均衡。"}


def evaluate_strategic(scene_id, scene, scheme):
    validate_scene(scene_id, scene)
    rates = validate_scheme(scene_id, scheme)
    before = solve(scene, {})
    after = solve(scene, rates, before["selected"]["choices"])
    fingerprint = sha256(json.dumps(scene, sort_keys=True, ensure_ascii=True, allow_nan=False).encode()).hexdigest()
    for evaluation in (before, after):
        evaluation.update(scene=scene, sceneHash=fingerprint, modelVersion=MODEL_VERSION)
    return {"before": before, "after": after, "ruleVersion": RULE_VERSION}
