"""
experiments_data.py — Master Catalogue of 55 Practical Experiments
Aggregates CMD-01..11, SH-01..17, and PROG-01..27 from modular catalog data.
"""

from catalog_data.commands_data import COMMANDS_EXPERIMENTS
from catalog_data.scripting_data import SCRIPTING_EXPERIMENTS
from catalog_data.c_prog_data import C_PROG_EXPERIMENTS

EXPERIMENTS = {}

ALL_LIST = COMMANDS_EXPERIMENTS + SCRIPTING_EXPERIMENTS + C_PROG_EXPERIMENTS

for exp in ALL_LIST:
    EXPERIMENTS[exp["id"]] = exp

def get_all_experiments():
    return list(EXPERIMENTS.values())

def get_experiment(exp_id):
    return EXPERIMENTS.get(exp_id)

def get_experiments_by_module(module):
    return [e for e in EXPERIMENTS.values() if e.get("module") == module]

if __name__ == "__main__":
    print(f"Total experiments loaded: {len(EXPERIMENTS)}")
    print(f"  Commands (CMD)       : {len(get_experiments_by_module('commands'))}")
    print(f"  Scripting (SH)       : {len(get_experiments_by_module('scripting'))}")
    print(f"  C Programming (PROG) : {len(get_experiments_by_module('c_prog'))}")
