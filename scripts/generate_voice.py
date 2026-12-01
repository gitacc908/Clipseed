"""Озвучка через edge-tts (нейроголоса Microsoft).
Использование: python scripts/generate_voice.py job.json
job.json: {"voice", "rate", "pitch", "items": [{"text", "out"}, ...]}
(или одиночный вариант: {"text", "out", ...})"""
import asyncio
import json
import os
import sys

try:
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")
except Exception:
    pass

if sys.platform == "win32":
    try:
        asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())
    except Exception:
        pass


def main():
    if len(sys.argv) < 2:
        print("Использование: python scripts/generate_voice.py job.json")
        sys.exit(2)

    with open(sys.argv[1], "r", encoding="utf-8") as f:
        cfg = json.load(f)

    try:
        import edge_tts
    except ImportError:
        print("edge-tts не установлен. Выполните: pip install edge-tts")
        sys.exit(3)

    items = cfg.get("items") or [{"text": cfg["text"], "out": cfg["out"]}]
    voice = cfg.get("voice", "ru-RU-DmitryNeural")
    rate = cfg.get("rate", "+0%")
    pitch = cfg.get("pitch", "+0Hz")

    # абзацы озвучиваются параллельно (до PARALLEL сразу): каждый — отдельный запрос к сервису, по одному ~3–10 с на абзац.
    # Сервис иногда не пускает одновременные запросы («No audio was received») — отклонённые абзацы дозапрашиваются по одному.
    PARALLEL = 4
    # паузы между повторами по одному: сбои сервиса («No audio was received») длятся секунды-минуты, частые повторы не помогают
    PAUSES = [2, 5, 10, 20]

    async def one(n, it, sem, tries=3, quiet=False):
        out = it["out"]
        os.makedirs(os.path.dirname(out), exist_ok=True)
        tmp = out + ".tmp"
        last = None
        async with sem:
            for attempt in range(1, tries + 1):
                words = []
                try:
                    # аудио + тайминги слов (WordBoundary) за один проход
                    com = edge_tts.Communicate(it["text"], voice, rate=rate, pitch=pitch, boundary="WordBoundary")
                    with open(tmp, "wb") as fa:
                        async for ch in com.stream():
                            if ch["type"] == "audio":
                                fa.write(ch["data"])
                            elif ch["type"] == "WordBoundary":
                                s0 = ch["offset"] / 1e7
                                words.append({"w": ch["text"], "s": round(s0, 3), "e": round(s0 + ch["duration"] / 1e7, 3)})
                    if os.path.getsize(tmp) < 500:
                        raise RuntimeError("получен пустой аудиофайл")
                    os.replace(tmp, out)
                    with open(out + ".words.json", "w", encoding="utf-8") as fw:
                        json.dump(words, fw, ensure_ascii=False)
                    return None
                except Exception as e:  # сеть, лимиты и т.п. — пробуем ещё раз
                    last = e
                    if not quiet:
                        print(f"Фраза {n}/{len(items)}, попытка {attempt}/{tries} не удалась: {e}", flush=True)
                    if attempt < tries:
                        await asyncio.sleep(PAUSES[min(attempt - 1, len(PAUSES) - 1)])
        return last

    async def run_all():
        # сначала все сразу (по PARALLEL), одна попытка без жалоб; что сервис отклонил — по одному, с повторами
        sem = asyncio.Semaphore(PARALLEL)
        first = await asyncio.gather(*(one(n, it, sem, tries=1, quiet=True) for n, it in enumerate(items, 1)))
        left = [(n, it) for (n, it), e in zip(enumerate(items, 1), first) if e is not None]
        if left:
            print(f"Сервис не пустил одновременные запросы — дозапрашиваю по одному: {len(left)} из {len(items)}", flush=True)
        one_by_one = asyncio.Semaphore(1)
        return [await one(n, it, one_by_one, tries=5) for n, it in left]

    errors = [e for e in asyncio.run(run_all()) if e is not None]
    if errors:
        print(f"Ошибка генерации речи: {errors[0]}")
        sys.exit(1)

    print(f"OK, фраз озвучено: {len(items)}")


main()
