"""Deterministic forward pass of the paper's independently weighted actors."""
from functools import lru_cache
from pathlib import Path

import numpy as np


@lru_cache(maxsize=1)
def parameters():
    with np.load(Path(__file__).with_name("actor_seed11.npz"), allow_pickle=False) as archive:
        return tuple((archive[f"weights{i}"], archive[f"biases{i}"]) for i in range(3))


def declarations(observations, announcement):
    x = np.concatenate((observations, announcement), axis=1)[:, None, :]
    for i, (weight, bias) in enumerate(parameters()):
        x = x @ weight + bias
        if i < 2:
            x = np.maximum(x, 0)
    # Deterministic evaluation uses the first three means, without exploration noise.
    return np.tanh(x[:, 0, :3])


def action(market, observations, retail_price, discharge_price):
    announcement = np.zeros((market.k, 3), dtype=np.float32)
    leader = declarations(observations, announcement)[0].copy()
    if retail_price is not None:
        leader[0] = 2 * (retail_price - 0.35) / 0.85 - 1
    if discharge_price is not None:
        leader[1] = 2 * (discharge_price - 0.20) / 0.80 - 1
    pa, ps, cap = market.announce(leader)
    announcement[1:] = [pa / 1.20, ps, cap / market.maxch]
    followers = declarations(observations, announcement)[1:, 0]
    return np.concatenate((leader, followers))
