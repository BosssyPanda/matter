import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
for slug in ARGS:
    p = f'{CACHE}/{slug}.png'; j = f'{PIC}/{slug}.json'
    if os.path.exists(p) and os.path.exists(j):
        d = json.load(open(j)); d['palette'] = palette5(p); json.dump(d, open(j, 'w'), indent=2); print('MATTER palette', slug, d['palette'])
