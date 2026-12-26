"""Rebuild just the mechanical effects and room tone used by What If."""
import numpy as np
from build_sfx import write, SR, onepole

random = np.random.default_rng(437)


def seconds(length):
    return np.arange(int(SR * length)) / SR


def noise(t):
    return random.normal(0, 1, t.shape)


def metal(t, modes):
    return sum(gain * np.sin(2*np.pi*freq*t) * np.exp(-t/ring) for freq, gain, ring in modes)


def street_horn():
    # A distant two-diaphragm car horn, with a short facade reflection.
    t = seconds(1.52)
    signal = np.zeros_like(t)
    for start, length in ((.012, .165), (.316, .348)):
        a = np.maximum(0, t - start)
        level = (1 - np.exp(-140*a))*np.exp(-32*np.maximum(0, a-length))
        for freq, delay in ((397, 0), (508, .012)):
            voice = np.maximum(0, a - delay)
            phase = 2*np.pi*freq*(voice-.0014*(1-np.exp(-21*voice)))
            signal += level*(np.sin(phase) + .48*np.sin(2*phase) + .27*np.sin(3*phase))
    softened = onepole(signal, 1560)
    write("if_horn", softened + .19*np.roll(softened, int(.089*SR)) +
          .073*np.roll(softened, int(.167*SR)))


def wash():
    # Roll into the jetty, break on the posts, then drain through the gaps.
    t = seconds(2.8)
    rng = np.random.default_rng(20261225)
    body = onepole(rng.normal(size=len(t)), 410)
    foam = rng.normal(size=len(t))
    foam = onepole(foam, 5200)-onepole(foam, 510)
    lip = np.exp(-((t-.68)/.5)**2)
    retreat = np.exp(-((t-1.66)/.63)**2)
    bubbles = onepole(rng.normal(size=len(t)), 33)
    rush = .29 * np.exp(-((t-.43)/.23)**2) + .72*lip + .31*retreat
    spray = np.exp(-((t-.77)/.135)**2) + .59*lip + .39*retreat
    envelope = np.minimum(1, t*6)*np.minimum(1,(2.8-t)*5)
    write("if_wash", envelope*(body*rush+.18*foam*spray*(.93+4*bubbles)))


def giggle():
    # Only the individual chuckle after the crowd dies away.
    from pathlib import Path
    import subprocess
    src = Path(__file__).resolve().parents[1] / "assets" / "sfx" / "if_laugh.ogg"
    out = subprocess.check_output(["ffmpeg", "-v", "error", "-ss", "2.32", "-i", str(src),
                                   "-t", "1.56", "-ar", str(SR), "-ac", "1", "-af",
                                   "highpass=f=210,afade=in:d=0.052,afade=out:st=0.94:d=0.59",
                                   "-f", "f32le", "-"])
    audio = np.frombuffer(out, dtype="<f4")
    if len(audio) < SR or np.max(np.abs(audio)) < .02:
        raise ValueError("Check the local laugh recording")
    write("if_giggle", audio)


def main():
    wash()
    giggle()
    street_horn()
    # Desk bell. Detuned modes beat against each other as the shell decays.
    t = seconds(1.45)
    bell = metal(t, [(1187, .38, .34), (1191, .28, .31), (2912, .2, .19), (4381, .15, .11)])
    bell = (bell + .22*noise(t)*np.exp(-410*t)) * np.minimum(1, t*1600)
    write("if_bell", bell)
    cracked = onepole(bell, 2100) - onepole(bell, 870)
    radio = np.tanh(4*cracked)*np.exp(-5*t) + noise(t)*np.exp(-12*t)*.045
    radio[(t > .096) & (t < .13)] *= .12
    write("if_alarm", radio)
    t = seconds(.64)
    latch = metal(t, [(203, .47, .062), (623, .2, .08), (1219, .33, .048), (3091, .25, .022)])
    click = (latch + onepole(noise(t), 2800) * np.exp(-t*127))
    # A pawl hits the gear and then its housing. Independent short
    # impulses avoid the pitched electronic trill of a repeated sample.
    metal_rng = np.random.default_rng(554)
    def strike(start, mass):
        dt = np.maximum(0, t - start)
        contact = np.minimum(1, dt*2600)
        burst = metal_rng.normal(size=len(t))
        bright = onepole(burst, 5500) - onepole(burst, 720)
        cavity = onepole(burst, 462) - onepole(burst, 65)
        body = metal(dt, [(76*mass, .4, .028), (169*mass, .16, .018),
                          (613*mass, .11, .026), (3108*mass, .093, .012)])
        return contact * (bright*np.exp(-dt*187) + cavity*np.exp(-dt*39)*2.42 + body)
    teeth = sum(gain*strike(start, mass) for start, gain, mass in [
        (0, .82, 1.6), (.018, .31, 1.52), (.082, .66, 1.29), (.142, .54, 1.57),
        (.19, .52, 1.78), (.231, .45, 1.55), (.263, .46, 1.81), (.292, .32, 2.15)])
    drag = metal_rng.normal(size=len(t))
    grit = (onepole(drag, 2780)-onepole(drag, 670))*.093*np.exp(-((t-.14)/.11)**2)
    write("if_ratchet", teeth + grit)
    latch = strike(.003, .81) + .35*strike(.038, .95) + .59*strike(.157, 1.32)
    write("if_lock", latch + .17*click + metal(t, [(83, .29, .053)]))
    rustle = onepole(noise(t), 3600) - onepole(noise(t), 480)
    write("if_sleeve", rustle * (np.exp(-((t-.07)*19)**2) + .41*np.exp(-((t-.24)*13)**2)))
    t = seconds(.87)
    fizz = (onepole(noise(t), 5300) - onepole(noise(t), 710))*np.exp(-6*t)*.16
    write("if_ignite", fizz + np.pad(click*.65, (0, len(t)-len(click))) +
          np.sin(2*np.pi*(97*t - t*t*39)) * t * np.exp(-14*t)*15)
    write("if_out", onepole(noise(t), 1300)*t*np.exp(-14*t))
    t = seconds(.87)
    # A human-shaped air release without a voiced syllable.
    air = onepole(noise(t), 2200) - onepole(noise(t), 620)
    write("if_exhale", air * np.exp(-((t-.27)*4.7)**2) * np.minimum(1,t*16))
    t = seconds(12)
    swell = np.sin(t*np.pi/4)**4 + .6*np.sin(t*np.pi/6)**4
    surf = onepole(noise(t), 450) + onepole(noise(t), 2600)*(.14+swell*.28)
    write("if_sea", (.25+swell*.5)*surf)
    t = seconds(8)
    air = noise(t)
    hum = onepole(onepole(air, 205), 310)
    vent = np.sin(t*2*np.pi*112) + .35*np.sin(t*2*np.pi*224)
    write("if_room", hum + .022*onepole(air, 1700) + .025*vent*(1+.26*np.sin(t*np.pi/2)))


if __name__ == "__main__":
    main()
