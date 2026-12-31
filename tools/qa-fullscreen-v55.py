"""Real Chromium Fullscreen API regression through the public entry document.
Disable WebGL in this UX run to make it independent of the host GPU.
"""
import os
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH','/usr/bin/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--disable-webgl'])
    page=browser.new_page(viewport={'width':1280,'height':800})
    errors=[]
    page.on('pageerror',lambda exc:errors.append(str(exc)))
    page.goto(os.getenv('DRIVE_MANIAC_URL','http://127.0.0.1:4189/'),wait_until='domcontentloaded')
    frame=page.frame_locator('#raceFrame')
    frame.locator('body[data-ready=true]').wait_for(timeout=120000)
    def full(expected=True):
        page.wait_for_function(f'Boolean(document.fullscreenElement)==={str(expected).lower()}',timeout=15000)
        if expected: assert page.evaluate('document.fullscreenElement===document.documentElement')
    def click(selector):
        frame.locator(selector).click(timeout=30000)
    def menu():
        frame.locator('#menu').wait_for(state='visible',timeout=30000)
    def racing():
        frame.locator('#menu').wait_for(state='hidden',timeout=60000)
        frame.locator('#menuButton').wait_for(state='visible',timeout=60000)
    # User gesture from inside frame enters FULLSCREEN ON PARENT.
    click('#battleMode');full()
    page.evaluate('window.fullscreenRegressionSentinel=55')
    click('#timeTrialMode');full()
    click('#classicMode');full()
    click('#start');racing();full()
    page.wait_for_function('window.__driveManiac?.race.time>0.1',timeout=30000)
    click('#menuButton');menu();full()
    click('#start');racing();full()
    click('#menuButton');menu();full()
    # Moving between tracks replaces only the race frame, never the fullscreen document.
    circuit=frame.locator('#circuit')
    selected=circuit.evaluate("(e)=>Array.from(e.options).find(o=>o.value!==e.value).value")
    circuit.select_option(selected)
    click('#start')
    page.wait_for_function(f'window.__driveManiac?.circuit.id==={selected!r}',timeout=120000)
    racing();full()
    assert page.evaluate('window.fullscreenRegressionSentinel===55')
    assert page.evaluate("new URL(location.href).searchParams.get('track')") == selected
    click('#menuButton');menu();full()
    click('#full');full(False)
    click('#battleMode');full(False)
    click('#start');racing();full(False)
    click('#fullRace');full()
    click('#menuButton');menu();full()
    # The native browser can still exit fullscreen; only an explicit toggle exits from the game.
    assert not errors,errors
    print('PASS: real native fullscreen through modes, start, pause, resume, track navigation, explicit exit, re-entry')
    browser.close()
