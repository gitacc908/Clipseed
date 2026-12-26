import numpy as np,wave
from math import pi
S=24000
N=int(48.3*S)
rng=np.random.default_rng(1024)
voice=np.zeros(N);a=np.zeros(N);bed=np.zeros(N)
def put(t,x,buf=None):
 if buf is None:buf=a
 j=round(t*S);n=min(len(x),len(buf)-j)
 if n>0:buf[j:j+n]+=x[:n]
def time(d):return np.arange(round(d*S))/S
def env(x,r,d):return np.minimum(x/r,1)*np.clip((x[-1]-x)/d,0,1)
v=np.fromfile('fixed.wav','<i2',offset=44)/32768
put(0,v,voice)
def hz(n):return 440*2**((n-69)/12)
def hit(t,g,f=65):
 x=time(1.2);put(t,g*env(x,.002,.2)*(np.sin(6.283*(x*f-2.48*np.exp(-x*47)))+.32*np.sin(6.283*(x*f*2.01-.7*np.exp(-x*42))))*np.exp(-5.7*x))
def noise(t,d,g,k=8,b=.04,f=.2):
 x=time(d);r=np.convolve(rng.normal(size=len(x)+k-1),np.ones(k)/k**.5,'valid')
 put(t,g*env(x,b*d,f*d)*r)
def swoosh(t,g=.085,d=.3):
 for k in [40,8,100]:noise(t-d*.6,d,g*(.32 if k==8 else .66),k,.65,.35)
def ping(t,f,g,d=.4,a0=1):
 x=time(d);put(t,g*env(x,.002,.15)*np.exp(-x*4/d)*sum(np.sin(pi*2*f*(x+(a0-1)*x*x/(2*d))*n)/n for n in [1,2.02,3.13]))
def bass(t,n,g=.06,d=.43):
 x=time(d);f=hz(n);sig=np.zeros(len(x))
 for j in range(1,8):
  sig+=np.sin(x*f*2*pi*j*(1+j*.00023)+.12*np.sin(x*34))*np.exp(-x*(3+j*.45)/d)/j**1.19
 put(t,g*sig*env(x,.006,.08),bed)
def chord(t,d,notes,g):
 x=time(d)
 for n in notes:
  f=hz(n)
  for v in [.998,1.002]:
   w=x*f*v*2*pi+.22*np.sin(x*28)+rng.random()*pi
   sig=np.sin(w)+.33*np.sin(2*w)+.19*np.sin(3*w)
   put(t,g*sig*env(x,.27,.34)*(.8+.2*np.cos(x*7)),bed)
def knock(t,g):
 hit(t,g,95);noise(t,.074,g*.5,13,.04,.93);ping(t,279,g*.3,.16,.68)
def clack(t,g):
 noise(t,.032,g*.62,4,.06,.94);ping(t,1090,g*.5,.08,.82);hit(t,.35*g,163)
def motor(t,d,f0,f1,g):
 x=time(d);phase=2*pi*(x*f0+(f1-f0)*x*x/(2*d)+.093*np.sin(x*12))
 z=sum(np.sin(h*phase+rng.random()*3)*h**(-.83) for h in range(1,12))
 put(t,g*env(x,.11,.18)*z*(.8+.2*np.cos(phase*.5)))
 noise(t,d,g*.53,63,.12,.16)
def creak(t,d):
 x=time(d);f=181+59*np.sin(x/d*3)+13*np.cos(41*x)+8*np.sin(11*x)
 z=np.cumsum(f)*2*pi/S
 put(t,.022*(np.sin(z)+.5*np.sin(z*3.007)+.36*np.sin(z*4.8))*env(x,.087,.26)*(.66+.32*np.sin(22*x)))
def horn(t,g):
 for f in [173,217]:
  x=time(.86);put(t,g*env(x,.1,.28)*(np.sin(x*2*pi*f)+.36*np.sin(x*4*pi*f)))


for j in range(28):
 t=j*1.72
 if 30<t<32:continue
 n=[38,34,31,33][j%4]
 chord(t,1.77,[n,n+7,n+15 if j%4 in (0,2) else n+16],.012)
 for k in range(4):
  b=t+.43*k
  bass(b,n+[0,12,7,12][k],.081,.31)
  if k%2:clack(b,.024)
  else:hit(b,.059)
  bass(b+.21,n+24+[3,7,10,7,12,10,7,3][4*(j%2)+k]+(1 if j%2 and k==3 else 0),.036,.26)
  if j>5:noise(b+.218,.066,.012,2,.08,.88)
for t in [1.12,2.08,4.43,7.78,8.68,11.34,14.14,16.13,19.76,21.61,24.7,26.22,29.23,30.32,33.81,36.12,38.99,40.61,42.26,44.49,47.11]:
 swoosh(t,.033,.27);hit(t,.093)
for t in [.52,16.47,19.16,32.86,36.19,36.43,36.65,36.92,44.82,46.1,46.42,47.52]:
 ping(t,1168,.045,.38);ping(t+.076,1557,.041,.49)
for t in [1.49,3.59,7.96,9.36,11.61,15.31,29.65,34.02,35.64,43.53,47.88]:
 for k in [0,.105]:ping(t+k,1650,.029,.09,1.76)
for i in range(12):
 knock(21.68+.116*i,.083)
for t in [2.49,18.14,24.94,30.39,42.42,43.32,47.48]:knock(t,.129)
noise(9.12,4.88,.027,35,.13,.18)
for i in range(8):ping(9.13+i*.53,534,.027,.126,1.43)
for t in [3.51,7.87,12.5,28.14,33.83,40.81]:
 for j in range(8):noise(t+j*.087,.054,.029,14,.07,.8)
chord(30.31,1.41,[29,36,47],.026)
for j,n in enumerate([50,53,57,62]):bass(47.15+j*.17,n,.074,.61)
mix=a+bed*1.34
st=[]
for i in range(2):
 ch=voice*1.08+mix*.79
 for j in range(12):
  d=int(rng.uniform(.025,.31)*S);ch[d:]+=(voice[:-d]*.018+mix[:-d]*.045)*np.exp(-d/S*6)
 ch=np.tanh(ch*1.16)*.943
 ch[-12200:]*=np.linspace(1,0,12200);st.append(ch)
with wave.open('master.wav','wb') as w:
 w.setparams((2,2,S,0,'NONE',''));w.writeframes((np.stack(st,1)*32766).astype('<i2').tobytes())
