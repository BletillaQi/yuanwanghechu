"""Reduced asset dispatch/investment game driven by the five policy categories.

Payoffs are computed from operating costs and settlements, never supplied by users.
This engineering approximation does not perform AC power flow or disaster forecasting.
"""
import itertools
import json
from hashlib import sha256
import numpy as np
from scipy.optimize import linprog
from .evaluation import InputError, bounded, fields, label, array
from .strategic import CATALOG, solve

DEFAULTS = dict(capacityTarget=0, storageRatio=0, planningHorizon="近期",
                peakValleySpread=0, spotPriceCap=5, pricingMechanism="分时电价",
                greenQuota=0, carbonPrice=0, tradingMode="双边交易",
                consumptionTarget=0, subsidyRatio=0, assessmentMode="消纳目标考核",
                reserveMargin=0, supplyDuration=0, securityCheck="常态校核", compensation=0)
LIMITS = dict(capacityTarget=5000, storageRatio=100, peakValleySpread=5, spotPriceCap=5,
              greenQuota=100, carbonPrice=300, consumptionTarget=100, subsidyRatio=100,
              reserveMargin=50, supplyDuration=72, compensation=5)
CHOICES = dict(planningHorizon=["近期", "中期", "远期"], pricingMechanism=["分时电价", "现货联动"],
               tradingMode=["双边交易", "集中竞价"], assessmentMode=["消纳目标考核", "配额履约考核"],
               securityCheck=["常态校核", "N-1 校核"])


def policy(values):
    fields(values, DEFAULTS, "五类政策参数")
    result = {**DEFAULTS, **values}
    for key, maximum in LIMITS.items():
        result[key] = bounded(result[key], key, 0, maximum)
    for key, options in CHOICES.items():
        if result[key] not in options:
            raise InputError(f"{key} 取值无效")
    return result


def validate_assets(scene_id, s):
    names = ([a[0] for a in CATALOG[scene_id]["actors"]] if scene_id in CATALOG
             else ["虚拟电厂聚合商", "分散资源业主", "电网调度"] if scene_id == "vpp" else [])
    if not names:
        raise InputError("未知场景")
    fields(s, ("schema", "id", "period", "provenance", "stepHours", "annualCycles", "horizonYears",
               "priceShape", "grid", "assets", "loads", "baselinePolicy", "fundingActor"), "场景基础数据")
    if s.get("schema") != "asset-policy-v1" or s.get("id") != scene_id:
        raise InputError("请导入当前场景的资产、负荷和成本数据模板")
    label(s.get("period"), "周期说明")
    label(s.get("provenance"), "数据来源")
    shape = s.get("priceShape")
    if not isinstance(shape, list) or not 2 <= len(shape) <= 168:
        raise InputError("priceShape 需提供 2 至 168 个代表时段")
    t = len(shape)
    array(shape, "priceShape（谷 -0.5、峰 0.5）", (t,), -.5, .5)
    dt = bounded(s.get("stepHours"), "时段长度（h）", .01, 24)
    cycles = bounded(s.get("annualCycles"), "年重复次数", .01, 8760)
    if abs(dt * cycles * t - 8760) > .01:
        raise InputError("时段数 × 时段长度 × 年重复次数必须为 8760 小时")
    years = s.get("horizonYears")
    fields(years, CHOICES["planningHorizon"], "近期/中期/远期年限")
    for key in CHOICES["planningHorizon"]:
        if type(years.get(key)) is not int or not 1 <= years[key] <= 50:
            raise InputError("请明确近期、中期、远期对应的年数（1–50）")
    if not years["近期"] <= years["中期"] <= years["远期"]:
        raise InputError("规划年限应按近期、中期、远期递增")
    n = len(names)
    def owner(value):
        if type(value) is not int or not 0 <= value < n:
            raise InputError("owner 应为当前场景主体索引")
    grid = s.get("grid")
    fields(grid, ("owner", "importLimitMw", "contingencyImportLimitMw", "priceYuanPerMwh",
                  "retailYuanPerMwh", "emissionTonPerMwh", "criticalLoadFraction"), "grid")
    owner(grid.get("owner"))
    for key in ("importLimitMw", "contingencyImportLimitMw", "retailYuanPerMwh", "emissionTonPerMwh"):
        bounded(grid.get(key), key, 0, 1e6)
    if grid["contingencyImportLimitMw"] > grid["importLimitMw"]:
        raise InputError("事故下可用购电容量不能大于常态容量")
    bounded(grid.get("criticalLoadFraction"), "关键负荷比例", 0, 1)
    array(grid.get("priceYuanPerMwh"), "外购电价", (t,), 0, 1e6)
    assets, loads = s.get("assets"), s.get("loads")
    if not isinstance(assets, list) or len(assets) > 12 or not isinstance(loads, list) or not 1 <= len(loads) <= 12:
        raise InputError("最多 12 项资产，需提供 1 至 12 组负荷")
    for a in assets:
        fields(a, ("name", "owner", "kind", "capacityMw", "expansionMw", "capitalYuanPerMw",
                   "fixedOpexYuanPerMwYear", "variableYuanPerMwh", "bilateralYuanPerMwh",
                   "emissionTonPerMwh", "availability", "durationHours", "efficiency", "fuelHours"), "asset")
        label(a.get("name"), "资产名称")
        owner(a.get("owner"))
        if a.get("kind") not in ("renewable", "dispatchable", "storage"):
            raise InputError("资产类型应为 renewable、dispatchable 或 storage")
        for key in ("capacityMw", "expansionMw", "capitalYuanPerMw", "fixedOpexYuanPerMwYear",
                    "variableYuanPerMwh", "bilateralYuanPerMwh", "emissionTonPerMwh", "durationHours", "fuelHours"):
            bounded(a.get(key), key, 0, 1e9)
        bounded(a.get("efficiency"), "单程效率", .01, 1)
        array(a.get("availability"), "可用出力比例", (t,), 0, 1)
        if a["kind"] == "storage" and a["durationHours"] <= 0:
            raise InputError("储能必须提供正的持续时长")
    for a in loads:
        fields(a, ("owner", "mw", "valueYuanPerMwh", "flexibleFraction", "responseCostYuanPerMwh"), "load")
        owner(a.get("owner"))
        array(a.get("mw"), "负荷 MW", (t,), 0, 1e6)
        bounded(a.get("valueYuanPerMwh"), "用能价值", 0, 1e6)
        bounded(a.get("flexibleFraction"), "可调负荷比例", 0, 1)
        bounded(a.get("responseCostYuanPerMwh"), "响应损失成本", 0, 1e6)
    if sum(sum(a["mw"]) for a in loads) <= 0:
        raise InputError("场景负荷不能全部为零")
    if s.get("fundingActor") is not None:
        owner(s["fundingActor"])
    policy(s.get("baselinePolicy", {}))
    return names


def dispatch(s, p, choices, years, n):
    assets, grid, t = s["assets"], s["grid"], len(s["priceShape"])
    dt, cycles = s["stepHours"], s["annualCycles"]
    caps = [a["capacityMw"] + choices[a["owner"]] * a["expansionMw"] for a in assets]
    retail = np.minimum(p["spotPriceCap"] * 1000, np.maximum(0,
                        grid["retailYuanPerMwh"] + np.array(s["priceShape"]) * p["peakValleySpread"] * 1000))
    loads, reductions = [], []
    for a in s["loads"]:
        reduction = np.array(a["mw"]) * a["flexibleFraction"] * choices[a["owner"]] * (
            retail + p["compensation"] * 1000 > a["responseCostYuanPerMwh"])
        reductions.append(reduction)
        loads.append(np.array(a["mw"]) - reduction)
    demand = sum(loads)
    new_renew = sum(choices[a["owner"]] * a["expansionMw"] for a in assets if a["kind"] == "renewable")
    renew_cap = sum(c for a,c in zip(assets,caps) if a["kind"] == "renewable")
    storage_cap = sum(c for a,c in zip(assets,caps) if a["kind"] == "storage")
    firm_units = [c * min(a["availability"]) for a,c in zip(assets,caps) if a["kind"] == "dispatchable"]
    violations = []
    if new_renew + 1e-8 < p["capacityTarget"]:
        violations.append("新增装机目标")
    if storage_cap + 1e-8 < renew_cap * p["storageRatio"] / 100:
        violations.append("储能配置比例")
    import_firm = grid["contingencyImportLimitMw"] if p["securityCheck"] == "N-1 校核" else grid["importLimitMw"]
    firm = sum(firm_units) + import_firm
    if p["securityCheck"] == "N-1 校核":
        firm = min(firm, sum(firm_units)-max(firm_units, default=0)+grid["importLimitMw"])
    if firm + 1e-8 < max(demand) * (1 + p["reserveMargin"] / 100):
        violations.append("备用容量/N-1供需容量筛查")
    hours = p["supplyDuration"]
    emergency = sum(c * a["durationHours"] * a["efficiency"] if a["kind"] == "storage"
                    else c * min(hours, a["fuelHours"]) * min(a["availability"]) if a["kind"] == "dispatchable"
                    else 0 for a,c in zip(assets,caps))
    if emergency + 1e-8 < max(demand) * grid["criticalLoadFraction"] * hours:
        violations.append("关键负荷保障时长")
    if violations:
        return None, violations
    costs, bounds, blocks = [], [], []
    def block(cost, upper):
        start = len(costs)
        costs.extend(cost)
        bounds.extend((0, float(v)) for v in upper)
        return np.arange(start, start+t)
    imp = block((np.array(grid["priceYuanPerMwh"]) + grid["emissionTonPerMwh"] * p["carbonPrice"]) * dt,
                [grid["importLimitMw"]]*t)
    for a,c in zip(assets,caps):
        availability = c*np.array(a["availability"])
        if a["kind"] == "storage":
            availability = availability * (np.array(s["priceShape"]) >= 0)
        out = block(np.full(t, (a["variableYuanPerMwh"] + a["emissionTonPerMwh"]*p["carbonPrice"])*dt),
                    availability)
        charge = state = None
        if a["kind"] == "storage":
            charge = block(np.zeros(t), c*np.array(a["availability"])*(np.array(s["priceShape"]) < 0))
            state = block(np.zeros(t), [c*a["durationHours"]]*t)
        blocks.append((out,charge,state))
    size = len(costs)
    eq, rhs = [], []
    for h in range(t):
        row = np.zeros(size); row[imp[h]] = 1
        for out,charge,_ in blocks:
            row[out[h]] = 1
            if charge is not None: row[charge[h]] = -1
        eq.append(row); rhs.append(demand[h])
    for a,(out,charge,state) in zip(assets,blocks):
        if state is None: continue
        for h in range(t):
            row = np.zeros(size)
            row[state[h]] += 1; row[state[(h-1)%t]] -= 1
            row[charge[h]] = -dt*a["efficiency"]; row[out[h]] = dt/a["efficiency"]
            eq.append(row); rhs.append(0)
    green = np.zeros(size)
    available = 0
    for a,c,(out,_,_) in zip(assets,caps,blocks):
        if a["kind"] == "renewable":
            green[out] = -dt
            available += c*sum(a["availability"])*dt
    min_green = sum(demand)*dt*p["greenQuota"]/100
    if p["assessmentMode"] == "消纳目标考核":
        min_green = max(min_green, available*p["consumptionTarget"]/100)
    inequalities, ceilings = [green], [-min_green]
    fuel_energy = sum(c*min(hours,a["fuelHours"])*min(a["availability"]) for a,c in zip(assets,caps) if a["kind"]=="dispatchable")
    reserve_energy = max(0, max(demand)*grid["criticalLoadFraction"]*hours-fuel_energy)
    for h in range(t):
        row = np.zeros(size)
        for a,(_,_,state) in zip(assets,blocks):
            if state is not None: row[state[h]] = -a["efficiency"]
        inequalities.append(row); ceilings.append(-reserve_energy)
    result = linprog(costs, A_ub=inequalities, b_ub=ceilings, A_eq=eq, b_eq=rhs,
                     bounds=bounds, method="highs")
    if not result.success:
        return None, ["供需平衡/绿电配额/消纳目标/保障备用电量"]
    spot = np.clip(np.array(result.eqlin.marginals[:t])/dt, 0, p["spotPriceCap"]*1000)
    load_price = spot if p["pricingMechanism"] == "现货联动" else retail
    base = np.zeros(n); settlements = []
    def transfer(parameter, amount, payer, recipient, quantity):
        settlements.append(dict(parameter=parameter,amountYuan=float(amount),payer=payer,recipient=recipient,quantity=float(quantity)))
    scale = dt*cycles*years
    imports = result.x[imp]
    # Imported energy is a real operating cost, not a fiscal transfer to cancel from welfare.
    base[grid["owner"]] -= np.dot(imports,grid["priceYuanPerMwh"])*scale
    transfer("carbonPrice", sum(imports)*scale*grid["emissionTonPerMwh"]*p["carbonPrice"], grid["owner"], None, sum(imports)*scale*grid["emissionTonPerMwh"])
    for a,load,reduction in zip(s["loads"],loads,reductions):
        base[a["owner"]] += (sum(a["mw"])*a["valueYuanPerMwh"] - sum(reduction)*a["responseCostYuanPerMwh"])*scale
        transfer("用电结算", np.dot(load,load_price)*scale, a["owner"], grid["owner"], sum(load)*scale)
        transfer("compensation", sum(reduction)*scale*p["compensation"]*1000, s.get("fundingActor"), a["owner"], sum(reduction)*scale)
    dispatch_rows = []
    for a,c,(out,charge,state) in zip(assets,caps,blocks):
        output = result.x[out]; charging = np.zeros(t) if charge is None else result.x[charge]
        investment = choices[a["owner"]]*a["expansionMw"]*a["capitalYuanPerMw"]
        base[a["owner"]] -= investment + c*a["fixedOpexYuanPerMwYear"]*years + sum(output)*scale*a["variableYuanPerMwh"]
        sell = spot if p["tradingMode"] == "集中竞价" else np.full(t,min(a["bilateralYuanPerMwh"],p["spotPriceCap"]*1000))
        transfer("发电/放电结算", np.dot(output,sell)*scale, grid["owner"], a["owner"], sum(output)*scale)
        transfer("充电结算", np.dot(charging,load_price)*scale, a["owner"], grid["owner"], sum(charging)*scale)
        transfer("carbonPrice", sum(output)*scale*a["emissionTonPerMwh"]*p["carbonPrice"], a["owner"], None, sum(output)*scale*a["emissionTonPerMwh"])
        transfer("subsidyRatio", investment*p["subsidyRatio"]/100, s.get("fundingActor"), a["owner"], investment)
        dispatch_rows.append(dict(name=a["name"],capacityMw=c,outputMw=output.tolist(),chargeMw=charging.tolist(),
                                  energyMwh=[] if state is None else result.x[state].tolist()))
    received, paid = np.zeros(n), np.zeros(n)
    external = 0.
    for x in settlements:
        if x["recipient"] is None: external -= x["amountYuan"]
        else: received[x["recipient"]] += x["amountYuan"]
        if x["payer"] is None: external += x["amountYuan"]
        else: paid[x["payer"]] += x["amountYuan"]
    payoffs = base + received - paid
    return dict(choices=list(choices),payoffsYuan=payoffs.tolist(),basePayoffsYuan=base.tolist(),
                receivedYuan=received.tolist(),paidYuan=paid.tolist(),externalTransferYuan=external,
                welfareYuan=float(sum(payoffs)-external),settlements=settlements,
                operation=dict(importMw=imports.tolist(),loadMw=demand.tolist(),assets=dispatch_rows,
                               retailYuanPerMwh=load_price.tolist(),responseReferenceYuanPerMwh=retail.tolist())), []


def evaluate_assets(scene_id, scene, scheme):
    names = validate_assets(scene_id, scene)
    fields(scheme, ("model", "name", "source", "tools", "values", "workspacePolicy"), "scheme")
    label(scheme.get("name"), "方案名称"); label(scheme.get("source"), "方案来源")
    if scheme.get("tools"):
        raise InputError("五类政策模型直接使用参数，不接受独立的工具开关")
    p = policy(scheme.get("values"))
    baseline = policy(scene.get("baselinePolicy", {}))
    baseline["planningHorizon"] = p["planningHorizon"]
    years = scene["horizonYears"][p["planningHorizon"]]
    active = {a["owner"] for a in scene["assets"] if a["expansionMw"]>0} | {
        a["owner"] for a in scene["loads"] if a["flexibleFraction"]>0}
    actors = [dict(name=name,strategies=["维持现状","扩容/参与响应"] if i in active else ["既有运行"]) for i,name in enumerate(names)]
    profiles = list(itertools.product(*(range(len(a["strategies"])) for a in actors)))
    evaluations = []
    for values in (baseline,p):
        rows, excluded = {}, []
        for choices in profiles:
            row, reasons = dispatch(scene,values,choices,years,len(names))
            if row is None: excluded.append(dict(choices=list(choices),reasons=reasons))
            else: rows[choices] = row
        if not rows:
            reason = "、".join(sorted({s for x in excluded for s in x["reasons"]}))
            raise InputError(("基准" if not evaluations else "当前方案") + "无可行策略组合，请检查基础数据与政策约束：" + reason)
        result = solve(dict(actors=actors), {}, evaluations[0]["selected"]["choices"] if evaluations else None, prepared=rows)
        result.update(excluded=excluded,appliedPolicy=values,evaluationYears=years)
        result["summary"]["evaluationYears"] = years
        result["selectionRule"] = "在满足共同运行约束的策略组合中检查单边偏离（广义纳什）；" + result["selectionRule"]
        result["inputMapping"] = dict(
            planning="新增装机目标、储能配置比例约束及明确的规划年限",
            pricing="公告分时价、结算价格上限及现货边际价",
            market="绿电电量配额、碳排放成本、双边或集中结算",
            regulation="扩容投资补贴；消纳考核同时约束消纳率，配额考核使用绿电配额",
            safety="备用供需容量、关键负荷储能/燃料保障时长；N-1仅供需容量筛查",
            limitations="未包含交流潮流、网损、灾害概率与保险定价。储能按输入谷段充电、其余时段放电，首末电量循环一致。资产方案为既有/扩容两档；无可调整资产的主体只参与结算。响应承诺按公告参考价判断，现货模式下按边际价结算。")
        evaluations.append(result)
    digest = sha256(json.dumps(scene,sort_keys=True,ensure_ascii=True,allow_nan=False).encode()).hexdigest()
    for result in evaluations:
        result.update(scene={**scene,"actors":actors},sceneHash=digest,modelVersion="asset-dispatch-game-v1")
    return dict(before=evaluations[0],after=evaluations[1],ruleVersion="five-category-policy-v1")
