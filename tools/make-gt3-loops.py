"""Reproducible phase-stabilized loops from Edvvc's real GT3 acceleration.
All derived waves remain CC BY-SA 3.0, separately from game code.
Input is the original, explicitly licensed recording, not scraped music.
"""
import json,subprocess,hashlib
from pathlib import Path
import numpy as np
from scipy.signal import butter,sosfiltfilt,find_peaks
from scipy.io import wavfile
from scipy.integrate import cumulative_trapezoid
root=Path(__file__).resolve().parents[1]
out=root/'assets/audio/gt3'
source=out/'source-porsche-997-gt3-rs.ogg'
assert hashlib.sha1(source.read_bytes()).hexdigest()=='eabed9acf8ce1c65c70ce75a74b8c1b5157673f0'
sr=44100
raw=subprocess.check_output(['ffmpeg','-v','error','-i',str(source),'-ac','1','-ar',str(sr),'-f','f32le','-'])
x=np.frombuffer(raw,dtype='<f4').astype(np.float64)
x=sosfiltfilt(butter(3,[45,9000],fs=sr,btype='bandpass',output='sos'),x)
# Approximate firing-frequency anchors read from the actual signal. Refine using
# parabolic Fourier peak interpolation, then phase-normalize each short passage.
spec=[
 ('low',.455,.94,150,[(.455,80),(.55,106),(.65,143),(.75,186),(.85,229),(.94,270)]),
 ('mid',1.63,2.37,300,[(1.63,327),(1.75,343),(1.85,355),(1.95,367),(2.05,373),(2.15,371),(2.25,361),(2.37,349)]),
 ('high',2.70,3.45,350,[(2.70,308),(2.75,306),(2.85,328),(2.95,342),(3.05,357),(3.15,367),(3.25,378),(3.35,390),(3.45,396)])
]
report=[]
for name,start,end,base,anchors in spec:
 t=np.arange(start,end+.001,.012)
 expected=np.interp(t,[a[0] for a in anchors],[a[1] for a in anchors])
 peaks=[]
 for center,hint in zip(t,expected):
  win=int(sr*.035);i=round(center*sr);segment=x[i-win:i+win]
  mag=np.abs(np.fft.rfft(segment*np.hanning(len(segment)),32768))
  f=np.fft.rfftfreq(32768,1/sr);band=np.where((f>hint*.82)&(f<hint*1.18))[0]
  k=band[np.argmax(mag[band])]
  a,b,c=np.log(np.maximum(1e-12,mag[k-1:k+2]));delta=np.clip(.5*(a-c)/(a-2*b+c+1e-12),-.5,.5)
  peaks.append((k+delta)*sr/32768)
 # Interpolating the measured phase removes the run-up, allowing the engine
 # sound's actual timbre to follow game RPM instead of replaying a pass-by.
 samples=np.arange(round(start*sr),round(end*sr))
 hz=np.interp(samples/sr,t,peaks)
 phase=cumulative_trapezoid(hz,dx=1/sr,initial=0)
 cycle=int(sr/base)
 cycles=int(phase[-1])-2
 assert cycles>18 and cycle*base==sr
 u=np.arange(cycles*cycle)*base/sr
 y=np.interp(u,phase,x[samples])
 # A cycle-aligned crossfade uses both real capture endpoints; it doesn't
 # splice an audible acceleration into every loop or generate a synthetic tone.
 w=cycle*8
 head=y[:w];tail=y[-w:]
 fade=.5-.5*np.cos(np.linspace(0,np.pi,w))
 y=np.concatenate((tail*(1-fade)+head*fade,y[w:-w]))
 y-=np.mean(y)
 y*=min(.19/(np.sqrt(np.mean(y*y))+1e-9),.86/(np.max(np.abs(y))+1e-9))
 pcm=np.round(y*32767).astype(np.int16)
 dest=out/f'gt3-{name}.wav';wavfile.write(dest,sr,pcm)
 report.append({'file':dest.name,'source_interval_s':[start,end],'nominal_hz':base,'nominal_rpm':base*20,'frames':len(pcm),'seconds':len(pcm)/sr,'rms':float(np.sqrt(np.mean(y*y))),'join_delta':float(abs(y[-1]-y[0])),'sha256':hashlib.sha256(dest.read_bytes()).hexdigest()})
print(json.dumps(report,indent=2))
(out/'loops.json').write_text(json.dumps(report,indent=2)+'\n')
