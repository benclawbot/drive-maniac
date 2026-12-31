#!/usr/bin/env python3
"""Verify same HDR color/depth framebuffer format used by the game."""
from pathlib import Path
import ctypes as C, json
ROOT=Path(__file__).resolve().parents[1]
exec((ROOT/'tools/validate_circuit_gl.py').read_text().split('programs=json.loads')[0])
for n,r,a in [('glGetInternalformativ',None,[U,U,U,I,C.POINTER(I)]),('glGenFramebuffers',None,[I,C.POINTER(U)]),('glBindFramebuffer',None,[U,U]),('glCheckFramebufferStatus',U,[U]),('glGenRenderbuffers',None,[I,C.POINTER(U)]),('glBindRenderbuffer',None,[U,U]),('glRenderbufferStorageMultisample',None,[U,I,U,I,I]),('glFramebufferRenderbuffer',None,[U,U,U,U]),('glGetRenderbufferParameteriv',None,[U,U,C.POINTER(I)])]:bind(G,n,r,a)
def counts(fmt):
 n=I();G.glGetInternalformativ(0x8d41,fmt,0x9380,1,C.byref(n))
 q=(I*n.value)();G.glGetInternalformativ(0x8d41,fmt,0x80a9,n.value,q);return list(q)
color=counts(0x881a);depth=counts(0x81a6);legal=sorted(set(color)&set(depth));result=[]
for requested in [2,4]:
 got=max([0]+[n for n in legal if n<=requested])
 if not got:result.append({'requested':requested,'supported':0,'fallback':True});continue
 G.glGenFramebuffers(1,C.byref(fbo:=U()));G.glBindFramebuffer(0x8d40,fbo)
 actual=[]
 for fmt,att in [(0x881a,0x8ce0),(0x81a6,0x8d00)]:
  G.glGenRenderbuffers(1,C.byref(rb:=U()));G.glBindRenderbuffer(0x8d41,rb);G.glRenderbufferStorageMultisample(0x8d41,got,fmt,960,540)
  G.glFramebufferRenderbuffer(0x8d40,att,0x8d41,rb);n=I();G.glGetRenderbufferParameteriv(0x8d41,0x8cab,C.byref(n));actual.append(n.value)
 assert G.glCheckFramebufferStatus(0x8d40)==0x8cd5
 assert G.glGetError()==0
 result.append({'requested':requested,'supported':got,'actualColorDepth':actual,'fboComplete':True})
print(json.dumps({'HDR_RGBA16F':color,'DEPTH_COMPONENT24':depth,'tests':result},indent=2))
