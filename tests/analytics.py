"""Integration tests. Fixed loopback origin and disposable Compose DB only."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import time
from playwright.sync_api import sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from scripts.release import security_headers

URL = 'http://localhost:8090'
SHOTS = Path(os.environ.get('REVIEW_DIR', '/tmp/blackboard-review'))
SHOTS.mkdir(parents=True, exist_ok=True)


def sql(statement):
    return subprocess.check_output([
        'docker','compose','exec','-T','db','mariadb','-udemo','-plocal-only',
        'blackboard_demo','-BN','-e',statement
    ],text=True).strip()


def post(ctx, action, status=200, origin=URL, **args):
    response = ctx.request.post(URL+'/insights.php', data=dict(action=action, **args),
                                headers={'Origin':origin,'X-Board':'1','Content-Type':'application/json'})
    assert response.status == status, (action,response.status,status)
    assert 'no-store' in response.headers['cache-control']
    return response.json()


def cookies(ctx):
    return {c['name'].split('-')[-1]:c for c in ctx.cookies()}


def shot(p,name):
    p.wait_for_timeout(450)
    p.screenshot(path=SHOTS/(name+'.png'), full_page=True)


def identity(b):
    ctx = b.new_context()
    assert ctx.request.get(URL+'/insights.php').status==405
    post(ctx,'report',401)
    post(ctx,'login',401,key='wrong')
    post(ctx,'enroll',403,origin='https://example.invalid',consent=1)
    post(ctx,'enroll',422,consent=0)
    post(ctx,'inspect',410)
    post(ctx,'resume',410)
    assert not cookies(ctx)
    post(ctx,'enroll',consent=1)
    body=dict(events=[{'kind':'page','section':'board'}],source='direct',browser='Chrome',device='Desktop',os='Linux')
    post(ctx,'track',422,**body,url='private')
    post(ctx,'track',422,**{**body,'source':'https://example.invalid/sensitive'})
    post(ctx,'track',**body)
    v=post(ctx,'inspect')
    alias=v['visitor']['alias']
    stranger=b.new_context()
    post(stranger,'inspect',410)
    post(stranger,'journey',401,alias=alias)
    post(stranger,'erase',410)
    post(stranger,'enroll',consent=1)
    post(stranger,'inspect',422,alias=alias)
    post(stranger,'erase',422,alias=alias)
    assert post(stranger,'inspect')['visitor']['alias']!=alias
    post(stranger,'erase')
    stranger.close()
    post(ctx,'report',401)
    post(ctx,'journey',401,alias=alias)
    post(ctx,'logout',401)
    assert 'token_hash' not in json.dumps(v)
    owner=b.new_context()
    post(owner,'login',key='chalk')
    owner_cookie=cookies(owner)['owner']
    assert owner_cookie['httpOnly'] and owner_cookie['sameSite']=='Strict'
    assert abs(owner_cookie['expires']-time.time()-3600)<10
    import hashlib
    digest=hashlib.sha256(owner_cookie['value'].encode()).hexdigest()
    sql(f"UPDATE owner_access SET expires=UNIX_TIMESTAMP()-1 WHERE token_hash='{digest}'")
    post(owner,'journey',401,alias=alias)
    post(owner,'report',401)
    owner.close()
    old=cookies(ctx)
    assert old.keys()=={'visitor','session'}
    for k,ttl in [('visitor',90*86400),('session',1800)]:
        assert old[k]['httpOnly'] and old[k]['sameSite']=='Strict'
        assert abs(old[k]['expires']-time.time()-ttl)<10
    time.sleep(1.1)
    post(ctx,'track',**body)
    new=cookies(ctx)
    assert old['visitor']==new['visitor']
    assert old['session']['value']==new['session']['value']
    assert old['session']['expires']<new['session']['expires']
    # Leave the client cookie in place to test the independent server timeout.
    sql(f"UPDATE sessions SET last_seen=UNIX_TIMESTAMP()-1801 WHERE visitor_id=(SELECT id FROM visitors WHERE alias='{alias}')")
    post(ctx,'track',**body)
    assert cookies(ctx)['session']['value']!=old['session']['value']
    ctx.clear_cookies(name='local-lpt-session')
    post(ctx,'track',**body)
    assert post(ctx,'inspect')['visitor']['alias']==alias
    assert sql(f"SELECT COUNT(*) FROM sessions JOIN visitors ON visitor_id=visitors.id WHERE alias='{alias}'")=='3'
    ctx.clear_cookies(name='local-lpt-visitor')
    post(ctx,'track',410,**body)
    assert 'visitor' not in cookies(ctx)
    post(ctx,'resume',410)
    post(ctx,'enroll',consent=1)
    assert post(ctx,'inspect')['visitor']['alias']!=alias
    post(ctx,'erase')
    sql(f"UPDATE visitors SET expires=UNIX_TIMESTAMP()-1 WHERE alias='{alias}'")
    subprocess.run(['docker','compose','exec','-T','web','php','/app/analytics/preview/prune-demo.php'],check=True)
    assert sql(f"SELECT COUNT(*) FROM visitors WHERE alias='{alias}'")=='0'
    ctx.close()
    print('Cookie lifetimes, server timeout, revocation, reset and retention passed',flush=True)


def public_site(b):
    ctx=b.new_context(viewport=dict(width=1370,height=860),reduced_motion='reduce')
    p=ctx.new_page()
    p.set_default_timeout(15000)
    requests=[]
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('request',lambda r:requests.append(r.post_data) if 'insights.php' in r.url else None)
    p.goto(URL+'/?secret=not-for-analytics#example',referer='https://github.com/example/private?q=secret')
    p.click('#map');p.keyboard.press('Escape')
    p.click('#remember');shot(p,'01-memory')
    p.locator('#memory summary').click()
    assert not requests and not cookies(ctx)
    assert not p.locator('#memory input[type=range]').count()
    p.click('#optOut');p.reload();p.wait_for_timeout(300)
    assert not requests and not cookies(ctx)
    p.click('#remember');p.click('#optIn')
    p.wait_for_selector('#myTrail div')
    original=post(ctx,'inspect')['visitor']['alias']
    assert 'Session until' in p.locator('#myTrail').inner_text()
    p.click('#memClose')
    p.click('#map')
    p.click('[data-stop=torus]')
    p.click('[data-do=hopf]')
    p.wait_for_timeout(1400)
    p.keyboard.press('Escape')
    p.mouse.move(610,400)
    for _ in range(10):
        p.mouse.wheel(0,5)
    p.wait_for_timeout(950)
    p.click('#remember')
    p.wait_for_selector('#myTrail div')
    result=post(ctx,'inspect')
    events=result['events']
    assert not any(e['element']=='parameter' or e['kind']=='pan' for e in events)
    assert any(e['section']=='torus' and e['element']=='hopf' for e in events)
    assert any(e['section']=='torus' and e['seconds']>0 for e in events)
    assert sum(e['kind']=='zoom' for e in events)==1
    assert all(e['source']=='github.com' for e in events)
    assert 'secret' not in json.dumps(requests)
    assert 'private' not in json.dumps(requests)
    p.reload()
    p.wait_for_function("document.querySelector('#remember').classList.contains('remembering')")
    assert post(ctx,'inspect')['visitor']['alias']==original
    p.click('#remember');p.wait_for_selector('#myTrail div')
    owner=b.new_context()
    post(owner,'login',key='chalk')
    assert post(owner,'journey',alias=original)=={k:v for k,v in post(ctx,'inspect').items() if k!='session_expires'}
    # A failed withdrawal must stop collection even if the server is unreachable.
    p.route('**/insights.php',lambda route:route.abort())
    p.click('#forgetMe')
    p.wait_for_function("document.querySelector('#memNote').innerText.includes('pending')")
    assert p.evaluate("localStorage.getItem('lpt.analytics-v1')")=='"erase"'
    assert not p.evaluate('!!window.boardStats')
    p.unroute('**/insights.php')
    p.reload()
    p.wait_for_function("localStorage.getItem('lpt.analytics-v1') === JSON.stringify('off')")
    post(owner,'journey',404,alias=original)
    owner.close()
    p.click('#remember')
    p.wait_for_selector('#optIn')
    assert not cookies(ctx)
    assert sql(f"SELECT COUNT(*) FROM visitors WHERE alias='{original}'")=='0'
    assert sql('SELECT COUNT(*) FROM events e LEFT JOIN sessions s ON e.session_id=s.id WHERE s.id IS NULL')=='0'
    assert sql('SELECT COUNT(*) FROM sessions s LEFT JOIN visitors v ON s.visitor_id=v.id WHERE v.id IS NULL')=='0'
    p.route('**/insights.php', lambda route:route.abort())
    p.click('#optIn')
    p.wait_for_function("document.querySelector('#memNote').innerText.includes('off')")
    p.click('#memClose')
    p.click('#map');p.click('[data-stop=quiver]');p.click('[data-do=reveal]')
    assert not errors, errors
    p.unroute('**/insights.php')
    p.keyboard.press('Escape')
    p.click('#remember');p.click('#optIn');p.wait_for_selector('#myTrail div')
    ctx.clear_cookies(name='local-lpt-visitor')
    requests.clear()
    p.reload()
    p.wait_for_function("localStorage.getItem('lpt.analytics-v1') === JSON.stringify('off')")
    assert [json.loads(r)['action'] for r in requests]==['resume']
    ctx.close()
    print('Opt-in, meaningful events, reload, erase, backend outage passed',flush=True)


def withdrawal_storage_failure(b):
    ctx=b.new_context()
    p=ctx.new_page()
    p.goto(URL)
    p.click('#remember'); p.click('#optIn'); p.wait_for_selector('#myTrail div')
    p.evaluate("() => { Storage.prototype.setItem = () => {throw new DOMException('full','QuotaExceededError')}; }")
    p.route('**/insights.php', lambda route:route.abort())
    p.click('#forgetMe')
    p.wait_for_function("document.querySelector('#memNote').innerText.includes('Could not save')")
    assert p.evaluate("localStorage.getItem('lpt.analytics-v1')") is None
    p.unroute('**/insights.php')
    p.reload()
    assert not p.evaluate('!!window.boardStats')
    p.click('#remember'); p.click('#memory summary'); p.click('#erasePrevious')
    p.wait_for_function("document.querySelector('#memNote').innerText.includes('erased')")
    assert not cookies(ctx)
    ctx.close()


def storage_eviction(b):
    # Simulate script storage disappearing independently of HTTP cookies.
    for pending in (False, True):
        ctx=b.new_context()
        p=ctx.new_page()
        p.goto(URL)
        p.click('#remember'); p.click('#optIn'); p.wait_for_selector('#myTrail div')
        if pending:
            p.route('**/insights.php', lambda r:r.abort())
            p.click('#forgetMe')
            p.wait_for_function("document.querySelector('#memNote').innerText.includes('pending')")
            p.unroute('**/insights.php')
        before=cookies(ctx)['visitor']['value']
        requests=[]
        p.on('request',lambda r:requests.append(r.url) if 'insights.php' in r.url else None)
        if not pending:
            p.click('#memClose')
            p.evaluate("""localStorage.clear(); boardStats.control('draw');
                window.dispatchEvent(new Event('blur'))""")
            assert not p.evaluate('!!window.boardStats')
            assert p.evaluate("localStorage.getItem('lpt.analytics-v1')") is None
        else:
            p.evaluate('localStorage.clear()')
        p.reload()
        p.click('#map'); p.keyboard.press('Escape')
        p.click('#remember'); p.click('#memory summary')
        assert p.is_visible('#optIn') and not p.evaluate('!!window.boardStats')
        assert cookies(ctx)['visitor']['value']==before and not requests
        p.click('#erasePrevious')
        p.wait_for_function("document.querySelector('#memNote').innerText.includes('erased')")
        assert not cookies(ctx)
        ctx.close()
    print('Missing consent and pending deletion preferences stay private',flush=True)


def slow_exit(b):
    for withdraw in (False, True):
        ctx=b.new_context()
        post(ctx,'enroll',consent=1)
        p=ctx.new_page()
        p.add_init_script("""localStorage.setItem('lpt.analytics-v1', JSON.stringify('yes'));
          const originalFetch = window.fetch;
          window.batches = [];
          window.fetch = async (url, options) => {
            if (url === '/insights.php' && JSON.parse(options.body).action === 'track') {
              batches.push(options.keepalive);
              if (batches.length === 1) await new Promise(resolve => window.releaseTrack = resolve);
            }
            return originalFetch(url, options);
          };""")
        p.goto(URL)
        p.wait_for_function('!!window.releaseTrack')
        p.evaluate("""boardStats.control('draw');
            window.dispatchEvent(new Event('blur'));
            window.dispatchEvent(new Event('pagehide'));""")
        assert p.evaluate('batches')==[True]
        if withdraw:
            p.click('#remember'); p.click('#forgetMe')
            p.wait_for_function("document.querySelector('#memNote').innerText.includes('erased')")
            with p.expect_response(lambda r:r.url.endswith('/insights.php')) as resp:
                p.evaluate('releaseTrack()')
            assert resp.value.status==410
            assert not p.evaluate('!!window.boardStats') and not cookies(ctx)
            assert p.evaluate('batches')==[True]
        else:
            with p.expect_response(lambda r:r.url.endswith('/insights.php') and
                                   r.request.post_data_json['events'][0]['element']=='draw') as resp:
                p.evaluate('releaseTrack()')
            assert resp.value.status==200
            assert p.evaluate('batches')==[True,True]
            history=post(ctx,'inspect')
            assert sum(e['element']=='draw' for e in history['events'])==1
            alias=history['visitor']['alias']
            assert sql(f"SELECT COUNT(*) FROM sessions JOIN visitors ON visitor_id=visitors.id WHERE alias='{alias}'")=='1'
            post(ctx,'erase')
        ctx.close()
    print('Delayed first session, repeated pause and withdrawal passed',flush=True)


def dashboard(b):
    ctx=b.new_context(viewport=dict(width=1350,height=920))
    p=ctx.new_page()
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    # The demo PHP server has no .htaccess. Apply the release policies to both documents.
    def document(route):
        name=route.request.url.split('/')[-1].split('#')[0]
        response=route.fetch()
        route.fulfill(response=response,headers={**response.headers,**security_headers(name)})
    ctx.route(URL+'/*.html',document)
    ctx.add_init_script("addEventListener('securitypolicyviolation', e => console.error('CSP:' + e.effectiveDirective))")
    ctx.on('console',lambda m:errors.append(m.text[:160]) if m.text.startswith('CSP:') else None)
    p.goto(URL+'/observatory.html')
    p.wait_for_selector('#error:not(:empty)')
    p.fill('#key','chalk');p.click('#login button')
    p.wait_for_selector('.chart circle')
    assert p.is_visible('#demo')
    shot(p,'02-overview')
    p.select_option('#days','7')
    p.wait_for_selector('[data-period="7"]')
    p.select_option('#days','90')
    p.wait_for_selector('[data-period="90"]')
    p.click('[data-tab=exploration]')
    p.locator('#mapInfo').filter(has_text='seconds').wait_for()
    p.frame_locator('#atlas iframe').locator('#board').wait_for()
    p.wait_for_function("!!document.querySelector('#atlas iframe').contentWindow.atlas")
    shot(p,'03-atlas')
    p.select_option('#layer','clicks')
    p.select_option('#jump','quiver')
    p.click('#fit')
    p.click('[data-tab=retention]')
    p.wait_for_selector('.heat button')
    shot(p,'04-retention')
    p.click('[data-tab=journeys]')
    p.locator('#people button').first.click()
    p.wait_for_selector('.event')
    shot(p,'05-journey')
    p.keyboard.press('Escape')
    sibling=ctx.new_page()
    sibling.goto(URL+'/observatory.html')
    sibling.wait_for_selector('.chart circle')
    with p.expect_response(lambda r:r.url.endswith('/insights.php') and r.request.post_data_json['action']=='logout') as response:
        p.click('#logout')
    assert response.value.status==200
    sibling.wait_for_selector('#key')
    assert sibling.locator('#report').inner_html()==''
    sibling.close()
    p.wait_for_selector('#key')
    post(ctx,'report',401)
    assert not errors,errors
    ctx.close()
    print('Private dashboard, dates, atlas, retention, journey and logout passed',flush=True)


with sync_playwright() as playwright:
    browser=playwright.chromium.launch(executable_path=shutil.which('google-chrome') or shutil.which('chromium'))
    identity(browser)
    public_site(browser)
    withdrawal_storage_failure(browser)
    storage_eviction(browser)
    slow_exit(browser)
    dashboard(browser)
    browser.close()
