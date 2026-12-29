"""Render the game's synthesised audio offline, driven by a real simulated race.

Build, serve dist/ on --url, then: python tools/render-audio-demo.py out_dir
Writes race.wav (countdown, racing, jump, final-lap layer, finish) and menu.wav.
"""
import base64, os, sys
from playwright.sync_api import sync_playwright

URL = os.environ.get('GAME_URL', 'http://127.0.0.1:8769/')
JS = """async ({mode, seconds, weather}) => {
 const {makeAudio} = await import('/race-audio.js');
 const R = await import('/race-engine.js');
 const {prepareHeroRoute} = await import('/hero-route.js');
 const ctx = new OfflineAudioContext(2, Math.ceil(44100 * seconds), 44100);
 const audio = makeAudio({context: ctx});
 const track = prepareHeroRoute(await (await fetch('/assets/hero/hero-route.json')).json());
 track.stuntGap = true;
 const race = R.createRace(track, {count: 5, difficulty: 'hard'});
 const meta = await (await fetch('/assets/runtime/hero-scene.json')).json();
 audio.setWaterfall(meta.waterfall_paths);
 const step = 1 / 30; let k = 0, countdown = 3, beep = 0, finished = false, lapCued = false;
 audio.unlock(); if (mode === 'race') audio.start(true); audio.tick();
 const drive = () => {
  const t = ++k * step;
  if (mode === 'race') {
   let throttle = 1;
   if (countdown > 0) {
    throttle = (t % 1) < .35 ? 1 : 0; countdown -= step;
    const n = countdown > 0 ? Math.ceil(countdown) : -1;
    if (n !== beep) { beep = n; audio.countdown(Math.max(0, n)); }
   } else for (let i = 0; i < 2; i++) { R.stepRace(race, {}, 1 / 60, {autopilot: true}); for (const e of race.events) audio.event(e, 0, 5); }
   const c = race.cars[0];
   if (!lapCued && t > seconds - 16) { lapCued = true; audio.event({kind: 'lap', id: 0, lap: 4}, 0, 5); }
   if (!finished && t > seconds - 4) { finished = true; audio.finish(1); }
   if (!finished) audio.update(c, {throttle}, weather, {dt: step, cars: race.cars, playerIndex: 0, right: {x: 1, z: 0}, countdown, halfWidth: track.width / 2});
  }
  audio.tick();
 };
 const n = Math.floor(seconds / step);
 for (let i = 1; i < n; i++) ctx.suspend(i * step).then(() => { drive(); ctx.resume(); });
 const buf = await ctx.startRendering();
 const L = buf.getChannelData(0), Rr = buf.getChannelData(1), pcm = new Int16Array(L.length * 2);
 for (let i = 0; i < L.length; i++) { pcm[2*i] = Math.max(-1, Math.min(1, L[i])) * 32767; pcm[2*i+1] = Math.max(-1, Math.min(1, Rr[i])) * 32767; }
 let s = ''; const u = new Uint8Array(pcm.buffer);
 for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768));
 return btoa(s);
}"""

def main(out):
    import wave
    os.makedirs(out, exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or None, args=['--no-sandbox'])
        page = browser.new_page()
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(URL + 'manifest.webmanifest')
        for name, mode, seconds, weather in [('race', 'race', 48, 'sun'), ('menu', 'menu', 30, 'sun')]:
            data = base64.b64decode(page.evaluate(JS, dict(mode=mode, seconds=seconds, weather=weather)))
            with wave.open(f'{out}/{name}.wav', 'wb') as w:
                w.setnchannels(2); w.setsampwidth(2); w.setframerate(44100); w.writeframes(data)
            print(name, len(data))
        assert not errors, errors
        browser.close()

if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else 'audio-demo')
