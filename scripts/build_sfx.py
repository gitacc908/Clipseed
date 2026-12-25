"""Библиотека звуков студии: assets/sfx/*.ogg.

  python scripts/build_sfx.py [ПАПКА_KENNEY]
  python scripts/build_sfx.py --niche      # только звуки ниш (остальные файлы не трогает)

1) Синтез (без скачиваний): вжух, маркер, фоновые петли — костёр, дождь, ветер.
2) Если указана папка с распакованными наборами Kenney (CC0: Interface Sounds, Impact Sounds, RPG Audio),
   из неё копируются выбранные звуки под понятными именами.
Свои звуки пользователь кладёт в папку sfx/ с теми же именами — они заменяют встроенные.
"""
import os
import subprocess
import sys

import numpy as np

SR = 44100
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "assets", "sfx")
rng = np.random.default_rng(7)

# имя в студии → файл набора Kenney
KENNEY = {
    "pop": "kenney_interface-sounds/Audio/maximize_009.ogg",      # предмет выпрыгивает (тон вверх)
    "pop2": "kenney_interface-sounds/Audio/maximize_007.ogg",
    "plop": "kenney_interface-sounds/Audio/drop_002.ogg",         # мягкое появление
    "land": "kenney_impact-sounds/Audio/impactSoft_medium_000.ogg",  # предмет упал сверху
    "swish": "kenney_rpg-audio/Audio/cloth1.ogg",                  # выезжает сбоку
    "swish2": "kenney_rpg-audio/Audio/cloth4.ogg",
    "cross1": "kenney_interface-sounds/Audio/scratch_001.ogg",     # красный крест: два штриха маркером
    "cross2": "kenney_interface-sounds/Audio/scratch_002.ogg",
    "check": "kenney_interface-sounds/Audio/confirmation_001.ogg", # зелёная галочка
    "ding": "kenney_interface-sounds/Audio/glass_001.ogg",         # «!»
    "huh": "kenney_interface-sounds/Audio/question_002.ogg",       # «?»
    "idea": "kenney_interface-sounds/Audio/confirmation_002.ogg",  # лампочка
    "thump": "kenney_impact-sounds/Audio/impactSoft_heavy_000.ogg",  # резкий наезд камеры
    "slam": "kenney_impact-sounds/Audio/impactSoft_medium_001.ogg",  # слово заголовка влетает
    "hit": "kenney_impact-sounds/Audio/impactPunch_heavy_002.ogg",   # тяжёлый удар
    "wood": "kenney_impact-sounds/Audio/impactWood_medium_000.ogg",  # копьё/стрела воткнулись
    "tick": "kenney_interface-sounds/Audio/tick_002.ogg",          # счётчик
    "done": "kenney_interface-sounds/Audio/glass_002.ogg",         # счётчик дошёл
    "step1": "kenney_impact-sounds/Audio/footstep_grass_000.ogg",
    "step2": "kenney_impact-sounds/Audio/footstep_grass_001.ogg",
    "step3": "kenney_impact-sounds/Audio/footstep_grass_002.ogg",
    "click": "kenney_interface-sounds/Audio/click_001.ogg",        # кнопка подписки
    "bell": "kenney_impact-sounds/Audio/impactBell_heavy_000.ogg", # колокольчик подписки
    "flip": "kenney_rpg-audio/Audio/bookFlip3.ogg",                # карточка блока
    "whatif": "kenney_interface-sounds/Audio/question_001.ogg",
}


def write(name, x):
    x = np.asarray(x, dtype=np.float32)
    peak = float(np.abs(x).max()) or 1.0
    x = x / peak * 0.89  # −1 дБ
    os.makedirs(OUT, exist_ok=True)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "-",
                    "-c:a", "libvorbis", "-q:a", "5", os.path.join(OUT, name + ".ogg")], input=x.tobytes(), check=True)


def svf_bandpass(x, fc, q=1.2):
    """Полосовой фильтр с меняющейся частотой (state variable filter); fc — массив Гц на каждый отсчёт."""
    y = np.zeros_like(x)
    low = band = 0.0
    f = 2 * np.sin(np.pi * np.clip(fc, 20, SR / 6) / SR)
    d = 1.0 / q
    for i in range(len(x)):
        high = x[i] - low - d * band
        band += f[i] * high
        low += f[i] * band
        y[i] = band
    return y


def onepole(x, fc, kind="low"):
    a = np.exp(-2 * np.pi * fc / SR)
    y = np.zeros_like(x)
    s = 0.0
    for i in range(len(x)):
        s = (1 - a) * x[i] + a * s
        y[i] = s
    return y if kind == "low" else x - y


def env(n, attack, release_pow=2.0):
    t = np.linspace(0, 1, n)
    a = np.clip(t / attack, 0, 1)
    r = np.clip((1 - t) / (1 - attack), 0, 1) ** release_pow
    return np.sin(a * np.pi / 2) * r


def whoosh(dur=0.55, f0=250, f1=2600, f2=500, q=1.4):
    n = int(SR * dur)
    t = np.linspace(0, 1, n)
    fc = np.where(t < 0.55, f0 + (f1 - f0) * (t / 0.55) ** 1.5, f1 + (f2 - f1) * ((t - 0.55) / 0.45))
    x = svf_bandpass(rng.standard_normal(n), fc, q) * env(n, 0.55, 1.6)
    return x


def marker(dur=2.0):
    """Маркер по бумаге: шум 2–5 кГц, штрихи 6–9 в секунду."""
    n = int(SR * dur)
    t = np.arange(n) / SR
    x = svf_bandpass(rng.standard_normal(n), np.full(n, 3400.0), 0.9)
    rate = 7 + 1.5 * np.sin(2 * np.pi * 0.7 * t)
    phase = np.cumsum(rate) / SR
    strokes = np.clip(np.sin(2 * np.pi * phase), 0, 1) ** 0.6
    return x * (0.25 + 0.75 * strokes) * env(n, 0.03, 0.3)


def loop(x, fade=1.0):
    """Бесшовная петля: конец плавно переходит в начало."""
    m = int(SR * fade)
    head, body, tail = x[:m], x[m:-m], x[-m:]
    w = np.linspace(0, 1, m)
    return np.concatenate([tail * (1 - w) + head * w, body])


def amb_fire(dur=13.0):
    n = int(SR * dur)
    rumble = onepole(onepole(rng.standard_normal(n), 180), 180) * 3.0
    hiss = onepole(rng.standard_normal(n), 3000, "high") * 0.05
    crack = np.zeros(n)
    t = 0.0
    while t < dur - 0.1:
        t += rng.exponential(1 / 9)
        i = int(t * SR)
        L = int(SR * rng.uniform(0.004, 0.025))
        if i + L >= n:
            break
        burst = rng.standard_normal(L) * np.exp(-np.linspace(0, 6, L)) * rng.uniform(0.2, 1.0) ** 2
        crack[i:i + L] += burst
        if rng.random() < 0.15:  # «очередь» мелких щелчков
            for k in range(rng.integers(2, 6)):
                j = i + int(SR * rng.uniform(0.01, 0.12))
                L2 = int(SR * 0.005)
                if j + L2 < n:
                    crack[j:j + L2] += rng.standard_normal(L2) * np.exp(-np.linspace(0, 6, L2)) * 0.3
    crack = onepole(crack, 900, "high")
    return loop(rumble * 0.5 + hiss + crack * 0.9)


def amb_rain(dur=13.0):
    n = int(SR * dur)
    base = onepole(onepole(rng.standard_normal(n), 900, "high"), 7000) * 0.35
    drops = np.zeros(n)
    for _ in range(int(dur * 120)):
        i = rng.integers(0, n - 400)
        L = rng.integers(60, 300)
        drops[i:i + L] += rng.standard_normal(L) * np.exp(-np.linspace(0, 5, L)) * rng.uniform(0.05, 0.4)
    drops = onepole(drops, 1500, "high")
    swell = 0.85 + 0.15 * np.sin(2 * np.pi * np.arange(n) / SR / 6.5)
    return loop((base + drops) * swell)


def amb_wind(dur=13.0):
    n = int(SR * dur)
    t = np.arange(n) / SR
    fc = 420 + 260 * np.sin(2 * np.pi * t / 6.5) + 120 * np.sin(2 * np.pi * t / 2.6 + 1)
    x = svf_bandpass(rng.standard_normal(n), fc, 2.2)
    gust = 0.45 + 0.35 * (np.sin(2 * np.pi * t / 6.5 - 0.5) * 0.5 + 0.5) + 0.2 * (np.sin(2 * np.pi * t / 2.1) * 0.5 + 0.5)
    return loop(x * gust)


def crackle(n, rate, length=(0.002, 0.01), amp=(0.2, 1.0)):
    """Россыпь щелчков: rate в секунду; основа звуков бумаги."""
    x = np.zeros(n)
    t = 0.0
    dur = n / SR
    while True:
        t += rng.exponential(1 / rate)
        if t >= dur:
            break
        i = int(t * SR)
        L = int(SR * rng.uniform(*length))
        if i + L >= n:
            break
        x[i:i + L] += rng.standard_normal(L) * np.exp(-np.linspace(0, 5, L)) * rng.uniform(*amp)
    return x


def paper(dur=0.28):
    """Лист бумаги ложится на стол: мягкий шорох с хрустом."""
    n = int(SR * dur)
    hiss = onepole(onepole(rng.standard_normal(n), 1800, "high"), 7000) * 0.5
    cr = onepole(crackle(n, 140, (0.001, 0.004), (0.1, 0.6)), 1500, "high")
    return (hiss + cr) * env(n, 0.12, 2.2)


def tear(dur=0.5):
    """Рвётся бумага: плотный треск, нарастает и обрывается."""
    n = int(SR * dur)
    cr = onepole(crackle(n, 900, (0.0007, 0.003), (0.2, 1.0)), 900, "high")
    hiss = onepole(rng.standard_normal(n), 2500, "high") * 0.25
    t = np.linspace(0, 1, n)
    shape = np.clip(t / 0.15, 0, 1) * np.clip((1 - t) / 0.12, 0, 1) * (0.7 + 0.3 * np.sin(t * 40))
    return (cr + hiss) * shape


def tape(dur=0.38):
    """Скотч отрывают от рулона: высокий «вжик» с частыми щелчками."""
    n = int(SR * dur)
    t = np.arange(n) / SR
    rate = 60 + 140 * (t / dur)
    am = 0.5 + 0.5 * np.sign(np.sin(2 * np.pi * np.cumsum(rate) / SR))
    x = svf_bandpass(rng.standard_normal(n), np.full(n, 3800.0), 1.6) * am
    return x * env(n, 0.08, 1.2)


def crumple(dur=0.75):
    """Лист сминают в комок: редкий крупный хруст."""
    n = int(SR * dur)
    cr = onepole(crackle(n, 260, (0.002, 0.012), (0.2, 1.0)), 600, "high")
    return cr * env(n, 0.1, 0.8)


# ───────── ЗВУКИ НИШ (сервер подменяет ими обычные звуки кита: NICHE_SFX в server/sfx.js) ─────────
nrng = np.random.default_rng(11)  # свой генератор: --niche не меняет остальные звуки


def tone(n, f, decay, phase=0.0):
    t = np.arange(n) / SR
    return np.sin(2 * np.pi * f * t + phase) * np.exp(-t / decay)


def burst(n, fc_hi, decay):
    t = np.arange(n) / SR
    return onepole(nrng.standard_normal(n), fc_hi, "high") * np.exp(-t / decay)


def flap(dur=0.07):
    """Флажок перекидного табло: два сухих щелчка пластика (финансы, вместо tick)."""
    n = int(SR * dur)
    x = np.zeros(n)
    for k, (d, a) in enumerate([(0.0, 1.0), (0.011, 0.6)]):
        i = int(d * SR)
        L = n - i
        x[i:] += (burst(L, 1800, 0.004) * 0.8 + tone(L, 620 + 140 * k, 0.006) * 0.5) * a
    return x


def cash(dur=1.1):
    """Касса «дзынь»: механический щелчок ящика, затем звон колокольчика (финансы, вместо done)."""
    n = int(SR * dur)
    x = np.zeros(n)
    L = int(SR * 0.05)
    x[:L] += burst(L, 900, 0.01) * 0.7 + tone(L, 180, 0.015) * 0.6  # «ка» — ящик
    i = int(SR * 0.07)
    m = n - i
    f = 2350.0
    for r, a, d in [(1.0, 1.0, 0.45), (2.76, 0.45, 0.25), (5.4, 0.25, 0.12), (1.5, 0.3, 0.35)]:
        x[i:] += tone(m, f * r, d, nrng.uniform(0, 6)) * a
    # монеты звякнули в лотке
    for _ in range(5):
        j = int(SR * nrng.uniform(0.09, 0.3))
        k = int(SR * 0.08)
        if j + k < n:
            x[j:j + k] += tone(k, nrng.uniform(3800, 5200), 0.02) * 0.18
    return x


def stamp(dur=0.32):
    """Резиновый штамп по бумаге: глухой удар и шорох (финансы, вместо slam)."""
    n = int(SR * dur)
    t = np.arange(n) / SR
    body = np.sin(2 * np.pi * (95 - 40 * t / dur) * t) * np.exp(-t / 0.05)
    knock = onepole(nrng.standard_normal(n), 700) * np.exp(-t / 0.02) * 1.5
    rustle = onepole(onepole(nrng.standard_normal(n), 1800, "high"), 6000) * np.exp(-t / 0.08) * 0.15
    return body + knock + rustle


def blip(dur=0.035):
    """Цифровой тик (технологии, вместо tick)."""
    n = int(SR * dur)
    return tone(n, 2100, 0.008) + tone(n, 4200, 0.004) * 0.25


def beep_ok(dur=0.3):
    """Сигнал «готово»: два тона вверх (технологии, вместо done)."""
    n = int(SR * dur)
    x = np.zeros(n)
    for k, f in enumerate([988, 1480]):
        i, L = int(SR * 0.11 * k), int(SR * 0.1)
        t = np.arange(L) / SR
        s = np.sin(2 * np.pi * f * t) + np.sin(2 * np.pi * 3 * f * t) * 0.12
        x[i:i + L] += s * np.clip(t / 0.004, 0, 1) * np.clip((0.1 - t) / 0.02, 0, 1)
    return x


def impact_digital(dur=0.5):
    """Удар с цифровым хрустом: низкий провал и «битый» шум (технологии, вместо thump)."""
    n = int(SR * dur)
    t = np.arange(n) / SR
    f = 130 * np.exp(-t / 0.12) + 42
    sub = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.18)
    L = int(SR * 0.09)
    crush = np.zeros(n)
    nz = nrng.standard_normal(L) * np.exp(-np.arange(L) / SR / 0.03)
    crush[:L] = np.repeat(np.round(nz[::12] * 3) / 3, 12)[:L]  # грубая выборка + 3 уровня = «битый» звук
    return sub + onepole(crush, 300, "high") * 0.35


def key(dur=0.06):
    """Клавиша клавиатуры: нажатие и отпускание (технологии, вместо click у Dymo)."""
    n = int(SR * dur)
    x = np.zeros(n)
    for d, a in [(0.0, 1.0), (0.028, 0.45)]:
        i = int(d * SR)
        L = n - i
        x[i:] += (burst(L, 2500, 0.003) + tone(L, 330, 0.006) * 0.6) * a * nrng.uniform(0.85, 1.0)
    return x


def pencil(dur=2.0):
    """Карандаш по чертежу: суше и выше маркера, с зернистыми штрихами (технологии, вместо marker)."""
    n = int(SR * dur)
    t = np.arange(n) / SR
    x = svf_bandpass(nrng.standard_normal(n), np.full(n, 5200.0), 1.3)
    grain = np.zeros(n)
    tt = 0.0
    while tt < dur - 0.01:
        tt += nrng.exponential(1 / 220)
        i = int(tt * SR)
        if i + 40 < n:
            grain[i:i + 40] += nrng.standard_normal(40) * np.exp(-np.linspace(0, 6, 40)) * nrng.uniform(0.2, 1)
    rate = 9 + 2 * np.sin(2 * np.pi * 0.6 * t)
    strokes = np.clip(np.sin(2 * np.pi * np.cumsum(rate) / SR), 0, 1) ** 0.5
    return (x * 0.7 + onepole(grain, 2500, "high") * 0.5) * (0.2 + 0.8 * strokes) * env(n, 0.03, 0.3)


def typekey(dur=0.09):
    """Клавиша пишущей машинки: удар литеры по валику, сухой и металлический (досье, вместо tick и click)."""
    n = int(SR * dur)
    x = np.zeros(n)
    L = n
    x += burst(L, 1400, 0.006) * 1.0 + tone(L, 210, 0.012) * 0.7 + tone(L, 3100, 0.004) * 0.25
    i = int(SR * 0.035)
    x[i:] += burst(n - i, 2200, 0.004) * 0.35  # рычаг вернулся
    return x


def typebell(dur=0.9):
    """Звонок каретки пишущей машинки «дзинь» (досье, вместо done)."""
    n = int(SR * dur)
    x = np.zeros(n)
    L = int(SR * 0.04)
    x[:L] += burst(L, 1200, 0.006) * 0.6
    i = int(SR * 0.02)
    m = n - i
    for r, a, d in [(1.0, 1.0, 0.35), (2.4, 0.4, 0.18), (4.1, 0.2, 0.1)]:
        x[i:] += tone(m, 3150 * r, d, nrng.uniform(0, 6)) * a
    return x


def pin(dur=0.12):
    """Канцелярская кнопка входит в пробку: мягкий тычок и тонкий металлический щелчок (досье, вместо plop)."""
    n = int(SR * dur)
    t = np.arange(n) / SR
    thud = onepole(nrng.standard_normal(n), 900) * np.exp(-t / 0.012) * 1.2
    tick = tone(n, 4200, 0.003) * 0.3
    return thud + tick + np.sin(2 * np.pi * 160 * t) * np.exp(-t / 0.02) * 0.5


def boom_low(dur=1.2):
    """Низкий нуарный удар с хвостом (досье, вместо thump — наезд камеры на ключевом слове)."""
    n = int(SR * dur)
    t = np.arange(n) / SR
    f = 70 * np.exp(-t / 0.4) + 34
    sub = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.45)
    hit = onepole(nrng.standard_normal(n), 500) * np.exp(-t / 0.03) * 0.8
    tail = onepole(nrng.standard_normal(n), 300) * np.exp(-t / 0.5) * 0.12
    return sub + hit + tail


def shutter(dur=0.22):
    """Затвор моментальной камеры: два щелчка и короткое жужжание выдачи снимка (полароид)."""
    n = int(SR * dur)
    x = np.zeros(n)
    for d, a in [(0.0, 1.0), (0.045, 0.7)]:
        i = int(d * SR)
        x[i:] += (burst(n - i, 2000, 0.004) + tone(n - i, 900, 0.005) * 0.4) * a
    i = int(SR * 0.08)
    t = np.arange(n - i) / SR
    x[i:] += np.sign(np.sin(2 * np.pi * 95 * t)) * np.exp(-t / 0.06) * 0.08
    return x


def whistle(dur=0.42):
    """Свисток тренера: короткая трель горошины около 2,9 кГц (GainScan · Gorilla Coach, первый кадр хука)."""
    n = int(SR * dur)
    t = np.arange(n) / SR
    trill = np.sin(2 * np.pi * 34 * t)                      # горошина: ~34 Гц
    f = 2900 + 120 * trill + 180 * np.exp(-t / 0.03)         # лёгкий заход сверху
    ph = 2 * np.pi * np.cumsum(f) / SR
    body = np.sin(ph) + 0.35 * np.sin(2 * ph) + 0.12 * np.sin(3 * ph)
    air = svf_bandpass(nrng.standard_normal(n), np.full(n, 3000.0), 2.0) * 0.25
    amp = (0.72 + 0.28 * trill) * np.clip(t / 0.012, 0, 1) * np.clip((dur - t) / 0.07, 0, 1)
    return (body + air) * amp


def niche():
    write("flap", flap())
    write("cash", cash())
    write("stamp", stamp())
    write("blip", blip())
    write("beep_ok", beep_ok())
    write("impact_digital", impact_digital())
    write("key", key())
    write("pencil", pencil())
    # досье — после старых: случайные числа старых звуков не сдвигаются
    write("typekey", typekey())
    write("typebell", typebell())
    write("pin", pin())
    write("boom_low", boom_low())
    write("shutter", shutter())
    write("whistle", whistle())
    print("ok: niche sounds in", OUT)


def main():
    if "--niche" in sys.argv:
        return niche()
    write("whoosh", whoosh())
    write("whoosh_soft", whoosh(0.4, 200, 1400, 350, 1.0) * 0.6)
    write("marker", marker())
    write("amb_fire", amb_fire())
    write("amb_rain", amb_rain())
    write("amb_wind", amb_wind())
    write("paper", paper())
    write("tear", tear())
    write("tape", tape())
    write("crumple", crumple())
    niche()
    src = sys.argv[1] if len(sys.argv) > 1 else None
    if src:
        for name, rel in KENNEY.items():
            f = os.path.join(src, rel)
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", f, "-ac", "1", "-ar", str(SR), "-c:a", "libvorbis", "-q:a", "5",
                            os.path.join(OUT, name + ".ogg")], check=True)
    print("ok:", len(os.listdir(OUT)), "files in", OUT)


if __name__ == "__main__":
    main()
