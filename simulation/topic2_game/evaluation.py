"""Validate one scenario and evaluate one policy against a fresh market."""
import json
from hashlib import sha256

import numpy as np

from .actor import action
from .config import Config
from .environment import Market


class InputError(ValueError):
    pass


def fields(value, allowed, name):
    if not isinstance(value, dict):
        raise InputError(f"{name} must be an object")
    unknown = set(value) - set(allowed)
    if unknown:
        raise InputError(f"{name}: unknown fields {', '.join(sorted(unknown))}")


def label(value, name):
    if not isinstance(value, str) or not value.strip() or len(value) > 80:
        raise InputError(f"{name} must be a non-empty string of at most 80 characters")
    return value


def bounded(value, name, lo, hi):
    if type(value) not in (int, float) or not lo <= value <= hi:
        raise InputError(f"{name} must be a number between {lo} and {hi}")
    return float(value)


def array(value, name, shape, lo=0, hi=1e8):
    try:
        data = np.asarray(value, dtype=object)
        if data.shape != shape or any(type(x) not in (int, float) for x in data.flat):
            raise ValueError
        result = data.astype(float)
    except (ValueError, TypeError, OverflowError):
        raise InputError(f"{name} must contain numbers with shape {shape}") from None
    if not np.isfinite(result).all() or np.any(result < lo) or np.any(result > hi):
        raise InputError(f"{name} contains values outside [{lo}, {hi}]")
    return result


def prepare_market(scene, threshold):
    fields(scene, ("id", "seed", "demandKwh", "minimumDemandKwh", "renewableKwh",
                   "gridPriceYuanPerKwh", "renewablePriceYuanPerKwh",
                   "initialStorageKwh", "storageHistory"), "scene")
    scene_id = label(scene.get("id", "vpp"), "scene.id")
    seed = scene.get("seed", 910000)
    if type(seed) is not int or not 0 <= seed <= 2147483647:
        raise InputError("scene.seed must be a non-negative 32-bit integer")
    market = Market(Config(rho_min=threshold), seed)
    if "demandKwh" in scene:
        market.D = array(scene["demandKwh"], "demandKwh", (24, 5))
        market.Dmin = market.D * 0.62
    if "minimumDemandKwh" in scene:
        market.Dmin = array(scene["minimumDemandKwh"], "minimumDemandKwh", (24, 5))
        if np.any(market.Dmin > market.D):
            raise InputError("minimumDemandKwh exceeds demandKwh")
    if "renewableKwh" in scene:
        market.R = array(scene["renewableKwh"], "renewableKwh", (24,))
    if "gridPriceYuanPerKwh" in scene:
        market.cg = array(scene["gridPriceYuanPerKwh"], "gridPriceYuanPerKwh", (24,), lo=-1e4)
    if "renewablePriceYuanPerKwh" in scene:
        market.cr = array(scene["renewablePriceYuanPerKwh"], "renewablePriceYuanPerKwh", (24,), lo=-1e4)
    if "initialStorageKwh" in scene:
        market.E = array(scene["initialStorageKwh"], "initialStorageKwh", (3,))
        if np.any(market.E < market.emin) or np.any(market.E > market.emax):
            raise InputError("initialStorageKwh exceeds the batteries' SOC limits")
    if "storageHistory" in scene:
        history = array(scene["storageHistory"], "storageHistory", (3, 2))
        market.ok, market.bad = history.T.copy()
    canonical = {**scene, "id": scene_id, "seed": seed}
    digest = sha256(json.dumps(canonical, sort_keys=True, separators=(",", ":")).encode()).hexdigest()
    return market, canonical, digest


def evaluate_policy(scene, policy, *, contract=None):
    """Run 24 one-hour slots. Identical scene inputs give policies identical random draws."""
    fields(policy, ("id", "minStorageReputation", "retailPriceYuanPerKwh",
                    "storagePurchasePriceYuanPerKwh"), "policy")
    policy_id = label(policy.get("id"), "policy.id")
    threshold = bounded(policy.get("minStorageReputation", 0.35), "minStorageReputation", 0, 1)
    applied = {"id": policy_id, "minStorageReputation": threshold}
    for key, lo, hi in (("retailPriceYuanPerKwh", 0.35, 1.20),
                        ("storagePurchasePriceYuanPerKwh", 0.20, 1.00)):
        if key in policy:
            applied[key] = bounded(policy[key], key, lo, hi)
    market, scenario, digest = prepare_market(scene, threshold)
    observations = market.observe()
    intervals = []
    daily_returns = np.zeros(market.k)
    for _ in range(market.cfg.horizon):
        moves = action(market, observations, applied.get("retailPriceYuanPerKwh"),
                       applied.get("storagePurchasePriceYuanPerKwh"))
        if contract:
            contract.adjust_requests(market, moves)
        observations, _, _, info = market.step(moves)
        revenue = info["agent_returns"].copy()
        qualified = contract.settlement(info["slot"], info["user_demand"]) if contract else np.zeros(market.n)
        payment = qualified * contract.rate if contract else qualified
        resource_payment = payment * contract.share if contract else payment
        revenue[0] += (payment - resource_payment).sum()
        revenue[1:1+market.n] += resource_payment
        daily_returns += revenue
        intervals.append({
            "hour": int(info["hour"]), "retailPriceYuanPerKwh": float(info["pa"]),
            "storagePurchasePriceYuanPerKwh": float(info["ps"]),
            "chargeCapKwh": float(info["charge_cap"]), "demandKwh": float(info["demand"]),
            "baseDemandKwh": float(info["base_demand"]), "gridKwh": float(info["grid"]),
            "renewableAvailableKwh": float(info["renewable_available"]),
            "renewableUsedKwh": float(info["renewable_used"]),
            "chargeKwh": float(info["charge"]), "deliveredKwh": float(info["discharge"]),
            "contractKwh": float(info["contract_discharge"]), "shortfallKwh": float(info["shortfall"]),
            "qualifiedResponseKwh": float(qualified.sum()), "gridCompensationYuan": float(payment.sum()),
            "resourceCompensationYuan": float(resource_payment.sum()),
            "operatorProfitYuan": float(revenue[0]), "userUtilityYuan": float(revenue[1:1+market.n].sum()),
            "storageProfitYuan": float(info["storage_profit"]), "socialWelfareYuan": float(info["social_welfare"]),
            "balanceResidualKwh": float(info["balance_residual"]), "minVoltagePu": float(info["voltage_min"]),
            "maxVoltagePu": float(info["voltage_max"]), "maxLineLoading": float(info["line_loading"]),
            "terminalDeficitKwh": float(info["terminal_deficit"]),
            "userDemandKwh": info["user_demand"].tolist(), "userRequestKwh": info["user_request"].tolist(),
            "storageRequestKwh": info["storage_request"].tolist(),
            "storage": [{"reputation": float(info[f"rho_{j}"]), "commitmentFactor": float(info[f"chi_{j}"]),
                         "contractKwh": float(info[f"contract_{j}"]), "deliveredKwh": float(info[f"discharge_{j}"]),
                         "chargeKwh": float(info[f"charge_{j}"]), "endSoc": float(info[f"soc_{j}"])}
                        for j in range(market.m)],
        })
    sums = ("contractKwh", "deliveredKwh", "shortfallKwh", "demandKwh", "gridKwh",
            "renewableUsedKwh", "renewableAvailableKwh", "chargeKwh", "operatorProfitYuan",
            "userUtilityYuan", "storageProfitYuan", "socialWelfareYuan", "qualifiedResponseKwh",
            "gridCompensationYuan", "resourceCompensationYuan")
    daily = {key: sum(row[key] for row in intervals) for key in sums}
    daily["userUtilitiesYuan"] = daily_returns[1:1+market.n].tolist()
    daily["storageProfitsYuan"] = daily_returns[1+market.n:].tolist()
    daily["peakGridKw"] = max(row["gridKwh"] for row in intervals) / market.cfg.dt
    daily["maxBalanceResidualKwh"] = max(row["balanceResidualKwh"] for row in intervals)
    daily["terminalDeficitKwh"] = intervals[-1]["terminalDeficitKwh"]
    return {"modelVersion": "ra-hmasac-seed11-v1", "scene": scenario, "sceneHash": digest,
            "policy": applied, "summary": daily, "intervals": intervals}
