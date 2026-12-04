"""Runtime parameters retained from the paper's verification experiment."""
from dataclasses import dataclass


@dataclass(frozen=True)
class Config:
    n_users: int = 5
    n_storage: int = 3
    horizon: int = 24
    dt: float = 1.0
    load_scale: float = 1.0
    network_scale: float = 1.0
    volatility: float = 0.12
    renewable_scale: float = 1.0
    failure_scale: float = 1.0
    prior_rate: float = 0.75
    prior_weight: float = 2.0
    reputation: bool = True
    rho_min: float = 0.35
    uncertainty_discount: float = 0.25
    evidence_decay: float = 0.98
    reward_penalty: float = 0.5
