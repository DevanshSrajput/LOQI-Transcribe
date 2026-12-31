#!/usr/bin/env python3
"""Align a voiceover MP3 to project.json: exact scene cuts, word-level captions, card reveals.
  sync.py project.json voice.mp3 -o video.html [--render out.mp4]
Needs: sherpa-onnx, soundfile, ffmpeg (run setup.sh once)."""
import re,json,glob,difflib,subprocess,os,argparse,sys,tempfile,urllib.request,tarfile
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)));import build
MD=os.path.expanduser('~/.cache/blog-to-reel');MN='sherpa-onnx-zipformer-en-2023-04-01'
def model():
    if not os.path.isdir(f'{MD}/{MN}'):
        os.makedirs(MD,exist_ok=True);u=f'https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/{MN}.tar.bz2'
        f=urllib.request.urlretrieve(u)[0];tarfile.open(f).extractall(MD)
    return f'{MD}/{MN}/'
def words_from_audio(mp3):
    import sherpa_onnx,soundfile as sf
    w=tempfile.mktemp(suffix='.wav');subprocess.run(['ffmpeg','-v','error','-y','-i',mp3,'-ac','1','-ar','16000',w],check=True)
    M=model();g=lambda p:sorted(glob.glob(M+p+'*.onnx'),key=len)[0]
    R=sherpa_onnx.OfflineRecognizer.from_transducer(encoder=g('encoder'),decoder=g('decoder'),joiner=g('joiner'),tokens=M+'tokens.txt')
    a,sr=sf.read(w,dtype='float32');D=len(a)/sr
    log=subprocess.run(['ffmpeg','-i',w,'-af','silencedetect=n=-35dB:d=0.3','-f','null','-'],capture_output=True,text=True).stderr
    mids=[(float(s)+float(e))/2 for s,e in zip(re.findall(r'silence_start: ([\d.]+)',log),re.findall(r'silence_end: ([\d.]+)',log))]
    cuts=[0]
    for m in mids:
        if m-cuts[-1]>2.5:cuts.append(m)
    cuts.append(D);W=[]
    for s,e in zip(cuts,cuts[1:]):
        st=R.create_stream();st.accept_waveform(sr,a[int(s*sr):int(e*sr)]);R.decode_stream(st);n=0
        for tok,t in zip(st.result.tokens,st.result.timestamps):
            if tok[0] in ' ▁' or n==0:W.append([tok.strip(' ▁'),s+t]);n+=1
            else:W[-1][0]+=tok
    return W,D
def align(P,W,D):
    S=P['scenes'];norm=lambda w:re.sub(r'[^a-z]','',w.lower())
    script=[(i,w) for i,s in enumerate(S) for w in s['line'].split()]
    flat=[(k,norm(p)) for k,(_,w) in enumerate(script) for p in w.split('-')]
    sm=difflib.SequenceMatcher(a=[p for _,p in flat],b=[norm(w) for w,_ in W],autojunk=False);T=[None]*len(script)
    for x,y,n in sm.get_matching_blocks():
        for j in range(n):
            k=flat[x+j][0]
            if T[k] is None:T[k]=W[y+j][1]
    hit=sum(t is not None for t in T)
    known=[k for k,t in enumerate(T) if t is not None]
    for k in range(len(T)):
        if T[k] is None:
            l=max([j for j in known if j<k],default=-1);r=min([j for j in known if j>k],default=len(T))
            lv=T[l] if l>=0 else 0;rv=T[r] if r<len(T) else D;T[k]=lv+(rv-lv)*(k-l)/(r-l)
    return script,T,hit
if __name__=='__main__':
    ap=argparse.ArgumentParser();ap.add_argument('project');ap.add_argument('audio');ap.add_argument('-o',default='video.html');ap.add_argument('--render');a=ap.parse_args()
    P=json.load(open(a.project,encoding='utf-8'));S=P['scenes'];W,D=words_from_audio(a.audio);script,T,hit=align(P,W,D)
    print(f'audio {D:.1f}s, matched {hit}/{len(T)} script words');
    if hit<.8*len(T):print('WARNING: audio differs from script. Heard:',' '.join(w for w,_ in W))
    first=[next(T[k] for k,(i,_) in enumerate(script) if i==n) for n in range(len(S))]
    total=round(D+2,1);starts=[0]+[round(t-.3,2) for t in first[1:]]+[total]
    for n,s in enumerate(S):
        s['duration']=round(starts[n+1]-starts[n],2);s['_fixed']=1
        if s.get('reveal'):
            ks=[k for k,(i,_) in enumerate(script) if i==n];f=[]
            for key in s['reveal']:
                c=[k for k in ks if re.sub(r'\W','',script[k][1]).lower()==re.sub(r'\W','',key).lower() and (not f or k>f[-1])]
                if c:f.append(c[0])
            s['_reveal']=[max(.2,round(T[k]-starts[n],2)) for k in f]
    P['_sync']={'total':total,'words':[[i,w,round(T[k],2)] for k,(i,w) in enumerate(script)]}
    h,_=build.build(P);open(a.o,'w',encoding='utf-8').write(h)
    json.dump(P,open(os.path.splitext(a.project)[0]+'.synced.json','w',encoding='utf-8'),ensure_ascii=False,indent=1)
    print('scenes',[s['duration'] for s in S],'total',total)
    if a.render:
        import render;render.check(a.o);render.render(a.o,a.render,a.audio)
