"""Exercise the real static site in a local Chromium browser."""
import shutil
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

from playwright.sync_api import sync_playwright


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def check_ink(page, diagram, expected=True):
    # Inspect the transparent chalk layer, independently of the saved points.
    page.wait_for_function("""([id, expected]) => {
      const p = places[id], k = zoom();
      const x = Math.round((width/2 + (p.x-camera.x)*k)*dpr);
      const y = Math.round((height/2 + (p.y-camera.y)*k)*dpr);
      const pixels = inkPen.getImageData(x-3, y-3, 7, 7).data;
      return pixels.some((v,i) => i%4 === 3 && v > 0) === expected;
    }""", arg=[diagram, expected])


def rotate(page, width, height):
    page.set_viewport_size(dict(width=width, height=height))
    page.wait_for_function('w => width === w', arg=width)


def annotations(page):
    page.keyboard.press('d')
    for diagram in ('torus', 'quiver'):
        x, y = page.evaluate("""id => [
          width/2+(places[id].x-camera.x)*zoom(),
          height/2+(places[id].y-camera.y)*zoom()]""", diagram)
        page.mouse.click(x, y)
        check_ink(page, diagram)
    page.keyboard.press('Control+z')
    rotate(page, 844, 390)
    check_ink(page, 'torus')
    check_ink(page, 'quiver', False)
    page.keyboard.press('Control+Shift+z')
    check_ink(page, 'quiver')
    page.reload()
    check_ink(page, 'quiver')
    rotate(page, 390, 844)
    check_ink(page, 'torus')
    check_ink(page, 'quiver')
    print('Rotation, undo, redo and reload passed', flush=True)


def navigation(page):
    page.click('#map')
    destinations = page.locator('.place').evaluate_all('els => els.map(e => e.dataset.stop)')
    assert len(set(destinations)) == 12
    page.keyboard.press('Escape')
    for key in destinations:
        page.click('#map')
        page.click(f'.place[data-stop="{key}"]')
        if key == 'mckay':
            assert page.locator('#ade').is_visible()
        elif key in ('cities', 'forbidden'):
            assert page.evaluate('id => camera.x === places[id].x', key)
        else:
            assert page.evaluate('active') == key
        page.keyboard.press('Escape')
    for lang in ('fr', 'en'):
        page.click(f'[data-language="{lang}"]')
        page.reload()
        assert page.locator('html').get_attribute('lang') == lang
        cv = page.locator('[data-cv]').get_attribute('href')
        assert cv.endswith(f'-{lang.upper()}.pdf')
        assert page.request.get(page.url + cv).body().startswith(b'%PDF')
        page.click('#map')
        page.click('.place[data-stop="paths"]')
        assert 'Beilinson' in page.inner_text('#lab-name')
        intro = page.inner_text('#paths-note')
        assert ('neuf' if lang == 'fr' else 'nine') in intro
        for i in (0, 4, 1, 3, 2, 4, 5, 0, 1):
            page.click(f'[data-path="{i}"]')
        assert '3 / 3' in page.inner_text('#result')
        assert 'x², xy, xz, y², yz, z²' in page.inner_text('#paths-note')
        page.click('[data-do=clear]')
        assert page.inner_text('#paths-note') == intro
        page.keyboard.press('Escape')
    print('Map, languages, CV links and Beilinson puzzle passed', page.viewport_size, flush=True)


with ThreadingHTTPServer(('127.0.0.1', 0), QuietHandler) as server, sync_playwright() as pw:
    threading.Thread(target=server.serve_forever, daemon=True).start()
    browser = pw.chromium.launch(executable_path=shutil.which('google-chrome') or shutil.which('chromium'))
    errors = []
    for w, h in [(390, 844), (1280, 800)]:
        page = browser.new_page(viewport=dict(width=w, height=h), has_touch=w < 800, reduced_motion='reduce')
        page.set_default_timeout(15000)
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('response', lambda r: errors.append(r.url) if r.status >= 400 else None)
        page.goto(f'http://127.0.0.1:{server.server_port}/')
        if w == 390:
            annotations(page)
        navigation(page)
        page.close()
    browser.close()
    server.shutdown()
    assert not errors, errors
