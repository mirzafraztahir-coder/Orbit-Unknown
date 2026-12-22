import numpy as np, subprocess, scipy.signal as ss, json
SR=48000; DUR=60.0; N=int(SR*DUR); t=np.arange(N)/SR; rng=np.random.default_rng(5)
def env(a,d,n): e=np.exp(-np.arange(n)/(d*SR)); A=int(a*SR); e[:A]*=np.linspace(0,1,A) if A else 1; return e
def add(b,s,at,g=1.0): i=int(at*SR); j=min(N,i+len(s)); b[i:j]+=g*s[:j-i]
def lp(x,f,o=2): b,a=ss.butter(o,f/(SR/2)); return ss.lfilter(b,a,x)
def hp(x,f,o=2): b,a=ss.butter(o,f/(SR/2),'high'); return ss.lfilter(b,a,x)
def saw(f,n): ph=np.cumsum(np.full(n,f/SR)); return 2*(ph%1)-1
mus=np.zeros(N); sfx=np.zeros(N)
BPM=112; beat=60/BPM
def kick(): n=int(.4*SR); tt=np.arange(n)/SR; return np.sin(2*np.pi*(45+120*np.exp(-tt*35))*tt)*env(.001,.16,n)
def snare(): n=int(.3*SR); return (hp(rng.standard_normal(n),1500)*0.6+np.sin(2*np.pi*190*np.arange(n)/SR))*env(.001,.07,n)
def hat(): n=int(.06*SR); return hp(rng.standard_normal(n),7000)*env(0,.012,n)
K,S,Hh=kick(),snare(),hat()
def drums(a,b,g=1.0,busy=False):
    k=0
    for tb in np.arange(a,b,beat/2):
        if k%4==0: add(mus,K,tb,0.8*g)
        if busy and k%4==3: add(mus,K,tb,0.5*g)
        if k%4==2: add(mus,S,tb,0.45*g)
        add(mus,Hh,tb,0.18*g); k+=1
bassn=[73.4,73.4,87.3,73.4,98,73.4,110,98]
def bass(a,b,g=1.0):
    for i,tb in enumerate(np.arange(a,b,beat/2)):
        n=int(beat/2*SR*.9); s=lp(saw(bassn[i%8],n)+saw(bassn[i%8]*1.01,n),500)*env(.005,.15,n); add(mus,s,tb,0.22*g)
def stab(a,b,g=1.0):
    for i,tb in enumerate(np.arange(a,b,beat*2)):
        n=int(.5*SR); s=sum(lp(saw(f,n),1800) for f in [293.7,349.2,440])*env(.005,.18,n); add(mus,s,tb,0.06*g)
# sections
drone=(np.sin(2*np.pi*36.7*t)+.5*np.sin(2*np.pi*55*t)); mus+=0.12*drone*np.clip(t/2,0,1)*(t<52.5)
drums(5.5,26.2,0.8); bass(5.5,26.2); stab(9.0,26.2,0.8)
bass(26.2,37.0,0.8); drums(26.2,37.0,0.9,True); stab(26.2,37.0,1.0)
for tk in np.arange(37.0,39.0,0.25): n=int(.03*SR); add(sfx,hp(rng.standard_normal(n),3000)*env(0,.006,n),tk,0.3)   # vault mechanism ticks
def braam(d=3.5):
    n=int(d*SR); s=sum(saw(f,n)+saw(f*1.008,n) for f in [36.7,55,73.4,110]); return lp(s,700)*env(.02,1.3,n)/6+np.sin(2*np.pi*36.7*np.arange(n)/SR)*env(.005,1.8,n)*0.3
add(mus,braam(),39.0,1.0)
drums(41.5,52.3,1.1,True); bass(41.5,52.3,1.1); stab(41.5,52.3,1.2)
al=0.5*np.sign(np.sin(2*np.pi*(880+220*np.sign(np.sin(2*np.pi*2*t)))*t)); sfx+=lp(al*((t>41.5)&(t<48.5))*0.05,2500)
siren=np.sin(2*np.pi*np.cumsum(700+250*np.sin(2*np.pi*0.7*t))/SR); sfx+=0.05*siren*((t>48.5)&(t<53))*np.clip((t-48.5),0,1)
eng=lp(saw(1,N)*0+np.sin(2*np.pi*np.cumsum(60+20*np.sin(t*0.5))/SR)*0.5+rng.standard_normal(N)*0.2,300); sfx+=0.12*eng*(((t>26.2)&(t<31))|((t>48.5)&(t<52.5)))
# warm ending: pad + piano
for f in [146.8,220,293.7,349.2]: mus+=0.04*np.sin(2*np.pi*f*t)*np.clip((t-52.5)/1.5,0,1)*np.clip((60-t)/1.5,0,1)
for tk,f in zip(np.arange(52.8,57,0.7),[587,523,440,523,587,698]): n=int(1.6*SR); add(mus,np.sin(2*np.pi*f*np.arange(n)/SR)*env(.005,.6,n),tk,0.08)
add(mus,braam(3),57.0,0.9)
for tk in [5.5,26.2,31.0,41.5,45.0,48.5]:
    n=int(.6*SR); tt=np.arange(n)/SR; add(sfx,lp(rng.standard_normal(n),2500)*np.sin(np.pi*tt/.6)**2,tk-.3,0.14)
vo=np.zeros(N); mask=np.zeros(N)
cues={'n1':1.5,'e1':6.0,'k1':13.5,'r1':17.7,'e2':21.4,'m1':31.3,'k2':42.4,'r2':49.0,'e3':52.8}
for k,at in cues.items():
    raw=subprocess.run(['ffmpeg','-v','error','-i',f'vo/{k}.mp3','-f','f32le','-ac','1','-ar',str(SR),'-'],capture_output=True).stdout
    v=np.frombuffer(raw,np.float32).astype(float); v/=np.abs(v).max()+1e-9
    if k.startswith('n'): v=v+0.25*lp(v,300)
    add(vo,v,at,0.8); add(mask,np.ones(len(v)),at)
duck=ss.lfilter([1-0.9995],[1,-0.9995],np.clip(mask,0,1)); mus*=1-0.6*np.clip(duck*1.2,0,1)
mix=np.tanh((mus*0.9+sfx+vo)*1.1)*0.9
open('mix.raw','wb').write(np.stack([mix,mix],1).astype(np.float32).tobytes())
subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(SR),'-ac','2','-i','mix.raw','-af','loudnorm=I=-15:TP=-1.5','-ar','48000','mix.wav'])
json.dump(cues,open('cues.json','w')); print('ok')
