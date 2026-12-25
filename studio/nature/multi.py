# Runs several picture scripts in one Blender session: multi.py dahlia:quick:30 sea:full
import sys, os, runpy, traceback
here = os.path.dirname(os.path.abspath(__file__))
specs = sys.argv[sys.argv.index('--') + 1:]
for sp in specs:
    name, *rest = sp.split(':')
    sys.argv = ['blender', '--'] + rest
    for mod in ('common', 'kit'): sys.modules.pop(mod, None)
    try:
        runpy.run_path(os.path.join(here, name + '.py'), run_name='__main__')
    except Exception:
        print('MATTER FAILED', name); traceback.print_exc()
