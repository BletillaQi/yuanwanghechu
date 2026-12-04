"""One JSON request on stdin, or a persistent newline-delimited Go worker."""
import argparse
import json
import sys
import traceback

from .actor import parameters
from .environment import InfeasibleMarket
from .evaluation import InputError, evaluate_policy


def evaluate_request(request):
    if not isinstance(request, dict) or set(request) != {"scene", "policy"}:
        raise InputError("request must contain scene and policy")
    return evaluate_policy(request["scene"], request["policy"])


def handle(line):
    try:
        return 200, evaluate_request(json.loads(line))
    except (json.JSONDecodeError, RecursionError):
        return 400, {"error": "Invalid JSON"}
    except (InputError, InfeasibleMarket) as err:
        return 422, {"error": str(err)}
    except Exception:
        traceback.print_exc(file=sys.stderr)
        return 500, {"error": "Topic 2 simulation failed"}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--worker", action="store_true")
    args = parser.parse_args()
    parameters()
    if args.worker:
        for line in sys.stdin.buffer:
            status, data = handle(line)
            print(json.dumps({"status": status, "data": data}, allow_nan=False), flush=True)
        return 0
    status, data = handle(sys.stdin.buffer.read())
    print(json.dumps(data, ensure_ascii=True, allow_nan=False))
    return 0 if status == 200 else 1


if __name__ == "__main__":
    sys.exit(main())
