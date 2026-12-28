"""Build props: python build.py name1 name2 ... | all | @house1"""
import warnings; warnings.simplefilter('ignore')
import sys, os, importlib, glob, traceback
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lib
mods = {}
for f in sorted(glob.glob(os.path.dirname(os.path.abspath(__file__)) + '/set_*.py')):
    n = os.path.basename(f)[:-3]; before = set(lib.REG); importlib.import_module(n); mods[n[4:]] = [k for k in lib.REG if k not in before]
names = []
for a in sys.argv[1:]:
    if a == 'all': names += list(lib.REG)
    elif a[0] == '@': names += mods[a[1:]]
    else: names.append(a)
for n in names:
    try: lib.build(n)
    except Exception: traceback.print_exc(); print('FAILED', n)
