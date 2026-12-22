import numpy as np, subprocess, scipy.signal as ss
SR=48000; DUR=60.0; N=int(SR*DUR); t=np.arange(N)/SR
rng=np.random.default_rng(3)
def env(a,d,n):  # attack/decay envelope
    e=np.ones(n); A=int(a*SR); e[:A]=np.linspace(0,1,A) if A else 1; e*=np.exp(-np.arange(n)/(d*SR)); return e
def add(buf,sig,at,g=1.0):
    i=int(at*SR); j=min(N,i+len(sig)); buf[i:j]+=g*sig[:j-i]
def lp(x,fc,o=2): b,a=ss.butter(o,fc/(SR/2)); return ss.lfilter(b,a,x)
def hp(x,fc,o=2): b,a=ss.butter(o,fc/(SR/2),'high'); return ss.lfilter(b,a,x)
mus=np.zeros(N); sfx=np.zeros(N)
# 1. low drone (D) whole trailer, swelling
dr=(np.sin(2*np.pi*36.7*t)+0.5*np.sin(2*np.pi*55*t+0.3)+0.3*np.sin(2*np.pi*73.4*t))
dr*=0.25+0.25*np.clip((t-25)/25,0,1); dr*=np.clip(t/3,0,1)*np.clip((60-t)/1.0,0,1)
mus+=0.35*dr
# 2. heist clock tick 4-28 (accelerating later)
for k,tk in enumerate(np.arange(4,28,0.5)):
    n=int(0.03*SR); s=hp(rng.standard_normal(n),3000)*env(0,0.006,n); add(sfx,s,tk,0.18 if k%2 else 0.28)
# 3. string ostinato: filtered saw 16ths in D minor, 29-52, rising brightness
def saw(f,n): ph=np.cumsum(np.full(n,f/SR)); return 2*(ph%1)-1
notes=[146.8,146.8,174.6,146.8,220,146.8,196,174.6]; step=60/124/4
for i,tk in enumerate(np.arange(29.0,52.2,step)):
    n=int(step*SR*0.95); f=notes[i%8]*(2 if tk>41 else 1)
    s=(saw(f,n)+saw(f*1.005,n))*env(0.004,0.07,n); bright=600+3000*np.clip((tk-29)/23,0,1)
    add(mus,lp(s,bright),tk,0.16+0.1*np.clip((tk-29)/23,0,1))
# 4. taiko-ish hits on the beat 36-52
for k,tk in enumerate(np.arange(36.0,52.2,60/124)):
    n=int(0.5*SR); tt=np.arange(n)/SR; s=np.sin(2*np.pi*(55+90*np.exp(-tt*30))*tt)*env(0.001,0.18,n)+0.3*lp(rng.standard_normal(n),900)*env(0,0.05,n)
    add(mus,s,tk,0.55 if k%2==0 else 0.35)
# 5. braams
def braam(n_s=3.5):
    n=int(n_s*SR); tt=np.arange(n)/SR; s=np.zeros(n)
    for f in [36.7,55,73.4,110]: s+=saw(f,n)+saw(f*1.008,n)
    s=lp(s,700)*env(0.02,1.3,n); s+=np.sin(2*np.pi*36.7*tt)*env(0.005,1.8,n)*1.5; return s/6
add(mus,braam(),28.2,1.0); add(mus,braam(5),52.8,1.25); add(mus,braam(3),58.4,0.9)
# 6. riser 45-52.6 (noise sweep) then hard cut silence
n=int(7.6*SR); r=rng.standard_normal(n); tt=np.arange(n)/SR
sw=np.zeros(n); 
for a in range(0,n,2400): fc=300+6000*(a/n)**2; sw[a:a+2400]=lp(r[a:a+2400],fc,1)
add(sfx,sw*(tt/7.6)**2,45.0,0.35)
# 7. sub drops / whooshes on cards & cuts
for tk in [17.3,28.3,52.8,54.0]:
    n=int(1.2*SR); tt=np.arange(n)/SR; add(sfx,np.sin(2*np.pi*(80*np.exp(-tt*2.5)+28)*tt)*env(0.002,0.5,n),tk,0.7)
for tk in [3.0,7.0,19.3,22.8,30.5,33.5,36.0,38.5,41.0,44.3,47.6]:
    n=int(0.6*SR); tt=np.arange(n)/SR; w=lp(rng.standard_normal(n),2500)*np.sin(np.pi*tt/0.6)**2; add(sfx,w,tk-0.3,0.16)
# 8. alarm 40-47
al=0.5*np.sign(np.sin(2*np.pi*(880+220*np.sign(np.sin(2*np.pi*2*t)))*t)); m=(t>40)&(t<47.5)
sfx+=lp(al*m*0.06,2500)
# silence gap before final braam
gap=(t>52.2)&(t<52.8); mus[gap]*=0.02; sfx[gap]*=0.02
# piano motif (care) 44-52: soft sine notes
for tk,f in zip(np.arange(44.5,52.0,0.95),[587,523,440,523,587,659,587,440]):
    n=int(1.6*SR); tt=np.arange(n)/SR; add(mus,(np.sin(2*np.pi*f*tt)+0.3*np.sin(4*np.pi*f*tt))*env(0.005,0.6,n),tk,0.09)
# voices
vo=np.zeros(N)
cues={'n1':3.5,'e1':7.0,'k1':14.3,'m1':19.5,'r1':23.0,'e2':26.0,'k2':41.5,'m2':44.5,'e3':47.8,'n2':53.5}
mask=np.zeros(N)
for k,at in cues.items():
    raw=subprocess.run(['ffmpeg','-v','error','-i',f'vo/{k}.mp3','-f','f32le','-ac','1','-ar',str(SR),'-'],capture_output=True).stdout
    v=np.frombuffer(raw,np.float32).astype(float); v/=np.abs(v).max()+1e-9
    if k.startswith('n'): v=v+0.25*lp(v,300)   # deepen narrator
    add(vo,v,at,0.8); add(mask,np.ones(len(v)),at)
duck=ss.lfilter([1-0.9995],[1,-0.9995],np.clip(mask,0,1)); mus*=1-0.55*np.clip(duck*1.2,0,1)
mix=mus*0.9+sfx+vo
mix=np.tanh(mix*1.1)*0.9
st=np.stack([mix,mix],1).astype(np.float32)
open('mix.raw','wb').write(st.tobytes())
subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(SR),'-ac','2','-i','mix.raw','-af','loudnorm=I=-15:TP=-1.5','-ar','48000','mix.wav'])
import json; json.dump(cues,open('cues.json','w')); print('ok')
