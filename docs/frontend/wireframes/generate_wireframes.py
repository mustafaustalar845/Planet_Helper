"""Low-fidelity wireframes for LeafGuard (mobile 390 px, desktop 1440 px).
Each screen is a standalone SVG that can be dragged into Figma; <g id="..."> become layer names
and <text> becomes editable text (font: Inter, which Figma has built in)."""
import os, sys
from xml.sax.saxutils import escape

OUT = sys.argv[1]
os.makedirs(OUT, exist_ok=True)

INK, TEXT, MUTED, LINE, FILL, PANEL, WHITE = '#1f1f1f', '#424242', '#8a8a8a', '#c4c4c4', '#e3e3e3', '#f4f4f4', '#ffffff'
FONT = "Inter, Arial, sans-serif"


def wrap(text, max_chars):
    words, lines, cur = text.split(), [], ''
    for w in words:
        if len(cur) + len(w) + 1 > max_chars and cur:
            lines.append(cur)
            cur = w
        else:
            cur = (cur + ' ' + w).strip()
    if cur:
        lines.append(cur)
    return lines


class Canvas:
    def __init__(self, w, title):
        self.w, self.title, self.items, self.h = w, title, [], 0
        self.groups = []

    def add(self, s):
        self.items.append(s)

    def group(self, gid):
        self.items.append(f'<g id="{escape(gid, {chr(34): "&quot;"})}">')
        return self

    def end(self):
        self.items.append('</g>')

    # primitives
    def rect(self, x, y, w, h, fill=WHITE, stroke=LINE, r=12, dash=False, sw=1.5):
        d = ' stroke-dasharray="6 5"' if dash else ''
        self.add(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}"{d}/>')

    def text(self, x, y, s, size=14, weight=400, fill=TEXT, anchor='start'):
        self.add(f'<text x="{x}" y="{y}" font-family="{FONT}" font-size="{size}" font-weight="{weight}" fill="{fill}" text-anchor="{anchor}">{escape(s)}</text>')

    def circle(self, cx, cy, r, fill=FILL, stroke='none'):
        self.add(f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="{fill}" stroke="{stroke}" stroke-width="1.5"/>')

    def lines(self, x, y, w, n=2, gap=14, last=0.6):
        for i in range(n):
            lw = w * (last if i == n - 1 else 1)
            self.rect(x, y + i * gap, lw, 7, FILL, 'none', 3)
        return y + n * gap

    def image(self, x, y, w, h, r=14):
        self.rect(x, y, w, h, PANEL, LINE, r)
        self.add(f'<path d="M{x+8} {y+8} L{x+w-8} {y+h-8} M{x+w-8} {y+8} L{x+8} {y+h-8}" stroke="{LINE}" stroke-width="1.5"/>')

    def icon(self, x, y, s=20):
        self.rect(x, y, s, s, 'none', MUTED, 5, sw=1.5)

    # components
    def button(self, x, y, w, label, primary=True, h=44, icon=True):
        self.group(f'Button / {label}')
        self.rect(x, y, w, h, INK if primary else WHITE, INK if primary else LINE, 12)
        c = WHITE if primary else INK
        tx = x + w / 2 + (9 if icon else 0)
        if icon:
            iw = len(label) * 7.6 + 26
            self.rect(x + w / 2 - iw / 2, y + h / 2 - 8, 16, 16, 'none', c, 4, sw=1.5)
        self.text(tx, y + h / 2 + 5, label, 14, 600, c, 'middle')
        self.end()

    def input(self, x, y, w, label, placeholder='', trailing=False, select=False, hint=None):
        self.group(f'Field / {label}')
        self.text(x, y + 14, label, 13, 600, INK)
        self.rect(x, y + 22, w, 44, WHITE, LINE, 12)
        if placeholder:
            self.text(x + 14, y + 49, placeholder, 14, 400, MUTED)
        if trailing:
            self.icon(x + w - 34, y + 34, 20)
        if select:
            self.add(f'<path d="M{x+w-30} {y+40} l6 6 l6 -6" fill="none" stroke="{TEXT}" stroke-width="1.8"/>')
        self.end()
        y += 72
        if hint:
            self.text(x, y + 8, hint, 11, 400, MUTED)
            y += 18
        return y + 8

    def badge(self, x, y, label, filled=False):
        w = len(label) * 6.6 + 26
        self.rect(x, y, w, 24, FILL if filled else PANEL, LINE, 12, sw=1)
        self.circle(x + 11, y + 12, 4, MUTED)
        self.text(x + 19, y + 16, label, 11, 600, INK)
        return x + w + 6

    def checkbox(self, x, y, label, w=300):
        self.rect(x, y, 20, 20, WHITE, TEXT, 5)
        self.text(x + 30, y + 15, label, 13, 500, INK)

    def segmented(self, x, y, labels, active=0):
        widths = [len(l) * 7.4 + 28 for l in labels]
        total = sum(widths) + 8
        self.rect(x, y, total, 40, WHITE, LINE, 14)
        cx = x + 4
        for i, (l, w) in enumerate(zip(labels, widths)):
            if i == active:
                self.rect(cx, y + 4, w, 32, INK, INK, 10)
            self.text(cx + w / 2, y + 25, l, 13, 600, WHITE if i == active else TEXT, 'middle')
            cx += w
        return x + total

    def notice(self, x, y, w, title, n_lines=2):
        h = 30 + n_lines * 14 + 10
        self.group(f'Notice / {title}')
        self.rect(x, y, w, h, PANEL, LINE, 14, dash=False)
        self.icon(x + 14, y + 14, 18)
        self.text(x + 42, y + 28, title, 13, 700, INK)
        self.lines(x + 42, y + 38, w - 60, n_lines, 14)
        self.end()
        return y + h + 12

    def card(self, x, y, w, h, title=None):
        self.rect(x, y, w, h, WHITE, LINE, 20)
        if title:
            self.text(x + 18, y + 32, title, 16, 700, INK)

    def page_title(self, x, y, title, sub=None, max_chars=200):
        self.text(x, y + 26, title, 26, 800, INK)
        if sub:
            parts = wrap(sub, max_chars)
            for i, line in enumerate(parts):
                self.text(x, y + 50 + i * 17, line, 13, 400, MUTED)
            return y + 66 + (len(parts) - 1) * 17
        return y + 44

    def svg(self, h):
        body = '\n'.join(self.items)
        return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{self.w}" height="{h}" viewBox="0 0 {self.w} {h}">\n'
                f'<title>{escape(self.title)}</title>\n<rect id="Background" width="{self.w}" height="{h}" fill="#fbfaf7"/>\n{body}\n</svg>\n')


# ---------------- shells ----------------
OWNER_NAV = ['Ana sayfa', 'Bitkilerim', 'Sulama takvimi', 'Hava uyarıları', 'Hastalık taraması', 'Fide takası', 'Ayarlar']
EXPERT_NAV = ['Uzman kuyruğu', 'Ayarlar']
MOBILE_TABS = ['Ana sayfa', 'Bitkiler', 'Takvim', 'Tarama', 'Menü']


def mobile_header(c):
    c.group('Header')
    c.rect(0, 0, 390, 60, WHITE, 'none', 0)
    c.add(f'<line x1="0" y1="60" x2="390" y2="60" stroke="{LINE}"/>')
    c.rect(16, 14, 32, 32, INK, INK, 10)
    c.text(58, 36, 'LeafGuard', 18, 800, INK)
    c.text(300, 36, 'EN', 13, 700, TEXT)
    c.icon(330, 20, 20)
    c.end()


def mobile_tabs(c, y, active, tabs=MOBILE_TABS):
    c.group('Bottom navigation')
    c.rect(0, y, 390, 68, WHITE, 'none', 0)
    c.add(f'<line x1="0" y1="{y}" x2="390" y2="{y}" stroke="{LINE}"/>')
    w = 390 / len(tabs)
    for i, t in enumerate(tabs):
        cx = w * i + w / 2
        if i == active:
            c.rect(cx - 28, y + 9, 56, 30, FILL, 'none', 15)
        c.icon(cx - 10, y + 14, 20)
        c.text(cx, y + 56, t, 11, 700 if i == active else 500, INK if i == active else MUTED, 'middle')
    c.end()


def desktop_sidebar(c, h, active, nav=OWNER_NAV, user='Ayşe D.', role='Bitki sahibi'):
    c.group('Sidebar')
    c.rect(0, 0, 272, h, WHITE, 'none', 0)
    c.add(f'<line x1="272" y1="0" x2="272" y2="{h}" stroke="{LINE}"/>')
    c.rect(24, 22, 36, 36, INK, INK, 11)
    c.text(70, 46, 'LeafGuard', 19, 800, INK)
    for i, n in enumerate(nav):
        y = 90 + i * 48
        if i == active:
            c.rect(16, y, 240, 44, FILL, 'none', 14)
        c.icon(30, y + 12, 20)
        c.text(62, y + 27, n, 15, 700 if i == active else 500, INK if i == active else TEXT)
    c.add(f'<line x1="16" y1="{h-150}" x2="256" y2="{h-150}" stroke="{LINE}"/>')
    c.text(30, h - 116, 'EN', 13, 700, TEXT)
    c.icon(70, h - 130, 20)
    c.rect(176, h - 138, 80, 36, PANEL, LINE, 12)
    c.text(216, h - 115, 'Demo', 13, 700, INK, 'middle')
    c.rect(16, h - 88, 240, 64, PANEL, 'none', 16)
    c.circle(48, h - 56, 18, FILL)
    c.text(76, h - 60, user, 14, 700, INK)
    c.text(76, h - 42, role, 12, 400, MUTED)
    c.icon(222, h - 66, 20)
    c.end()


class Screen:
    """Builds the same screen for mobile and desktop."""

    def __init__(self, device, title, nav_active=None, nav=OWNER_NAV, tabs_active=None, tabs=MOBILE_TABS, shell=True, user='Ayşe D.', role='Bitki sahibi'):
        self.device = device
        self.mobile = device == 'mobile'
        self.c = Canvas(390 if self.mobile else 1440, title)
        self.shell, self.nav_active, self.nav, self.tabs_active, self.tabs = shell, nav_active, nav, tabs_active, tabs
        self.user, self.role = user, role
        if self.mobile:
            self.x, self.w, self.y = 16, 358, 84
            if shell:
                mobile_header(self.c)
        else:
            self.x, self.w, self.y = 320, 1072, 48

    def finish(self, path):
        c = self.c
        if self.mobile:
            h = max(844, self.y + 24 + (68 if self.shell else 0))
            if self.shell:
                mobile_tabs(c, h - 68, self.tabs_active, self.tabs)
        else:
            h = max(900, self.y + 48)
            if self.shell:
                # sidebar drawn last but placed first in layer order
                side = Canvas(1440, '')
                desktop_sidebar(side, h, self.nav_active, self.nav, self.user, self.role)
                c.items = side.items + c.items
        with open(path, 'w', encoding='utf-8') as f:
            f.write(c.svg(h))


def cols(s, n, gap=16):
    w = (s.w - gap * (n - 1)) / n
    return [s.x + i * (w + gap) for i in range(n)], w


# ---------------- screens ----------------
def auth(device, register=False):
    mobile = device == 'mobile'
    s = Screen(device, ('Kayıt' if register else 'Giriş') + (' · mobil' if mobile else ' · masaüstü'), shell=False)
    c = s.c
    if mobile:
        fx, fw, y = 16, 358, 24
        c.rect(16, 18, 32, 32, INK, INK, 10)
        c.text(58, 40, 'LeafGuard', 18, 800, INK)
        c.rect(206, 16, 70, 36, PANEL, LINE, 12)
        c.text(241, 39, 'Demo', 13, 700, INK, 'middle')
        c.text(300, 40, 'EN', 13, 700, TEXT)
        c.icon(334, 24, 20)
        y = 96
    else:
        c.group('Hero panel')
        c.rect(0, 0, 740, 900, '#3a3a3a', 'none', 0)
        c.rect(48, 48, 48, 48, '#5a5a5a', 'none', 14)
        c.text(110, 81, 'LeafGuard', 24, 800, WHITE)
        c.text(48, 360, 'Ev ve balkon bitkilerine daha az', 30, 800, WHITE)
        c.text(48, 398, 'tahminle, daha çok özenle bak.', 30, 800, WHITE)
        for i, f in enumerate(['Sulama, gübreleme ve saksı hatırlatmaları', 'Şehrine göre don ve sıcak uyarıları', 'Yaprak fotoğrafı için ön tarama ve uzman görüşü', 'Komşularla parasız fide takası']):
            c.rect(48, 448 + i * 52, 40, 40, '#5a5a5a', 'none', 12)
            c.text(102, 474 + i * 52, f, 15, 500, '#eeeeee')
        c.text(48, 860, 'SWE307 dönem projesi · İstinye Üniversitesi · 2026 Güz', 12, 400, '#bdbdbd')
        c.end()
        c.rect(1180, 24, 80, 36, PANEL, LINE, 12)
        c.text(1220, 47, 'Demo', 13, 700, INK, 'middle')
        c.text(1290, 48, 'EN', 13, 700, TEXT)
        c.icon(1330, 32, 20)
        fx, fw, y = 870, 440, 200 if not register else 150
    title = 'Hesap oluştur' if register else 'Tekrar hoş geldin'
    sub = 'Bir dakikadan kısa sürer.' if register else 'Bitkilerinin durumuna bakmak için giriş yap.'
    y = c.page_title(fx, y, title, sub) + 16
    c.group('Form')
    y = c.input(fx, y, fw, 'E-posta', 'ornek@eposta.com')
    y = c.input(fx, y, fw, 'Şifre', '••••••••••••••••', trailing=True,
                hint='En az 15 karakter. Büyük harf veya simge zorunlu değil.' if register else None)
    if register:
        for i in range(3):
            c.rect(fx + i * (fw / 3), y - 4, fw / 3 - 6, 6, FILL, 'none', 3)
        c.text(fx, y + 18, 'Şifre gücü: —', 11, 400, MUTED)
        c.text(fx + fw, y + 18, '0 / en az 15 karakter', 11, 400, MUTED, 'end')
        y += 34
        y = c.input(fx, y, fw, 'Şifre (tekrar)', '', trailing=True)
        c.rect(fx, y, fw, 60, WHITE, LINE, 14)
        c.checkbox(fx + 14, y + 20, 'KVKK aydınlatma metnini okudum ve anladım.')
        c.text(fx + 44, y + 50, 'Metni oku', 12, 700, INK)
        y += 76
    c.button(fx, y, fw, 'Hesap oluştur' if register else 'Giriş yap', h=50, icon=False)
    y += 66
    c.end()
    if register:
        c.text(fx, y, 'Uzman hesapları kayıt ekranından açılamaz; yönetici tanımlar.', 12, 400, MUTED)
        y += 30
        c.text(fx + fw / 2, y, 'Zaten hesabın var mı?  Giriş yap', 13, 600, TEXT, 'middle')
        y += 20
    else:
        c.text(fx + fw / 2, y, 'Hesabın yok mu?  Hesap oluştur', 13, 600, TEXT, 'middle')
        y += 30
        c.group('Demo accounts')
        c.rect(fx, y, fw, 110, PANEL, LINE, 18, dash=True)
        c.text(fx + 16, y + 28, 'Demo hesaplar', 13, 700, INK)
        c.text(fx + 16, y + 46, 'Şifre: leafguard-demo-2026', 11, 400, MUTED)
        bw = (fw - 32 - 16) / 3
        for i, l in enumerate(['Sahip 1', 'Sahip 2', 'Uzman']):
            c.button(fx + 16 + i * (bw + 8), y + 60, bw, l, False, 36, False)
        c.end()
        y += 120
    s.y = y
    return s


def dashboard(device):
    s = Screen(device, 'Ana sayfa', nav_active=0, tabs_active=0)
    c = s.c
    s.y = c.page_title(s.x, s.y, 'Merhaba, Ayşe D.', '5 Aralık Cumartesi') + 8
    n = 2 if s.mobile else 4
    tiles = ['Bitki ekle', 'Yaprak tara', 'Takvim', 'Hava uyarıları']
    xs, w = cols(s, n, 12)
    c.group('Quick actions')
    for i, t in enumerate(tiles):
        row, col = divmod(i, n)
        x, y = xs[col], s.y + row * 92
        c.rect(x, y, w, 80, INK if i == 0 else PANEL, LINE if i else INK, 22)
        c.rect(x + 16, y + 14, 22, 22, 'none', WHITE if i == 0 else TEXT, 6)
        c.text(x + 16, y + 64, t, 14, 700, WHITE if i == 0 else INK)
    c.end()
    s.y += (92 * (4 // n)) + 12
    if s.mobile:
        dx, dw, wx, ww, wy = s.x, s.w, s.x, s.w, None
    else:
        dw = s.w * 0.6 - 12
        dx, wx, ww = s.x, s.x + dw + 24, s.w - dw - 24
    top = s.y
    rows = [('Balkon fesleğeni', 'Sulama: 1 gün gecikti', 'Suladım'), ('Cherry domates', 'Gübre: 1 gün gecikti', 'Gübreledim'), ('Cherry domates', 'Sulama: bugün', 'Suladım')]
    rh = 104 if s.mobile else 76
    ch = 60 + len(rows) * rh
    c.group('Due today and overdue')
    c.card(dx, top, dw, ch, 'Bugün ve geciken işler')
    c.text(dx + dw - 18, top + 32, '4 aktif bitki', 12, 400, MUTED, 'end')
    for i, (name, due, act) in enumerate(rows):
        y = top + 52 + i * rh
        c.rect(dx + 18, y + 8, 48, 48, FILL, 'none', 14)
        c.text(dx + 78, y + 24, name, 15, 700, INK)
        bx = c.badge(dx + 78, y + 32, due)
        if s.mobile:
            c.badge(dx + 78, y + 60, 'Dış mekân')
            c.button(dx + dw - 140, y + 62, 122, act, True, 36)
        else:
            c.badge(bx, y + 32, 'Dış mekân')
            c.button(dx + dw - 140, y + 14, 122, act, True, 36)
        if i < len(rows) - 1:
            c.add(f'<line x1="{dx+18}" y1="{y+rh-6}" x2="{dx+dw-18}" y2="{y+rh-6}" stroke="{PANEL}" stroke-width="2"/>')
    c.end()
    wy = top + ch + 16 if s.mobile else top
    c.group('Weather advisories')
    wh = 250
    c.card(wx, wy, ww, wh, 'Don ve sıcak uyarıları')
    c.text(wx + 18, wy + 52, 'İstanbul · sonraki 24 saat', 12, 400, MUTED)
    c.button(wx + ww - 110, wy + 16, 92, 'Yenile', False, 36)
    c.rect(wx + 18, wy + 72, ww - 36, 110, PANEL, LINE, 16)
    c.icon(wx + 32, wy + 88, 26)
    c.text(wx + 70, wy + 104, 'Don uyarısı', 14, 700, INK)
    c.lines(wx + 70, wy + 116, ww - 110, 3, 14)
    c.text(wx + 18, wy + 206, 'Kaynak: OpenWeather · tahmin zamanı', 11, 400, MUTED)
    c.text(wx + 18, wy + 226, 'Weather data provided by OpenWeather', 11, 600, TEXT)
    c.end()
    s.y = max(top + ch, wy + wh) + 16 if not s.mobile else wy + wh + 16
    return s


def plants(device):
    s = Screen(device, 'Bitkilerim', nav_active=1, tabs_active=1)
    c = s.c
    y0 = s.y
    s.y = c.page_title(s.x, s.y, 'Bitkilerim', 'Yalnızca sana ait bitkiler. Sulaması yaklaşanlar önde.', 52 if s.mobile else 200)
    if s.mobile:
        c.button(s.x, s.y, 150, 'Bitki ekle', True, 44)
        s.y += 58
    else:
        c.button(s.x + s.w - 150, y0 + 14, 150, 'Bitki ekle', True, 44)
        s.y += 8
    c.group('Search and filters')
    sw = s.w if s.mobile else s.w - 420
    c.rect(s.x, s.y, sw, 44, WHITE, LINE, 12)
    c.icon(s.x + 14, s.y + 12, 20)
    c.text(s.x + 44, s.y + 27, 'Ad veya türe göre ara', 14, 400, MUTED)
    if s.mobile:
        s.y += 56
        nx = c.segmented(s.x, s.y, ['Tümü', 'İç mekân', 'Dış mekân'])
        s.y += 50
        c.segmented(s.x, s.y, ['Aktif', 'Arşivde (1)'])
        s.y += 56
    else:
        nx = c.segmented(s.x + sw + 12, s.y + 2, ['Tümü', 'İç', 'Dış'])
        c.segmented(nx + 8, s.y + 2, ['Aktif', 'Arşivde'])
        s.y += 64
    c.end()
    n = 1 if s.mobile else 3
    xs, w = cols(s, n, 16)
    data = [('Balkon fesleğeni', 'Fesleğen', 'Sulama: 1 gün gecikti', 'Önerilen'), ('Cherry domates', 'Domates', 'Sulama: bugün', 'Elle girildi'), ('Salon monsterası', 'Deve tabanı', 'Sulama: 5 gün sonra', 'Önerilen'), ('Adını bilmediğim sukulent', 'Bilinmiyor', 'Sulama: 5 gün sonra', 'Elle girildi')]
    c.group('Plant cards')
    for i, (name, sp, due, src) in enumerate(data):
        row, col = divmod(i, n)
        x, y = xs[col], s.y + row * 166
        c.card(x, y, w, 150)
        c.rect(x + 16, y + 16, 56, 56, FILL, 'none', 16)
        c.text(x + 86, y + 36, name, 15, 700, INK)
        c.text(x + 86, y + 56, sp, 12, 400, MUTED)
        bx = c.badge(x + 86, y + 66, 'Dış mekân' if i < 2 else 'İç mekân')
        if w > 330:
            c.badge(bx, y + 66, due)
        else:
            c.badge(x + 86, y + 94, due)
        c.add(f'<line x1="{x+16}" y1="{y+122}" x2="{x+w-16}" y2="{y+122}" stroke="{PANEL}" stroke-width="2"/>')
        c.text(x + 16, y + 140, '2 günde bir', 12, 400, MUTED)
        c.badge(x + w - 16 - (len(src) * 6.6 + 26), y + 124, src)
    c.end()
    s.y += ((len(data) + n - 1) // n) * 166
    return s


def plant_detail(device):
    s = Screen(device, 'Bitki detayı', nav_active=1, tabs_active=1)
    c = s.c
    c.text(s.x, s.y + 14, '‹  Bitkilerim', 13, 600, TEXT)
    s.y += 30
    c.group('Plant header')
    hh = 230 if s.mobile else 150
    c.card(s.x, s.y, s.w, hh)
    c.rect(s.x + 20, s.y + 20, 96, 96, FILL, 'none', 20)
    c.text(s.x + 132, s.y + 50, 'Cherry domates', 24, 800, INK)
    c.text(s.x + 132, s.y + 74, 'Domates', 13, 400, MUTED)
    c.badge(s.x + 132, s.y + 86, 'Dış mekân')
    if s.mobile:
        c.button(s.x + 20, s.y + 166, 150, 'Düzenle', False, 44)
        c.button(s.x + 182, s.y + 166, 150, 'Arşivle', False, 44)
    else:
        c.button(s.x + s.w - 310, s.y + 52, 140, 'Düzenle', False, 44)
        c.button(s.x + s.w - 160, s.y + 52, 140, 'Arşivle', False, 44)
    c.end()
    s.y += hh + 16
    w2 = s.w if s.mobile else (s.w - 24) / 2
    c.group('Care plan')
    ch = 300
    c.card(s.x, s.y, w2, ch, 'Bakım planı')
    c.badge(s.x + w2 - 120, s.y + 14, 'Elle girildi')
    for i, (t, d, b) in enumerate([('Sonraki sulama', 'Cmt 5 Aralık · 2 günde bir', 'Sulama: bugün'), ('Sonraki gübreleme', 'Cum 4 Aralık · 14 günde bir', 'Gübre: 1 gün gecikti')]):
        y = s.y + 52 + i * 74
        c.rect(s.x + 18, y, w2 - 36, 64, PANEL, 'none', 16)
        c.icon(s.x + 32, y + 20, 24)
        c.text(s.x + 68, y + 28, t, 13, 700, INK)
        c.text(s.x + 68, y + 46, d, 12, 400, MUTED)
        if not s.mobile:
            c.badge(s.x + w2 - 190, y + 20, b)
    c.text(s.x + 18, s.y + 218, 'Sonraki tarih = son kayıt + aralık (İstanbul saati)', 11, 400, MUTED)
    c.button(s.x + w2 - 290, s.y + 236, 130, 'Suladım', True, 44)
    c.button(s.x + w2 - 150, s.y + 236, 132, 'Gübreledim', False, 44)
    c.end()
    hx, hy = (s.x, s.y + ch + 16) if s.mobile else (s.x + w2 + 24, s.y)
    c.group('Care history')
    c.card(hx, hy, w2, ch, 'Bakım geçmişi')
    for i in range(5):
        y = hy + 56 + i * 44
        c.rect(hx + 18, y, 32, 32, PANEL, 'none', 10)
        c.text(hx + 62, y + 21, ['Sulama', 'Gübreleme', 'Sulama', 'Sulama', 'Sulama'][i], 13, 600, INK)
        c.text(hx + w2 - 18, y + 21, ['3 Ara 22:28', '20 Kas 22:28', '1 Ara 10:05', '29 Kas 09:40', '27 Kas 08:15'][i], 12, 400, MUTED, 'end')
    c.end()
    s.y = (hy if s.mobile else s.y) + ch + 16
    c.group('Screening cases')
    c.card(s.x, s.y, s.w, 150, 'Tarama vakaları')
    c.button(s.x + s.w - 160, s.y + 14, 142, 'Yeni tarama', False, 40)
    for i in range(2):
        y = s.y + 64 + i * 40
        c.text(s.x + 18, y + 16, ['4 Ara 22:28', '1 Ara 18:02'][i], 13, 600, INK)
        bx = c.badge(s.x + s.w - (300 if not s.mobile else 260), y, 'Tarama kullanılamıyor' if not s.mobile else 'Kullanılamıyor')
        c.badge(bx, y, 'İncelendi')
    c.end()
    s.y += 166
    return s


def scan(device):
    s = Screen(device, 'Fotoğraf tarama', nav_active=4, tabs_active=3)
    c = s.c
    x0, w0 = (s.x, s.w) if s.mobile else (s.x + (s.w - 720) / 2, 720)
    c.text(x0, s.y + 14, '‹  Hastalık taraması', 13, 600, TEXT)
    s.y += 30
    s.y = c.page_title(x0, s.y, 'Yeni tarama', 'Aktif bitkilerinden birini seç ve tek bir yaprağın fotoğrafını yükle.', 52 if s.mobile else 200)
    card_index = len(c.items)
    x, w, y = x0 + 20, w0 - 40, s.y + 20
    y = c.input(x, y, w, 'Hangi bitki?', 'Cherry domates — Domates', select=True, hint='Arşivdeki bitkiler listede yer almaz.')
    c.group('Upload notice')
    bullets = ['Fotoğraf gizli saklanır; herkese açık bağlantı yok.', 'Konum (GPS) ve EXIF bilgileri silinir.', 'Sonuç ön taramadır, kesin tanı değildir.', 'Uzmanla yalnızca sen paylaşırsan paylaşılır.', 'Silince erişim hemen kapanır; kopya 24 saatte silinir.']
    maxc = int((w - 70) / 6.3)
    rows = [(i, line) for i, b in enumerate(bullets) for line in wrap(b, maxc)]
    nh = 48 + len(rows) * 18
    c.rect(x, y, w, nh, PANEL, LINE, 16)
    c.icon(x + 14, y + 14, 18)
    c.text(x + 42, y + 28, 'Yüklemeden önce bilmen gerekenler', 13, 700, INK)
    prev = None
    for k, (i, line) in enumerate(rows):
        if i != prev:
            c.circle(x + 48, y + 46 + k * 18, 2.5, TEXT)
            prev = i
        c.text(x + 58, y + 50 + k * 18, line, 12, 400, TEXT)
    c.end()
    y += nh + 12
    c.rect(x, y, w, 48, WHITE, LINE, 14)
    c.checkbox(x + 14, y + 14, 'Okudum, anladım.')
    y += 60
    c.rect(x, y, w, 44, WHITE, LINE, 14)
    c.text(x + 14, y + 27, '▸  İyi bir fotoğraf için ipuçları', 13, 600, INK)
    y += 56
    c.group('Photo drop area')
    c.rect(x, y, w, 250, WHITE, MUTED, 22, dash=True)
    c.image(x + w / 2 - 110, y + 20, 220, 150)
    c.button(x + w / 2 - 90, y + 184, 180, 'Galeriden seç', False, 40)
    c.text(x + w / 2, y + 240, 'JPEG veya PNG, en fazla 5 MiB · yeniden kodlanır', 11, 400, MUTED, 'middle')
    c.end()
    y += 266
    c.group('Upload progress')
    c.text(x, y + 12, 'Yükleniyor', 12, 700, INK)
    c.text(x + w, y + 12, '60%', 12, 700, INK, 'end')
    c.rect(x, y + 20, w, 10, FILL, 'none', 5)
    c.rect(x, y + 20, w * 0.6, 10, INK, 'none', 5)
    c.end()
    y += 44
    c.button(x, y, w, 'Gönder ve tara', True, 50)
    card_h = y + 50 + 20 - s.y
    card = Canvas(c.w, '')
    card.card(x0, s.y, w0, card_h)
    c.items[card_index:card_index] = card.items
    s.y += card_h + 16
    return s


def case_detail(device):
    s = Screen(device, 'Vaka detayı', nav_active=4, tabs_active=3)
    c = s.c
    c.text(s.x, s.y + 14, '‹  Hastalık taraması', 13, 600, TEXT)
    s.y += 30
    c.text(s.x, s.y + 28, 'Cherry domates · tarama', 26 if not s.mobile else 22, 800, INK)
    c.text(s.x, s.y + 52, 'Domates · 4 Ara 22:28', 13, 400, MUTED)
    c.badge(s.x, s.y + 62, 'Dış mekân')
    if s.mobile:
        s.y += 100
        c.button(s.x, s.y, 150, 'Vakayı sil', True, 44)
        s.y += 60
    else:
        c.button(s.x + s.w - 160, s.y + 40, 160, 'Vakayı sil', True, 44)
        s.y += 106
    pw = s.w if s.mobile else s.w * 0.4 - 12
    c.group('Private photo')
    c.image(s.x, s.y, pw, pw if s.mobile else pw, 26)
    c.text(s.x, s.y + pw + 22, 'Gizli fotoğraf · yalnızca sen (ve paylaşırsan uzman)', 11, 400, MUTED)
    c.end()
    rx, rw, ry = (s.x, s.w, s.y + pw + 44) if s.mobile else (s.x + pw + 24, s.w - pw - 24, s.y)
    c.group('Automated screening')
    c.card(rx, ry, rw, 210)
    c.text(rx + 20, ry + 32, 'OTOMATİK ÖN TARAMA', 12, 700, MUTED)
    c.badge(rx + 20, ry + 46, 'Tarama kullanılamıyor')
    c.text(rx + 20, ry + 102, 'Tarama şu anda kullanılamıyor', 18, 700, INK)
    c.lines(rx + 20, ry + 118, rw - 40, 3, 16)
    c.text(rx + 20, ry + 190, 'Kesin tanı değildir.', 12, 700, TEXT)
    c.end()
    ry += 226
    c.group('Expert review')
    c.card(rx, ry, rw, 260)
    c.text(rx + 20, ry + 32, 'UZMAN İNCELEMESİ', 12, 700, MUTED)
    c.badge(rx + rw - 120, ry + 16, 'İncelendi')
    c.rect(rx + 20, ry + 50, rw - 40, 64, PANEL, LINE, 14)
    c.text(rx + 34, ry + 74, 'Uzman görüşü istendi', 13, 700, INK)
    c.lines(rx + 34, ry + 86, rw - 120, 1, 14)
    c.rect(rx + 20, ry + 122, rw - 40, 76, FILL, LINE, 14)
    c.text(rx + 34, ry + 146, 'Uzman yanıtı · Dr. Elif Y. · 3 Ara', 13, 700, INK)
    c.lines(rx + 34, ry + 158, rw - 80, 2, 14)
    c.button(rx + 20, ry + 206, 170, 'Uzmana sor', False, 40)
    c.end()
    s.y = (ry + 276)
    c.group('Share dialog (opens on "Uzmana sor")')
    dw = s.w if s.mobile else 520
    dx = s.x if s.mobile else s.x + s.w - dw
    c.rect(dx, s.y, dw, 300, WHITE, INK, 22, sw=2)
    c.text(dx + 20, s.y + 34, 'Vakayı uzmanla paylaş', 17, 800, INK)
    c.lines(dx + 20, s.y + 50, dw - 40, 3, 14)
    c.input(dx + 20, s.y + 100, dw - 40, 'Uzmana notun (isteğe bağlı)', '')
    c.checkbox(dx + 20, s.y + 188, 'Uzmanla paylaşılmasına açık rıza veriyorum.')
    c.button(dx + dw - 330, s.y + 236, 140, 'Vazgeç', False, 44, False)
    c.button(dx + dw - 180, s.y + 236, 160, 'Paylaş ve gönder', True, 44)
    c.end()
    s.y += 316
    return s


def expert_queue(device):
    s = Screen(device, 'Uzman kuyruğu', nav_active=0, nav=EXPERT_NAV, tabs_active=0, tabs=['Kuyruk', 'Ayarlar'], user='Dr. Elif Y.', role='Ziraat uzmanı')
    c = s.c
    y0 = s.y
    s.y = c.page_title(s.x, s.y, 'Uzman kuyruğu', 'Açık rızayla paylaşılan vakalar. En eski istek en üstte.', 52 if s.mobile else 200)
    if s.mobile:
        c.button(s.x, s.y, 120, 'Yenile', False, 40)
        s.y += 54
    else:
        c.button(s.x + s.w - 120, y0 + 12, 120, 'Yenile', False, 40)
        s.y += 8
    s.y = c.notice(s.x, s.y, s.w, 'Yalnızca paylaşılan vakalar' if s.mobile else 'Yalnızca paylaşılan vakaları görürsün', 1)
    c.group('Queue list')
    for i, (sp, al, when, oc) in enumerate([('Fesleğen', '#AYSE', 'İstek: 4 Ara 02:28', 'Desteklenmeyen tür'), ('Lavanta', '#MERT', 'İstek: 4 Ara 17:28', 'Desteklenmeyen tür'), ('Domates', '#AYSE', 'İstek: 5 Ara 22:31', 'Tarama kullanılamıyor')]):
        h = 112 if s.mobile else 92
        y = s.y + i * (h + 12)
        c.card(s.x, y, s.w, h)
        c.rect(s.x + 16, y + 18, 48, 48, FILL, 'none', 14)
        c.text(s.x + 78, y + 34, f'{sp} · Sahip {al}', 15, 700, INK)
        c.text(s.x + 78, y + 54, when, 12, 400, MUTED)
        bx = c.badge(s.x + 78, y + 64, 'Dış mekân')
        c.badge(bx, y + 64, oc)
        c.add(f'<path d="M{s.x+s.w-30} {y+h/2-7} l7 7 l-7 7" fill="none" stroke="{TEXT}" stroke-width="2"/>')
    c.end()
    s.y += 3 * ((112 if s.mobile else 92) + 12)
    return s


def swap(device):
    s = Screen(device, 'Fide takası', nav_active=5, tabs_active=4)
    c = s.c
    y0 = s.y
    c.text(s.x, s.y + 26, 'Fide takası', 26, 800, INK)
    c.badge(s.x + 160, s.y + 6, 'Önizleme · FR-12')
    c.text(s.x, s.y + 50, 'Fazla fide, tohum ve çeliklerini parasız takas et.', 13, 400, MUTED)
    s.y += 66
    if s.mobile:
        c.button(s.x, s.y, 140, 'Yeni ilan', True, 44)
        s.y += 58
    else:
        c.button(s.x + s.w - 140, y0 + 12, 140, 'Yeni ilan', True, 44)
        s.y += 8
    s.y = c.notice(s.x, s.y, s.w, 'Güvenliğin için' if s.mobile else 'Güvenliğin için: adres veya telefon yazma, takas parasızdır', 1)
    c.segmented(s.x, s.y, ['Keşfet', 'İlanlarım', 'İsteklerim'])
    s.y += 56
    c.group('Filters')
    if s.mobile:
        s.y = c.input(s.x, s.y - 22, s.w, '', 'Tüm şehirler', select=True) - 8
        c.rect(s.x, s.y, s.w, 44, WHITE, LINE, 12)
        c.text(s.x + 44, s.y + 27, 'Tür veya başlık ara', 14, 400, MUTED)
        c.icon(s.x + 14, s.y + 12, 20)
        s.y += 60
    else:
        c.rect(s.x, s.y, 320, 44, WHITE, LINE, 12)
        c.text(s.x + 14, s.y + 27, 'İstanbul', 14, 400, TEXT)
        c.rect(s.x + 332, s.y, s.w - 332, 44, WHITE, LINE, 12)
        c.icon(s.x + 346, s.y + 12, 20)
        c.text(s.x + 376, s.y + 27, 'Tür veya başlık ara', 14, 400, MUTED)
        s.y += 60
    c.end()
    n = 1 if s.mobile else 3
    xs, w = cols(s, n, 16)
    c.group('Listing cards')
    for i, (t, m, k) in enumerate([('Lavanta fideleri (3 adet)', 'Lavanta · 3 adet', 'Fide'), ('3 fesleğen fidesi', 'Fesleğen · 1 adet', 'Fide'), ('Domates tohumu', 'Domates · 30 adet', 'Tohum')]):
        row, col = divmod(i, n)
        x, y = xs[col], s.y + row * 290
        c.card(x, y, w, 274)
        c.image(x, y, w, 150, 20)
        c.text(x + 16, y + 176, t, 15, 700, INK)
        c.text(x + 16, y + 196, m, 12, 400, MUTED)
        bx = c.badge(x + 16, y + 208, k)
        c.badge(bx, y + 208, 'İstanbul')
        c.text(x + 16, y + 260, 'Mert K. · 3 Ara', 11, 400, MUTED)
    c.end()
    s.y += ((3 + n - 1) // n) * 290
    return s


def settings(device):
    s = Screen(device, 'Ayarlar', nav_active=6, tabs_active=4)
    c = s.c
    x0, w0 = (s.x, s.w) if s.mobile else (s.x + (s.w - 760) / 2, 760)
    s.y = c.page_title(x0, s.y, 'Ayarlar') + 4

    def section(title, h):
        c.card(x0, s.y, w0, h)
        c.icon(x0 + 20, s.y + 20, 20)
        c.text(x0 + 50, s.y + 36, title, 17, 700, INK)
        return x0 + 20, s.y + 56, w0 - 40

    c.group('Language and appearance')
    x, y, w = section('Dil ve görünüm', 196)
    c.text(x, y + 14, 'Dil', 13, 600, INK)
    c.segmented(x, y + 22, ['Türkçe', 'English'])
    c.text(x, y + 88, 'Tema', 13, 600, INK)
    c.segmented(x, y + 96, ['Açık', 'Koyu'])
    c.end()
    s.y += 212
    c.group('City')
    x, y, w = section('Şehir', 170 if not s.mobile else 230)
    c.text(x, y + 14, 'Seçili şehir: İstanbul', 13, 400, TEXT)
    if s.mobile:
        c.rect(x, y + 28, w, 44, WHITE, LINE, 12)
        c.text(x + 14, y + 55, 'İstanbul', 14, 400, TEXT)
        c.button(x, y + 84, 130, 'Değiştir', True, 44)
        c.button(x + 142, y + 84, 160, 'Şehri kaldır', False, 44)
        c.text(x, y + 152, 'Cihaz konumu istenmez; yalnızca şehir.', 11, 400, MUTED)
        s.y += 246
    else:
        c.rect(x, y + 28, 300, 44, WHITE, LINE, 12)
        c.text(x + 14, y + 55, 'İstanbul', 14, 400, TEXT)
        c.button(x + 312, y + 28, 120, 'Değiştir', True, 44)
        c.button(x + 444, y + 28, 160, 'Şehri kaldır', False, 44)
        c.text(x, y + 96, 'Cihaz konumu istenmez; yalnızca şehir düzeyinde konum kullanılır.', 11, 400, MUTED)
        s.y += 186
    c.end()
    c.group('Account')
    x, y, w = section('Hesap', 190)
    c.text(x, y + 14, 'E-posta', 13, 600, INK)
    c.text(x, y + 34, 'demo1@leafguard.test · Bitki sahibi', 13, 400, TEXT)
    c.input(x, y + 46, w - 110, 'Görünen ad', 'Ayşe D.')
    c.button(x + w - 100, y + 68, 100, 'Kaydet', False, 44, False)
    c.end()
    s.y += 206
    c.group('Change password (not in requirements - ask group)')
    x, y, w = section('Şifre değiştir', 300)
    yy = c.input(x, y, w, 'Mevcut şifre', '', trailing=True)
    yy = c.input(x, yy, w, 'Yeni şifre', '', trailing=True)
    c.button(x, yy + 4, 180, 'Şifre değiştir', True, 44)
    c.end()
    s.y += 316
    c.group('Privacy and session')
    x, y, w = section('Gizlilik ve oturum', 130)
    c.text(x, y + 16, 'KVKK aydınlatma metni  ›', 14, 700, INK)
    c.button(x, y + 34, 140, 'Çıkış yap', False, 40)
    c.end()
    s.y += 146
    c.group('Delete account (not in requirements - ask group)')
    x, y, w = section('Hesabı sil', 130)
    c.lines(x, y + 4, w, 1, 14)
    c.button(x, y + 24, 150, 'Hesabı sil', True, 44)
    c.end()
    s.y += 146
    return s


SCREENS = [
    ('01-giris', lambda d: auth(d, False)),
    ('02-kayit', lambda d: auth(d, True)),
    ('03-ana-sayfa', dashboard),
    ('04-bitkilerim', plants),
    ('05-bitki-detayi', plant_detail),
    ('06-fotograf-tarama', scan),
    ('07-vaka-detayi', case_detail),
    ('08-uzman-kuyrugu', expert_queue),
    ('09-takas', swap),
    ('10-ayarlar', settings),
]

for name, fn in SCREENS:
    for device, suffix in (('mobile', 'mobil'), ('desktop', 'masaustu')):
        s = fn(device)
        s.finish(os.path.join(OUT, f'{name}-{suffix}.svg'))
print('ok', len(os.listdir(OUT)))
