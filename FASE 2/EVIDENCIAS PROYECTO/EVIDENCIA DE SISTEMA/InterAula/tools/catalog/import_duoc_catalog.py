"""Build the Duoc-only catalog from public official HTML curricula.

Run with Python 3.13: python tools/catalog/import_duoc_catalog.py
No credentials, OCR, inferred subjects or live database mutations are used.
Downloaded sources are cached locally and excluded from Git.
"""
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from hashlib import sha256
from html.parser import HTMLParser
import json
from pathlib import Path
import re
import sys
import time
import unicodedata
from urllib.parse import urlparse
from urllib.request import Request, urlopen
from uuid import NAMESPACE_URL, uuid5

ROOT = Path(__file__).resolve().parents[2]
CACHE = Path(__file__).resolve().parent / '.cache'
INDEX = 'https://malla.duoc.cl/malla/'
BASE = 'https://malla.duoc.cl/mallas/'
EXTRA_INFORMATICS = ['automatizacion', 'cienciadedatos', 'dessoftware', 'ingdatos', 'intartificial']
SPECIALIZATIONS = ['Automatización', 'Ciencia de Datos', 'Desarrollo de Software', 'Ingeniería de Datos', 'Inteligencia Artificial']


def normalize(text):
    text = unicodedata.normalize('NFKD', text).encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z0-9]+', ' ', text).strip()


def read_source(url):
    if urlparse(url).hostname not in {'malla.duoc.cl', 'www.duoc.cl'}:
        raise ValueError('Only official Duoc sources are allowed')
    CACHE.mkdir(parents=True, exist_ok=True)
    path = CACHE / (sha256(url.encode()).hexdigest()[:16] + '.html')
    if path.exists() and '--refresh' not in sys.argv:
        return path.read_text(encoding='utf-8')
    last = None
    for attempt in range(3):
        try:
            request = Request(url, headers={'User-Agent': 'InterAula-academic-catalog/1.0'})
            with urlopen(request, timeout=25) as response:
                if urlparse(response.url).hostname not in {'malla.duoc.cl', 'www.duoc.cl'}:
                    raise ValueError('Unexpected source redirect')
                text = response.read().decode('utf-8')
            path.write_text(text, encoding='utf-8')
            return text
        except Exception as error:
            last = error
            if getattr(error, 'code', None) == 404:
                break
            time.sleep(attempt + 1)
    raise last


class CurriculumParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.subjects = {}
        self.blocks = {}
        self.current = None
        self.depth = 0
        self.name_depth = 0
        self.name_parts = []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if self.current is not None:
            if tag == 'div':
                self.depth += 1
            if tag == 'span' and ('mc-name' in attrs.get('class', '').split() or self.name_depth):
                self.name_depth += 1
            return
        if tag != 'div' or 'mc-subject' not in attrs.get('class', '').split():
            return
        self.current = attrs
        self.depth = 1
        self.name_parts = []

    def handle_data(self, data):
        if self.name_depth:
            self.name_parts.append(data)

    def handle_endtag(self, tag):
        if self.current is None:
            return
        if tag == 'span' and self.name_depth:
            self.name_depth -= 1
        if tag == 'div':
            self.depth -= 1
            if self.depth == 0:
                self.add_subject(self.current, ''.join(self.name_parts).strip())
                self.current = None

    def add_subject(self, attrs, displayed_name):
        code = attrs.get('data-code', '').strip()
        label = attrs.get('aria-label', '').rsplit(' ver detalle', 1)[0].rstrip(' \u2013\u2014')
        label = label or displayed_name
        if not label:
            return
        name = re.sub(r'\s+\(' + re.escape(code) + r'\)$', '', label).strip() if code else label
        semester = re.search(r'\d+', attrs.get('data-sem', ''))
        value = {'name': name, 'code': code, 'period': int(semester[0]) if semester else None,
                 'periodLabel': attrs.get('data-sem', ''),
                 'line': attrs.get('data-linea', ''), 'format': attrs.get('data-format', '')}
        # Flexible blocks are retained as plan metadata, never invented course codes.
        if not re.fullmatch(r'[A-Z]{2,7}\d{3,6}[A-Z]?', code):
            self.blocks.setdefault(code or normalize(name), value)
            return
        previous = self.subjects.get(code)
        if previous and normalize(previous['name']) != normalize(name):
            raise ValueError('Conflicting names in one curriculum: ' + code)
        self.subjects[code] = value


def collect_plan(entry):
    school, school_name, name, filename = entry
    stem = filename.removesuffix('.pdf')
    url = BASE + school + '/' + stem + '.html'
    try:
        parser = CurriculumParser()
        source = read_source(url)
        parser.feed(source)
        if not parser.subjects:
            raise ValueError('No coded subjects in official HTML')
        return {'id': 'duoc_' + stem, 'name': name, 'schoolId': school, 'school': school_name,
                'sourceUrl': url, 'sourceSha256': sha256(source.encode()).hexdigest(),
                'subjects': list(parser.subjects.values()), 'flexibleBlocks': list(parser.blocks.values())}
    except Exception as error:
        return {'id': 'duoc_' + stem, 'name': name, 'schoolId': school, 'school': school_name,
                'sourceUrl': BASE + school + '/' + filename, 'subjects': [],
                'flexibleBlocks': [], 'extractionPending': str(error)[:180]}


def main():
    index = read_source(INDEX)
    entries = []
    schools = []
    for match in re.finditer(r'\{\s*id:"([^"]+)",\s*nombre:"([^"]+)".*?mallas:\[([\s\S]*?)\]\s*\}', index):
        school, name, pairs = match.groups()
        schools.append({'id': school, 'name': name})
        for career, filename in re.findall(r'\["([^"]+)","([^"]+\.pdf)"\]', pairs):
            entries.append((school, name, career, filename))
    if len(entries) < 80 or len(schools) != 9:
        raise ValueError('Unexpected official index structure')
    for suffix, name in zip(EXTRA_INFORMATICS, SPECIALIZATIONS):
        entries.append(('informatica-telecomunicaciones', 'Informática y Telecomunicaciones',
                        'Ingeniería en Informática — ' + name, '050-ing-informatica-' + suffix + '.pdf'))
    with ThreadPoolExecutor(max_workers=4) as pool:
        plans = list(pool.map(collect_plan, entries))
    subjects = {}
    for plan in plans:
        for course in plan['subjects']:
            key = normalize(course['name'])
            if key not in subjects:
                subjects[key] = {'id': str(uuid5(NAMESPACE_URL, 'interaula:duoc:subject:' + key)),
                                 'name': course['name'], 'codes': [], 'careerIds': [],
                                 'schoolIds': [], 'sourceUrls': []}
            value = subjects[key]
            for field, item in [('codes', course['code']), ('careerIds', plan['id']),
                                ('schoolIds', plan['schoolId']), ('sourceUrls', plan['sourceUrl'])]:
                if item not in value[field]:
                    value[field].append(item)
    # Keep stable campus identities already used by profiles and community preferences.
    old_path = ROOT / 'frontend/src/data/chileEducationCatalog2026.json'
    current_path = ROOT / 'frontend/src/data/duocCatalog.json'
    if old_path.exists():
        old = json.loads(old_path.read_text(encoding='utf-8-sig'))
        institution = next(i for i in old['institutions'] if i['id'] == 'ies_111')
        campuses = [s for s in institution['sedes'] if normalize(s['name']) != 'casa central']
    else:
        campuses = json.loads(current_path.read_text(encoding='utf-8'))['institution']['sedes']
    pending = [{'id': p['id'], 'name': p['name'], 'sourceUrl': p['sourceUrl'],
                'reason': p['extractionPending']} for p in plans if p.get('extractionPending')]
    if pending:
        raise ValueError('Incomplete extraction; previous catalogs were retained: ' + json.dumps(pending, ensure_ascii=True))
    catalog = {'version': 'duoc-public-curricula-v1', 'retrievedAt': date.today().isoformat(),
               'sourceUrl': INDEX,
               'institution': {'id': 'ies_111', 'name': 'Duoc UC', 'type': 'Instituto Profesional', 'sedes': campuses},
               'schools': schools, 'careers': plans,
               'subjects': sorted(subjects.values(), key=lambda s: normalize(s['name'])),
               'coverage': {'indexedCareers': len(entries) - len(EXTRA_INFORMATICS), 'plans': len(plans),
                            'extractedPlans': len(plans) - len(pending), 'subjects': len(subjects), 'pending': pending},
               'notes': ['La fecha es de consulta, no un año de ingreso o número de plan.',
                         'Los códigos y nombres proceden del HTML oficial; los bloques flexibles no se inventan como asignaturas.',
                         'Los planes pueden coexistir; compartir un nombre no concede equivalencias ni acreditaciones.',
                         'La relación carrera-sede no se infiere: confirmar la oferta con Duoc UC.']}
    for target in ['frontend/src/data/duocCatalog.json', 'backend/src/data/duocCatalog.json']:
        (ROOT / target).write_text(json.dumps(catalog, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(json.dumps(catalog['coverage'], ensure_ascii=True, indent=2), flush=True)


if __name__ == '__main__':
    main()
