from playwright.sync_api import sync_playwright
import random
N,V,G,L,P,Y,R='#101239','#6763E2','#544EC2','#C3BFF5','#ECEBFC','#F5C443','#D94848'
random.seed(7)
def titik(w,h):
    while 1: # jangan nimpa teks
        x,y=random.randint(10,w-14),random.randint(10,h-10)
        if w>400 and (x>730 or y<42) or w<=400 and 280<y<330 or w<=400 and y<40: return x,y
def salju(w,h,n=26): return ''.join(f'<i style="position:absolute;left:{x}px;top:{y}px;width:{d}px;height:{d}px;border-radius:50%;background:{L};opacity:.55"></i>' for (x,y),d in [(titik(w,h),random.choice([4,5,6,8])) for _ in range(n)])
def kata(s,c='#fff',b=N,t=L): return f'<span style="position:relative;display:inline-block;font-weight:800;font-size:{s}px;line-height:1;letter-spacing:-.035em;color:{c};filter:url(#k);text-shadow:{s*.03:.1f}px {s*.03:.1f}px 0 {b}">panda<span style="color:{t}">.</span>in</span>'
def label(x,y,r=-3): return f'<div style="position:absolute;left:{x}px;top:{y}px;transform:rotate({r}deg);background:#fff;border:6px solid {N};border-radius:10px;padding:5px;filter:url(#k)"><div style="border:3px dashed {V};border-radius:4px;padding:5px 14px 9px">{kata(30,N,"transparent",V)}</div></div>'
def sarung(h,extra=''): # kain sarung di tepi bawah kartu
    return f'''<svg style="position:absolute;left:0;bottom:0;{extra}" width="1200" height="{h}"><defs><pattern id="s" width="120" height="120" patternUnits="userSpaceOnUse" patternTransform="rotate(28)"><rect width="120" height="120" fill="{V}"/><rect width="60" height="120" fill="{N}" opacity=".5"/><rect width="120" height="60" fill="{N}" opacity=".5"/><path d="M90 0V120M0 90H120" stroke="#fff" stroke-width="5"/></pattern></defs><rect width="1200" height="{h}" fill="url(#s)"/><rect width="1200" height="10" fill="{N}"/></svg>'''
def kartu(w,h,isi,bg=G): return f'<div class="k" style="width:{w}px;height:{h}px;background:{bg}">{isi}</div>'
def bulan(x,y,d,c=L): return f'<div style="position:absolute;left:{x}px;top:{y}px;width:{d}px;height:{d}px;border-radius:50%;background:{c}"></div>'
def pj(n,x,y,h): return f'<img src="../../../assets/pajri/{n}.png" style="position:absolute;left:{x}px;top:{y}px;height:{h}px">'
def T(x,y,s,t,c='#fff',w=800,mw=720): return f'<div style="position:absolute;left:{x}px;top:{y}px;width:{mw}px;font-size:{s}px;line-height:1.12;font-weight:{w};letter-spacing:{"-.03em" if s>50 else "-.01em"};color:{c}">{t}</div>'
def ava(x,y,d,h): return f'<div style="position:absolute;left:{x}px;top:{y}px;width:{d}px;height:{d}px;border-radius:50%;background:{Y};border:8px solid {N};box-sizing:border-box;display:grid;place-items:center;font-weight:800;font-size:{d*.45:.0f}px;color:{N};filter:url(#k)">{h}</div>'
def kotak(x,y,w,h,a,b,bg=P,s=42): return f'<div style="position:absolute;left:{x}px;top:{y}px;width:{w}px;height:{h}px;box-sizing:border-box;border:6px solid {N};border-radius:18px;background:{bg};filter:url(#k)"></div><div style="position:absolute;left:{x+26}px;top:{y}px;height:{h}px;display:flex;flex-direction:column;justify-content:center;color:{N}"><div style="font-size:23px;font-weight:600;line-height:1.1">{a}</div><div style="font-size:{s}px;font-weight:800;letter-spacing:-.02em;line-height:1.05">{b}</div></div>'
K={}
K['1-selamat-datang']=(1200,480,kartu(1200,480,salju(1200,400)+bulan(745,40,420)+sarung(64)+pj('lari',745,18,430)+ava(56,56,112,'R')
 +T(192,64,30,'Anggota baru',L,600)+T(192,98,64,'Raka Pratama',mw=560)
 +T(56,204,36,'Selamat datang di Panda.in.<br>Baca aturannya, lalu kenalan dulu ya.',w=600,mw=660)
 +kotak(56,304,220,100,'Anggota ke','128',P,38)+kotak(296,304,260,100,'Status','Kelas 12',P,38)
 ))
K['1-selamat-datang']=(1200,480,K['1-selamat-datang'][2]+f'<div style="position:absolute;left:0;top:0;width:1200px;height:480px">{label(978,398)}</div>')
bar=lambda x,y,w,p,h=34:f'<div style="position:absolute;left:{x}px;top:{y}px;width:{w}px;height:{h}px;box-sizing:border-box;border:6px solid {N};border-radius:{h}px;background:{P};overflow:hidden;filter:url(#k)"><div style="width:{p}%;height:100%;background:{Y}"></div></div>'
K['2-naik-level']=(1200,480,kartu(1200,480,salju(1200,400)+bulan(790,30,400)+sarung(64)+pj('kopi',812,14,412)+ava(56,56,112,'R')
 +T(192,64,30,'Raka Pratama',L,600)+T(192,98,64,'Naik ke level 5',mw=600)
 +T(56,212,34,'Sudah 12 jam 40 menit di ruang belajar minggu ini.',w=600,mw=660)
 +bar(56,312,640,62)+T(56,356,26,'620 dari 1.000 poin ke level 6',L,600))+f'<div style="position:absolute;left:0;top:0">{label(978,398)}</div>')
K['3-panel-ruang-belajar']=(1200,400,kartu(1200,400,salju(1200,330)+bulan(760,36,380)+pj('catat',742,20,340)+sarung(56)
 +T(56,60,92,'Ruang belajar',mw=680)+T(56,180,36,'Atur nama, kuota, dan siapa yang boleh masuk lewat tombol di bawah.',w=600,mw=600))+f'<div style="position:absolute;left:0;top:0">{label(56,304,-2)}</div>')
sub=[('PU','Penalaran Umum','3j 20m',82),('PK','Pengetahuan Kuantitatif','4j 05m',100),('PM','Penalaran Matematika','2j 45m',67),('LIP','Literasi Ilmu Pengetahuan','1j 30m',37),('LBE','Literasi Bahasa Inggris','1j 00m',24)]
rows=''.join(f'<div style="position:absolute;left:432px;top:{258+i*66}px;width:712px;height:54px;color:{N}"><b style="position:absolute;left:0;top:6px;font-size:32px;font-weight:800">{a}</b><span style="position:absolute;left:78px;top:0;font-size:22px;font-weight:600">{b}</span><span style="position:absolute;right:0;top:12px;font-size:28px;font-weight:800">{c}</span></div>'+bar(510,288+i*66,500,p,22).replace(Y,V).replace('6px solid','4px solid') for i,(a,b,c,p) in enumerate(sub))
K['4-profil-belajar']=(1200,680,kartu(1200,680,f'<div style="position:absolute;left:0;top:0;width:380px;height:680px;background:{G};overflow:hidden">{salju(380,600,14)}{bulan(20,330,340)}</div><div style="position:absolute;left:380px;top:0;width:10px;height:680px;background:{N}"></div>'
 +ava(56,48,120,'R')+T(56,188,42,'Raka Pratama',mw=310)+T(56,240,26,'Kelas 12, level 5',L,600,310)+pj('catat',10,316,312)+sarung(56)
 +T(432,40,44,'Belajar minggu ini',N,mw=600)+kotak(432,110,226,116,'Total','12j 40m',L)+kotak(676,110,226,116,'Hari beruntun','6 hari',Y)+kotak(920,110,226,116,'Bantu jawab','9 soal','#fff')+rows,'#F7F6FE')+f'<div style="position:absolute;left:0;top:0">{label(978,606)}</div>')
css=f'''@font-face{{font-family:Outfit;font-weight:100 900;src:url(../../../assets/fonts/outfit-latin-wght-normal.woff2)}}*{{margin:0}}body{{font-family:Outfit;background:transparent}}.k{{position:relative;overflow:hidden}}'''
flt='<svg width="0" height="0" style="position:absolute"><filter id="k" x="-5%" y="-10%" width="110%" height="120%"><feTurbulence type="fractalNoise" baseFrequency=".03" numOctaves="2" seed="4"/><feDisplacementMap in="SourceGraphic" scale="4"/></filter></svg>'
with sync_playwright() as p:
    b=p.chromium.launch(); 
    for n,(w,h,i) in K.items():
        open('t.html','w').write(f'<meta charset=utf8><style>{css}</style>{flt}<div style="position:relative;width:{w}px;height:{h}px;overflow:hidden;border-radius:28px">{i}</div>')
        g=b.new_page(viewport=dict(width=w,height=h)); g.goto('file://'+__import__('os').getcwd()+'/t.html'); g.evaluate('document.fonts.ready'); g.wait_for_timeout(150); g.screenshot(path=n+'.png',omit_background=True); g.close()
