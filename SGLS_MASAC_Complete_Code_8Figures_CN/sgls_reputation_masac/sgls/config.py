"""All numerical values below are explicit synthetic experimental assumptions."""
from dataclasses import dataclass, asdict, replace
from pathlib import Path
import json

@dataclass
class Config:
    n_users: int = 5
    n_storage: int = 3
    horizon: int = 24
    dt: float = 1.0
    renewable_scale: float = 1.0
    load_scale: float = 1.0
    volatility: float = 0.12
    network_scale: float = 1.0
    reputation: bool = True
    rho_min: float = 0.35
    uncertainty_discount: float = 0.25
    prior_weight: float = 2.0
    prior_rate: float = 0.75
    evidence_decay: float = 0.98
    failure_scale: float = 1.0
    gamma: float = 0.98
    tau: float = 0.01
    learning_rate: float = 0.0003
    alpha: float = 0.03
    hidden: int = 64
    batch_size: int = 64
    replay_size: int = 50000
    warmup: int = 192
    update_every: int = 4
    follower_updates: int = 2
    episodes: int = 80
    eval_days: int = 6
    seeds: tuple = (11, 23, 37)
    deviation_sweeps: int = 1
    reward_penalty: float = 0.5
    label: str = 'verification'

    def copy(self, **kwargs):
        return replace(self, **kwargs)

    def save(self, path):
        Path(path).write_text(json.dumps(asdict(self), indent=2), encoding='utf-8')

    @classmethod
    def load(cls, path):
        return cls(**json.loads(Path(path).read_text(encoding='utf-8')))

ROOT = Path(__file__).resolve().parents[1]

def preset(mode):
    if mode == 'smoke':
        return Config(episodes=3, eval_days=2, seeds=(11,), hidden=32, label='smoke')
    if mode == 'paper':
        return Config(episodes=1200, eval_days=30, seeds=(11,23,37,53,71),
                      hidden=128, follower_updates=5, deviation_sweeps=3, label='paper')
    return Config()
