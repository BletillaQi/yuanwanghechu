"""Callable RA-HMASAC policy evaluation for Project 4."""
from .contracts import evaluate_scheme
from .evaluation import evaluate_policy
from .strategic import evaluate_strategic
from .asset_policy import evaluate_assets


def evaluate_scene(scene_id, scene, scheme):
    """Evaluate a workspace policy using the model registered for its scene."""
    if isinstance(scheme, dict) and scheme.get("model") == "asset-policy":
        return evaluate_assets(scene_id, scene, scheme)
    return evaluate_scheme(scene, scheme) if scene_id == "vpp" else evaluate_strategic(scene_id, scene, scheme)

__all__ = ["evaluate_policy", "evaluate_scheme", "evaluate_scene"]
