import numpy as np, subprocess, json, sys
src, out = sys.argv[1], sys.argv[2]; SR=16000; FPS=24
raw=subprocess.run(['ffmpeg','-v','error','-i',src,'-f','f32le','-ac','1','-ar',str(SR),'-'],capture_output=True).stdout
x=np.frombuffer(raw,dtype=np.float32).astype(np.float64)
n=int(len(x)/SR*FPS)+1; hop=SR//FPS; win=int(0.04*SR)
frames=[]; o_prev=0
peak=np.percentile(np.abs(x),99.5)+1e-9
for i in range(n):
    c=i*hop+hop//2; seg=x[max(0,c-win//2):c+win//2]
    if len(seg)<32: frames.append([0,0]); continue
    rms=np.sqrt(np.mean(seg**2))/peak; db=20*np.log10(rms+1e-6)
    o=np.clip((db+32)/24,0,1)
    sp=np.abs(np.fft.rfft(seg*np.hanning(len(seg)))); f=np.fft.rfftfreq(len(seg),1/SR)
    cen=(sp*f).sum()/(sp.sum()+1e-9)
    w=float(np.clip((cen-1500)/1200,-1,1)) if o>0.08 else 0.0
    o = o if o>o_prev else o_prev*0.55+o*0.45   # quick attack, softer release
    o_prev=o; frames.append([round(float(o),3), round(w,3)])
json.dump({'fps':FPS,'frames':frames}, open(out,'w'))
print(len(frames),'frames')
