"""Reads the sheet "Pak & Send Prisliste" of the owner's price workbook and writes the price groups
for src/lib/priceList.ts.

    python3 scripts/price-list-from-sheet.py "Pak og Send prislister PostNord 2027.xlsx"

It needs the Python package openpyxl. It writes two files beside the place it is run from:
groups.ts.txt (paste it between the square brackets of PRICE_GROUPS in src/lib/priceList.ts) and
parsed.json (the same figures, for a look). It stops with an error when the sheet has a section
or a product row it does not know, when a price is not a whole number of 50 øre, or when a
heavier parcel is cheaper than a lighter one: read the sheet again before changing the lists here.

After a new sheet: update the rows typed into src/lib/priceList.test.ts from the sheet as well,
and run the tests. They also say when the weight classes the tablet app shows no longer fit.
See "The shared price list" in docs/DEVELOPMENT.md.
"""
import sys, json
from openpyxl import load_workbook

wb = load_workbook(sys.argv[1], data_only=True)
ws = wb['Pak & Send Prisliste']

# Section heading on the sheet -> (group id, ISO country codes, countries of the group without a service point)
SECTIONS = {
    'Danmark': ('denmark', ['DK'], []),
    'Finland': ('finland', ['FI'], []),
    'Færøerne': ('faroe_islands', ['FO'], []),
    'Grønland': ('greenland', ['GL'], []),
    'Island': ('iceland', ['IS'], []),
    'Norge': ('norway', ['NO'], []),
    'Sverige': ('sweden', ['SE'], []),
    'Belgien, Luxembourg, Nederlandene, Polen og Tyskland, Frankrig, Monaco': ('benelux_poland_germany_france', ['BE', 'LU', 'NL', 'PL', 'DE', 'FR', 'MC'], ['MC']),
    'Liechtenstein, Schweiz og Storbritannien (ekskl. Nordirland)': ('switzerland_united_kingdom', ['LI', 'CH', 'GB'], []),
    'Estland, Letland, Litauen, Slovakiet, Slovenien, Tjekkiet, Ungarn og Østrig': ('baltics_central_europe', ['EE', 'LV', 'LT', 'SK', 'SI', 'CZ', 'HU', 'AT'], []),
    'Bulgarien², Irland³, Nordirland, Italien, Kroatien², Portugal, Rumænien² og Spanien': ('southern_europe_ireland', ['BG', 'IE', 'IT', 'HR', 'PT', 'RO', 'ES'], ['BG', 'HR', 'RO']),
    'Grækenland': ('greece', ['GR'], []),
    'Frankrig og Monaco²': ('SAME_AS', 'benelux_poland_germany_france', None),
    'Cypern og Malta': ('cyprus_malta', ['CY', 'MT'], []),
    'Øvrige Europa (ekskl. Cypern og Malta)⁴': ('other_europe', ['AL', 'AD', 'AM', 'AZ', 'BA', 'GE', 'GI', 'BY', 'KZ', 'KG', 'MK', 'MD', 'ME', 'RU', 'SM', 'RS', 'TJ', 'TM', 'TR', 'UA', 'UZ', 'VA'], []),
    'Canada og USA': ('canada_usa', ['CA', 'US'], []),
    'Hong Kong, Japan, Kina, Macao, Taiwan og Sydkorea': ('east_asia', ['HK', 'JP', 'CN', 'MO', 'TW', 'KR'], []),
    'Øvrig verden': ('rest_of_world', [], []),
}
REGION_HEADINGS = {'Norden og Nordatlanten', 'Europa', 'Resten af verden'}
# Product row on the sheet -> delivery choice in the app. Rows that are not listed are not used.
ROWS = {'Service Point': 'service_point', 'Home': 'home', 'Home Fly': 'home', 'Business': 'business', 'Business Fly': 'business'}
UNUSED = {'Parcel Locker / Service Point', 'Parcel Locker /service point', 'Parcel Locker', 'Return', 'Return Pickup / Pickup Request', 'Home Economy - skib', 'Business Economy Skib'}

def kg(text):
    return float(text.replace(' kg', '').replace(',', '.'))

groups = {}; order = []; weights = None; current = None; same_check = {}
for row in ws.iter_rows(min_row=7, max_row=102):
    vals = [c.value for c in row]
    mark, label = vals[0], vals[1]
    if label is None: continue
    label = str(label).strip()
    if label == 'Produkt':
        weights = [kg(v) for v in vals[3:15]]
        continue
    if mark == 'x':
        if label in REGION_HEADINGS: current = None; continue
        gid, codes, nosp = SECTIONS[label]
        if gid == 'SAME_AS':
            current = ('same', codes); same_check[codes] = {}
        else:
            current = ('group', gid)
            groups[gid] = {'id': gid, 'heading': label.replace('²', '').replace('³', '').replace('⁴', ''), 'countries': codes, 'noServicePoint': nosp, 'vat': None, 'weights': None, 'prices': {}}
            order.append(gid)
        continue
    assert current is not None, label
    if label in UNUSED: continue
    delivery = ROWS[label]
    prices = []
    for v in vals[3:15]:
        if v is None or v == '–': prices.append(None)
        else:
            assert isinstance(v, (int, float)), (label, v)
            prices.append(round(float(v), 2))
    if current[0] == 'same':
        same_check[current[1]][delivery] = prices
        continue
    g = groups[current[1]]
    assert delivery not in g['prices'], (g['id'], delivery)
    g['prices'][delivery] = prices
    g['weights'] = weights
    vat = {'DK/EU': 'eu', 'Uden for EU': 'outside_eu'}[vals[2]]
    assert g['vat'] in (None, vat); g['vat'] = vat

for gid, rows in same_check.items():
    assert rows == groups[gid]['prices'], ('the second France/Monaco section differs', gid)
    print('second section identical to', gid, file=sys.stderr)

# every price is a whole number of 50 øre
for g in groups.values():
    for d, row in g['prices'].items():
        assert len(row) == 12
        for p in row:
            assert p is None or (p * 2 == int(p * 2) and p > 0), (g['id'], d, p)
        # prices never go down as the weight goes up
        seen = [p for p in row if p is not None]
        assert seen == sorted(seen), (g['id'], d)

json.dump({'order': order, 'groups': groups}, open('parsed.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)

def num(p): return 'null' if p is None else ('%g' % p)
lines = []
for gid in order:
    g = groups[gid]
    w = 'NORDIC_WEIGHTS' if g['weights'][-1] == 35 else 'WORLD_WEIGHTS'
    lines.append('  {')
    lines.append("    id: '%s'," % gid)
    lines.append("    heading: '%s'," % g['heading'])
    lines.append('    countries: [%s],' % ', '.join("'%s'" % c for c in g['countries']))
    if g['noServicePoint']: lines.append('    noServicePoint: [%s],' % ', '.join("'%s'" % c for c in g['noServicePoint']))
    lines.append("    tax: '%s'," % g['vat'])
    lines.append('    weights: %s,' % w)
    lines.append('    prices: {')
    for d in ('service_point', 'home', 'business'):
        if d in g['prices']:
            lines.append('      %s: [%s],' % (d, ', '.join(num(p) for p in g['prices'][d])))
    lines.append('    },')
    lines.append('  },')
open('groups.ts.txt', 'w', encoding='utf-8').write('\n'.join(lines) + '\n')
ws_all = sorted({tuple(g['weights']) for g in groups.values()})
print(ws_all, file=sys.stderr)
