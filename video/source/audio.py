import numpy as np, subprocess, json
SR=48000; DUR=100.5; N=int(SR*DUR)
L=np.zeros(N); Rr=np.zeros(N)
rng=np.random.default_rng(3)
def T(n): return np.arange(n)/SR
def add(sig,t0,gain=1.0,pan=0.0):
    i=int(t0*SR); n=min(len(sig),N-i)
    if n<=0: return
    L[i:i+n]+=sig[:n]*gain*np.sqrt(0.5*(1-pan)); Rr[i:i+n]+=sig[:n]*gain*np.sqrt(0.5*(1+pan))
def env(n,a,d):
    t=T(n); e=np.minimum(1,t/max(a,1e-4))*np.exp(-np.maximum(0,t-a)/d); return e
def lowpass(x,a):  # one-pole
    y=np.empty_like(x); s=0.0
    from scipy.signal import lfilter
    return lfilter([a],[1,-(1-a)],x)
try:
    import scipy
except ImportError:
    subprocess.run(['pip','install','-q','scipy']); import scipy
from scipy.signal import lfilter, butter, sosfilt
def bp(x,lo,hi,o=4): return sosfilt(butter(o,[lo,hi],btype='band',fs=SR,output='sos'),x)
def lp(x,f,o=4): return sosfilt(butter(o,f,btype='low',fs=SR,output='sos'),x)
def hp(x,f,o=2): return sosfilt(butter(o,f,btype='high',fs=SR,output='sos'),x)

# --- drone bed with section levels
t=T(N)
lvl=np.interp(t,[0,9,16,23,26,30,30.4,32,42,49,57,66,73,79.6,83.8,85,90,90.4,96,100.5],
               [.35,.4,.5,.6,.9,1.0,0,0.55,.6,.7,.6,.75,.6,.3,.0,.5,.6,0,.25,.15])
drone=(np.sin(2*np.pi*55*t)+.6*np.sin(2*np.pi*82.4*t+1)+.35*np.sin(2*np.pi*110.3*t))*(0.6+0.4*np.sin(2*np.pi*0.07*t))
noise=lp(rng.standard_normal(N),300)*3
add((drone*0.05+noise*0.02)*lvl,0)

# --- heartbeat
def thump(f0=55,dur=0.22):
    n=int(dur*SR); tt=T(n); f=f0*np.exp(-tt*6); ph=2*np.pi*np.cumsum(f)/SR
    return np.sin(ph)*np.exp(-tt*18)
def heart(a,b,bpm,g):
    x=a
    while x<b:
        add(thump(),x,g); add(thump(48),x+0.18,g*0.7); x+=60/bpm
heart(0.5,9,58,.32); heart(16,23,74,.36); heart(23,29.6,104,.45); heart(32.5,42,82,.35)
heart(42,57,92,.38); heart(57.4,66,108,.4); heart(66,71,124,.45)
for b in [73.6+0.78*i for i in range(6)]+[78.3,78.6,79.0,79.3,84.25,84.95]: add(thump(),b,.42); add(thump(48),b+0.18,.28)

# --- braam / impact hits
def braam(dur=4.0,root=55):
    n=int(dur*SR); tt=T(n); s=np.zeros(n)
    for f,g in [(root,1),(root*1.5,.6),(root*2,.5),(root*1.01,.8),(root*2.997,.25)]:
        ph=2*np.pi*f*tt; saw=2*(ph/(2*np.pi)%1)-1; s+=saw*g
    s=lp(s,700)
    return s*env(n,0.04,dur/3)
def boom(dur=3.0):
    n=int(dur*SR); tt=T(n); f=70*np.exp(-tt*2.5)+28; ph=2*np.pi*np.cumsum(f)/SR
    return (np.sin(ph)*np.exp(-tt*1.6)+lp(rng.standard_normal(n),900)*np.exp(-tt*5)*0.6)
for tt_,g in [(9.0,.18),(23.0,.35),(42.0,.3),(49.0,.25),(57.0,.3),(66.0,.25),(85.0,.18)]: add(braam(),tt_,g)
add(boom(),29.62,.9); add(braam(6),29.62,.45); add(boom(2),52.0,.6); add(boom(2),27.4,.35); add(boom(3),90.55,.6); add(braam(6,41.2),90.55,.3)
for ht in [26.9,27.4,27.9,28.3,28.8,29.3]: add(boom(1.0),ht,.35,pan=rng.uniform(-.6,.6))

# --- debris ticks (hail on hull)
for i in range(260):
    x=rng.uniform(25.6,30.0); n=int(0.03*SR); s=hp(rng.standard_normal(n),2500)*np.exp(-T(n)*200)
    add(s,x,rng.uniform(.05,.25),pan=rng.uniform(-.9,.9))
for i in range(60):
    x=rng.uniform(66.5,71.2); n=int(0.03*SR); s=hp(rng.standard_normal(n),2500)*np.exp(-T(n)*200)
    add(s,x,rng.uniform(.03,.12),pan=rng.uniform(-.9,.9))

# --- risers
def riser(dur,f0,f1,g):
    n=int(dur*SR); tt=T(n); f=f0*(f1/f0)**(tt/dur); ph=2*np.pi*np.cumsum(f)/SR
    s=(np.sin(ph)+0.5*np.sin(2*ph)+hp(rng.standard_normal(n),3000)*0.15)*(tt/dur)**2
    return s*g
add(riser(6.5,80,600,.12),16.5); add(riser(4.5,100,900,.13),66.4); add(riser(2.6,200,1400,.08),49.4)

# --- piano lullaby motif (care)
def piano(f,dur=2.5):
    n=int(dur*SR); tt=T(n); s=np.zeros(n)
    for k,g in [(1,1),(2,.5),(3,.25),(4,.12),(5,.06)]: s+=g*np.sin(2*np.pi*f*k*tt)*np.exp(-tt*(1.2+k*0.8))
    return s*np.minimum(1,tt/0.004)
nt={'A3':220,'C4':261.6,'D4':293.7,'E4':329.6,'F4':349.2,'G4':392,'A4':440,'C5':523.3,'D5':587.3,'E5':659.3,'G5':784}
motif=['A4','C5','E5','D5']
def play(t0,gap=0.75,g=.16,oct=1.0,chords=None):
    for i,m in enumerate(motif): add(piano(nt[m]*oct,3),t0+i*gap,g,pan=-0.2+0.15*i)
    if chords:
        for i,c in enumerate(chords):
            for m in c: add(piano(nt[m]*0.5,4),t0+i*gap*2,g*0.6)
play(10.0,0.9,.11); play(13.6,0.9,.09)
play(58.0,0.8,.12); play(61.2,0.8,.1)
play(85.6,0.7,.2,chords=[['A3','E4'],['F4','A4']]); play(88.4,0.7,.16)
play(91.0,0.9,.18,chords=[['A3','C4','E4'],['F4','A4','C5']])

# --- ECG beeps / flatline / defib
beep=lambda d=0.09,f=1000: np.sin(2*np.pi*f*T(int(d*SR)))*np.minimum(1,T(int(d*SR))/0.003)*np.exp(-T(int(d*SR))*8)
for b in [73.6+0.78*i for i in range(6)]+[78.3,78.6,79.0,79.3]: add(beep(),b+0.02,.08)
fl=np.sin(2*np.pi*1000*T(int(4.0*SR))); fl*=np.minimum(1,T(len(fl))/0.02)
add(fl,79.65,.05)
whine=riser(0.9,400,3200,.18); add(whine,82.9)
add(boom(1.2),83.78,.7)
for b in [84.25,84.95]: add(beep(0.12),b+0.02,.12)

# --- SOS sting + radio static
seq=[0.15,0.15,0.15,0.45,0.45,0.45,0.15,0.15,0.15]; st=96.9
for d in seq:
    n=int(d*SR); s=np.sin(2*np.pi*700*T(n))*np.minimum(1,T(n)/0.005)*np.minimum(1,(d-T(n))/0.005); add(s,st,.12); st+=d+0.17
stat=bp(rng.standard_normal(int(3.5*SR)),800,3500)*0.08*np.linspace(0,1,int(3.5*SR)); add(stat,96.5,1)

# --- voice lines
def load(p):
    raw=subprocess.run(['ffmpeg','-v','error','-i',p,'-f','f32le','-ac','1','-ar',str(SR),'-'],capture_output=True).stdout
    return np.frombuffer(raw,dtype=np.float32).astype(np.float64)
def comms(x): return bp(x,300,3400)*1.6 + 0.02*bp(rng.standard_normal(len(x)),2000,6000)
def synth(x):
    d=int(0.013*SR); y=x.copy(); y[d:]+=0.45*x[:-d]; d2=int(0.11*SR); y[d2:]+=0.18*x[:-d2]; return y
VO=[('n1',1.0,None),('mira1',9.6,comms),('lumen1',16.6,synth),('elias1',23.2,comms),('lumen2',32.8,synth),('rafi1',46.0,None),
    ('kai1',54.6,None),('mira2',57.6,None),('elias2',66.3,comms),('kai2',71.0,comms),('lumen3',73.4,synth),('elias3',86.0,None),('n2',90.8,None)]
vo=np.zeros(N)
for name,t0,fx in VO:
    x=load(f'vo/{name}.mp3'); x=x/ (np.abs(x).max()+1e-9)*0.55
    if fx: x=fx(x); x=x/(np.abs(x).max()+1e-9)*0.55
    i=int(t0*SR); n=min(len(x),N-i); vo[i:i+n]+=x[:n]
# duck music under VO
venv=lp(np.abs(vo),5,2); duck=1-0.55*np.clip(venv/0.08,0,1)
L*=duck; Rr*=duck
L+=vo; Rr+=vo
mix=np.stack([L,Rr],1)
mix/=np.abs(mix).max()/0.89
# fade tail
mix[-int(0.4*SR):]*=np.linspace(1,0,int(0.4*SR))[:,None]
import wave
pcm=(mix*32767).astype(np.int16)
with wave.open('audio.wav','wb') as w: w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
print('ok', mix.shape[0]/SR)
