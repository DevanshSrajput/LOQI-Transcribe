#!/usr/bin/env python3
"""Overlap check and MP4 render for a video.html built by build.py.
  render.py video.html --check                     scan every 0.1 s for overlapping/off-stage elements
  render.py video.html -o out.mp4 [--audio a.mp3]  render 1080x1920 @30fps, mux audio (loudness normalised)"""
import argparse,subprocess,os,sys
from playwright.sync_api import sync_playwright
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)));LJS=os.path.join(ROOT,'assets','vendor','lottie.min.js')
JS="""()=>{const s=S[current()],st=document.querySelector('#stage').getBoundingClientRect(),f=1920/st.height;
const vis=e=>{for(;e&&e!==s.parentNode;e=e.parentNode){if(e.nodeType==1&&(+getComputedStyle(e).opacity<.15||getComputedStyle(e).display=='none'))return false}return true};
const items=[];const add=(n,r,el)=>{if(r.width>1)items.push({n,el,x:(r.left-st.left)*f,y:(r.top-st.top)*f,r:(r.right-st.left)*f,b:(r.bottom-st.top)*f})};
const w=document.createTreeWalker(s,4);let t;while(t=w.nextNode()){const e=t.parentNode;if(!t.textContent.trim()||!vis(e))continue;const g=document.createRange();g.selectNodeContents(t);for(const r of g.getClientRects()){const c=r.height*.14;add(t.textContent.trim().slice(0,20),{left:r.left,right:r.right,top:r.top+c,bottom:r.bottom-c,width:r.width},e)}}
s.querySelectorAll('.bar,[data-art]').forEach(e=>{const a=e.dataset.art?e.parentNode:e;if(vis(a))add(e.dataset.art||'bar',a.getBoundingClientRect(),a)});
const c=document.querySelector('#cap div');if(c.offsetParent)add('caption',c.getBoundingClientRect(),c);
const W=[...document.querySelectorAll('#cap span')].map(e=>[e.getBoundingClientRect(),+e.style.opacity]).filter(x=>x[1]>.5).map(x=>x[0]);const hit=[];W.forEach((a,i)=>{const b=W[i+1];if(b&&a.right-b.left>1)hit.push('caption words')});
items.forEach((a,i)=>items.slice(i+1).forEach(b=>{if(a.el===b.el||a.el.contains(b.el)||b.el.contains(a.el))return;if(Math.min(a.r,b.r)-Math.max(a.x,b.x)>2&&Math.min(a.b,b.b)-Math.max(a.y,b.y)>2)hit.push(a.n+' x '+b.n)}));
s.querySelectorAll('[data-line]').forEach(p=>{const L=p.getTotalLength(),m=p.getScreenCTM();s.querySelectorAll('text').forEach(tx=>{const r=tx.getBoundingClientRect();for(let d=0;d<=L;d+=8){const q=p.getPointAtLength(d).matrixTransform(m);if(q.x>r.left&&q.x<r.right&&q.y>r.top&&q.y<r.bottom){hit.push('line x '+tx.textContent);break}}})});
items.forEach(a=>{if(a.x<0||a.r>1080||a.y<0||a.b>1920)hit.push('offstage '+a.n)});return hit}"""
def page(p,url):
    b=p.chromium.launch();g=b.new_page(viewport={'width':1080,'height':1920})
    if os.path.exists(LJS):g.route('**/lottie.min.js',lambda r:r.fulfill(path=LJS,content_type='application/javascript'))
    g.goto('file://'+os.path.abspath(url));g.evaluate("document.fonts.load('700 40px Poppins')");g.evaluate("document.fonts.ready")
    g.evaluate("record()");g.wait_for_timeout(1700);g.evaluate("playing=false");return b,g
def check(url):
    with sync_playwright() as p:
        b,g=page(p,url);T=g.evaluate("CONFIG.totalDuration");bad={};err=[]
        g.on('pageerror',lambda e:err.append(str(e)))
        for i in range(int(T*10)+1):
            g.evaluate(f"t={i/10};render()")
            for x in g.evaluate(JS):bad.setdefault(x,[]).append(i/10)
        b.close()
    print('OVERLAPS:',{k:(v[0],v[-1]) for k,v in bad.items()} or 'none',err or '');return not bad
def render(url,out,audio=None,fps=30):
    with sync_playwright() as p:
        b,g=page(p,url);T=g.evaluate("CONFIG.totalDuration");tmp=out+'.silent.mp4'
        ff=subprocess.Popen(f'ffmpeg -v error -y -f image2pipe -framerate {fps} -i - -c:v libx264 -crf 18 -pix_fmt yuv420p {tmp}'.split(),stdin=subprocess.PIPE)
        for i in range(int(round(T*fps))):
            g.evaluate(f"t={i/fps};render()");ff.stdin.write(g.screenshot(type='jpeg',quality=95))
        ff.stdin.close();ff.wait();b.close()
    if audio:subprocess.run(['ffmpeg','-v','error','-y','-i',tmp,'-i',audio,'-filter_complex','[1:a]loudnorm=I=-14:TP=-1.5,aresample=48000,apad[a]','-map','0:v','-map','[a]','-c:v','copy','-c:a','aac','-b:a','192k','-movflags','+faststart','-t',f'{T}',out],check=True);os.remove(tmp)
    else:os.replace(tmp,out)
    print('wrote',out,T,'s')
if __name__=='__main__':
    a=argparse.ArgumentParser();a.add_argument('html');a.add_argument('-o');a.add_argument('--audio');a.add_argument('--check',action='store_true');a=a.parse_args()
    if a.check:sys.exit(0 if check(a.html) else 1)
    render(a.html,a.o or 'video.mp4',a.audio)
