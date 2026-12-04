"""One command trains, evaluates, validates and creates all eight figures."""
import argparse, importlib, json, time
from sgls.config import preset
from sgls.experiments import train_all,evaluate_all,deviations,benchmark,validate_results,paths
FIGURES=['fig01_training','fig02_returns','fig03_dispatch','fig04_storage',
         'fig05_renewables','fig06_reputation','fig07_deviations','fig08_scalability']

def main():
    p=argparse.ArgumentParser();p.add_argument('--mode',choices=['smoke','verification','paper'],default='verification')
    p.add_argument('--plots-only',action='store_true',help='Use cached raw results, never train')
    args=p.parse_args();c=preset(args.mode);out=paths(args.mode);start=time.time()
    if args.plots_only:
        required=['training.csv','evaluation.csv','renewable_sweep.csv','risk_sweep.csv',
                  'deviations.csv','scalability.csv','trace_RA-HMASAC.csv']
        missing=[f for f in required if not (out/'data'/f).exists()]
        if missing: raise FileNotFoundError('Missing cached data; run without --plots-only: '+', '.join(missing))
    if not args.plots_only:
        train_all(c,args.mode)
        if not all((out/'data'/f).exists() for f in ['evaluation.csv','renewable_sweep.csv','risk_sweep.csv']):evaluate_all(c,args.mode)
        if not (out/'data/deviations.csv').exists():deviations(c,args.mode)
        if not (out/'data/scalability.csv').exists():benchmark(c,args.mode)
        validate_results(args.mode)
    for name in FIGURES:importlib.import_module(name).make(args.mode)
    print(f'Finished: {out}; elapsed {time.time()-start:.1f} s',flush=True)

if __name__=='__main__':main()
