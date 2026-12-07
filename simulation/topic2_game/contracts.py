"""Translate a VPP workspace scheme into paired hourly market evaluations."""
import numpy as np

from .evaluation import InputError, bounded, evaluate_policy, fields, label


RESPONSE = "需求响应补偿"
ADMISSION = "市场准入政策"
SHARING = "收益分配机制"


class ResponseContract:
    def __init__(self, baseline, rate, share, hours):
        self.reference = np.array([row["userDemandKwh"] for row in baseline["intervals"]])
        self.rate = rate
        self.share = share
        self.hours = hours

    def adjust_requests(self, market, moves):
        # Compare both sides of the metered-payment threshold. The incremental
        # cost around each learned declaration uses the paper's quadratic curvature.
        reward = self.rate * self.share
        if market.t not in self.hours or reward == 0:
            return
        minimum, maximum = market.Dmin[market.t], market.D[market.t]
        requested = market.requests(moves)[0]
        reference = self.reference[market.t]
        curvature = market.b + market.c
        candidate = np.clip(np.minimum(reference, requested - reward / curvature), minimum, maximum)
        old_value = reward * np.maximum(reference - requested, 0)
        new_value = reward * np.maximum(reference - candidate, 0) - 0.5 * curvature * (candidate - requested) ** 2
        demand = np.where(new_value > old_value, candidate, requested)
        fraction = np.divide(demand - minimum, maximum - minimum, out=np.zeros_like(demand), where=maximum > minimum)
        moves[3:3 + market.n] = 2 * fraction - 1

    def settlement(self, hour, demand):
        if hour not in self.hours or self.rate == 0:
            return np.zeros_like(demand)
        return np.maximum(self.reference[hour] - demand, 0)


def evaluate_scheme(scene, scheme):
    fields(scheme, ("name", "source", "tools", "values", "workspacePolicy"), "scheme")
    name = label(scheme.get("name"), "scheme.name")
    label(scheme.get("source"), "scheme.source")
    tools = scheme.get("tools")
    if not isinstance(tools, list) or any(x not in (RESPONSE, ADMISSION, SHARING) for x in tools):
        raise InputError("请选择有效的场景政策工具")
    if len(set(tools)) != len(tools):
        raise InputError("政策工具重复")
    if SHARING in tools and RESPONSE not in tools:
        raise InputError("收益分配机制需要启用需求响应补偿")
    values = scheme.get("values")
    fields(values, ("compensation", "minStorageReputation", "resourceSharePercent",
                    "responseStartHour", "responseEndHour"), "scheme.values")
    hours = range(0)
    rate = 0
    if RESPONSE in tools:
        rate = bounded(values.get("compensation"), "compensation", 0, 5)
        start, end = values.get("responseStartHour"), values.get("responseEndHour")
        if type(start) is not int or type(end) is not int or not 0 <= start < end <= 24:
            raise InputError("请填写同一天内的响应起止整点，结束时间须晚于开始时间")
        hours = range(start, end)
    threshold = bounded(values.get("minStorageReputation"), "minStorageReputation", 0, 1) if ADMISSION in tools else 0
    share = bounded(values.get("resourceSharePercent"), "resourceSharePercent", 0, 100) / 100 if SHARING in tools else 1
    before = evaluate_policy(scene, {"id": "基准", "minStorageReputation": 0})
    after = evaluate_policy(scene, {"id": name, "minStorageReputation": threshold},
                            contract=ResponseContract(before, rate, share, hours))
    return {"before": before, "after": after, "responseHours": list(hours), "ruleVersion": "vpp-response-v1"}
