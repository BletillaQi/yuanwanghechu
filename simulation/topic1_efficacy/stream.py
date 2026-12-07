"""按行接收年度核算 NDJSON，逐批归并列式数据。"""

import json

SCOPES = ("shared", "baseline", "candidate")
ANNUAL_HOURS = 8760
MAX_LINE = 1 << 20


def _object(value, label):
    if not isinstance(value, dict):
        raise ValueError(f"{label} 须为 JSON 对象")
    return value


def read_stream(stream):
    payload = None
    source = {}
    line_no = 0
    while raw := stream.readline(MAX_LINE + 1):
        line_no += 1
        if len(raw) > MAX_LINE:
            raise ValueError(f"第 {line_no} 行超过 1 MiB")
        if not raw.strip():
            continue
        frame = _object(json.loads(raw), f"第 {line_no} 行")
        if payload is None:
            payload, source = _read_header(frame)
        else:
            _append_hours(payload, frame, line_no)

    if payload is None:
        raise ValueError("缺少流式输入的 metadata 首行")
    for side in ("baseline", "candidate"):
        shared_time = payload["shared"]["timeseries"].get("时刻")
        case_time = payload[side]["timeseries"].get("时刻", shared_time)
        if case_time is None:
            raise ValueError(f"{side} 缺少时刻列")
    return payload, source


def _read_header(frame):
    if frame.get("type") != "metadata" or type(frame.get("schemaVersion")) is not int or frame["schemaVersion"] != 1:
        raise ValueError("首行须为 type=metadata，schemaVersion=1")
    run_id = frame.get("runId")
    if not isinstance(run_id, str) or not run_id.strip() or len(run_id) > 128:
        raise ValueError("metadata 须提供有效的 runId（最多 128 字符）")
    basis = frame.get("loadBasis")
    if basis not in ("基础用电负荷", "响应后用电负荷"):
        raise ValueError("loadBasis 须为基础用电负荷或响应后用电负荷")
    scoring = _object(frame.get("scoring"), "scoring")
    payload = {key: _object(scoring.get(key), f"scoring.{key}") for key in ("bounds", "weights")}
    for side in SCOPES:
        meta = _object(frame.get(side, {}), side)
        extra = set(meta) - ({"data"} if side == "shared" else {"data", "policy"})
        if extra:
            raise ValueError(f"{side} 含有未知元数据字段：{sorted(extra)}")
        payload[side] = {
            "data": _object(meta.get("data", {}), f"{side}.data"),
            "timeseries": {},
        }
        if side != "shared":
            payload[side]["policy"] = _object(meta.get("policy", {}), f"{side}.policy")
    payload["shared"]["负荷口径"] = basis
    source = {"runId": run_id}
    for key in ("dataset", "dataNature"):
        if key in frame:
            if not isinstance(frame[key], str) or len(frame[key]) > 128:
                raise ValueError(f"{key} 须为不超过 128 字符的文本")
            source[key] = frame[key]
    return payload, source


def _append_hours(payload, frame, line_no):
    scope = frame.get("scope")
    if frame.get("type") != "hours" or scope not in SCOPES:
        raise ValueError(f"第 {line_no} 行须为 hours 批次并指定有效的 scope")
    columns = _object(frame.get("columns"), f"第 {line_no} 行 columns")
    if not columns or any(not isinstance(values, list) or not values for values in columns.values()):
        raise ValueError(f"第 {line_no} 行各时序列须为非空数组")
    target = payload[scope]["timeseries"]
    offset = len(next(iter(target.values()))) if target else 0
    if type(frame.get("offset")) is not int or frame["offset"] != offset:
        raise ValueError(f"第 {line_no} 行 {scope} 的 offset 应为 {offset}")
    count = len(next(iter(columns.values())))
    if offset + count > ANNUAL_HOURS or any(len(values) != count for values in columns.values()):
        raise ValueError(f"第 {line_no} 行时序列长度不一致或超过 {ANNUAL_HOURS} 小时")
    if target and target.keys() != columns.keys():
        raise ValueError(f"第 {line_no} 行时序列与 {scope} 前批不一致")
    for key, values in columns.items():
        target.setdefault(key, []).extend(values)

