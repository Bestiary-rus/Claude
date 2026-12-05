# -*- coding: utf-8 -*-
"""
Озвучка текста своими голосами (Coqui XTTS-v2) с веб-интерфейсом.
Запускается в Google Colab (см. XTTS_Voice.ipynb), управляется с телефона через браузер.
"""
import os
import re
import shutil
import subprocess
import datetime

os.environ["COQUI_TOS_AGREED"] = "1"  # согласие с лицензией модели XTTS (CPML, некоммерческое использование)

import numpy as np
import soundfile as sf
import torch
import torchaudio.functional as AF
import gradio as gr

# ---------------------------------------------------------------- папки
BASE = os.environ.get("XTTS_BASE", "/content/drive/MyDrive/XTTS")
VOICES = os.path.join(BASE, "voices")
OUTPUTS = os.path.join(BASE, "outputs")
os.makedirs(VOICES, exist_ok=True)
os.makedirs(OUTPUTS, exist_ok=True)

AUDIO_EXT = (".wav", ".mp3", ".m4a", ".ogg", ".opus", ".flac", ".aac", ".amr", ".3gp", ".webm", ".mp4", ".wma")

LANGS = {
    "Русский": "ru", "Английский": "en", "Украинский (нет в модели → ru)": "ru",
    "Немецкий": "de", "Французский": "fr", "Испанский": "es", "Итальянский": "it",
    "Португальский": "pt", "Польский": "pl", "Турецкий": "tr", "Чешский": "cs",
    "Нидерландский": "nl", "Арабский": "ar", "Китайский": "zh-cn", "Японский": "ja",
    "Корейский": "ko", "Венгерский": "hu", "Хинди": "hi",
}
CHAR_LIMIT = {"zh-cn": 70, "ja": 70, "ko": 90}


# ---------------------------------------------------------------- модель
# Свой загрузчик аудио: обходит проблемы новых torchaudio (torchcodec) в Colab.
import TTS.tts.models.xtts as xtts_mod


def _load_audio(path, sampling_rate):
    data, sr = sf.read(path, dtype="float32", always_2d=True)
    audio = torch.from_numpy(data.mean(axis=1)).unsqueeze(0)
    if sr != sampling_rate:
        audio = AF.resample(audio, sr, sampling_rate)
    return audio.clamp(-1, 1)


xtts_mod.load_audio = _load_audio

from TTS.api import TTS  # noqa: E402

DEVICE = "cuda" if torch.cuda.is_available() else "cpu"
print(f"Загружаю XTTS-v2 на {DEVICE} ...")
_tts = TTS("tts_models/multilingual/multi-dataset/xtts_v2").to(DEVICE)
MODEL = _tts.synthesizer.tts_model
SR = MODEL.config.audio.output_sample_rate  # 24000
print("Модель готова.")


# ---------------------------------------------------------------- утилиты
def ffmpeg(*args):
    r = subprocess.run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", *args],
                       capture_output=True, text=True)
    if r.returncode != 0:
        raise gr.Error("ffmpeg: " + r.stderr.strip()[-400:])


def safe_name(s):
    s = re.sub(r"[^\w\- ]+", "", (s or "").strip(), flags=re.UNICODE).strip()
    return s.replace(" ", "_")[:60]


def list_voices():
    return sorted(d for d in os.listdir(VOICES) if os.path.isdir(os.path.join(VOICES, d)))


def voice_samples(name):
    d = os.path.join(VOICES, name)
    return sorted(os.path.join(d, f) for f in os.listdir(d) if f.startswith("sample_") and f.endswith(".wav"))


def voices_info():
    names = list_voices()
    if not names:
        return "Голосов пока нет. Добавьте первый во вкладке «Голоса»."
    lines = []
    for n in names:
        total = sum(sf.info(p).duration for p in voice_samples(n))
        lines.append(f"• **{n}** — образцов: {len(voice_samples(n))}, всего {total:.0f} сек")
    return "\n".join(lines)


_latent_cache = {}


def get_latents(name):
    d = os.path.join(VOICES, name)
    cache = os.path.join(d, "latents.pt")
    samples = voice_samples(name)
    if not samples:
        raise gr.Error(f"У голоса «{name}» нет образцов.")
    stamp = tuple((p, os.path.getmtime(p)) for p in samples)
    if name in _latent_cache and _latent_cache[name][0] == stamp:
        return _latent_cache[name][1]
    if os.path.exists(cache):
        saved = torch.load(cache, map_location=DEVICE)
        if saved.get("stamp") == [list(x) for x in stamp]:
            lat = (saved["gpt"].to(DEVICE), saved["spk"].to(DEVICE))
            _latent_cache[name] = (stamp, lat)
            return lat
    gpt, spk = MODEL.get_conditioning_latents(audio_path=samples, gpt_cond_len=30, max_ref_length=60)
    torch.save({"stamp": [list(x) for x in stamp], "gpt": gpt.cpu(), "spk": spk.cpu()}, cache)
    _latent_cache[name] = (stamp, (gpt, spk))
    return gpt, spk


def pack(parts, limit):
    """Склеивает части в куски <= limit; слишком длинную часть режет по словам."""
    out, buf = [], ""
    for part in parts:
        sub = pack(part.split(), limit) if len(part) > limit and " " in part else [part]
        for w in sub:
            if buf and len(buf) + 1 + len(w) > limit:
                out.append(buf)
                buf = w
            else:
                buf = (buf + " " + w).strip()
    if buf:
        out.append(buf)
    return out


def split_text(text, limit):
    """Абзацы -> куски не длиннее limit символов (по предложениям, затем по запятым/пробелам)."""
    text = text.replace("\r", "")
    text = re.sub(r"[«»“”„]", '"', text)
    text = text.replace("…", "...").replace("—", " - ").replace("–", " - ")
    paragraphs = [re.sub(r"\s+", " ", p).strip() for p in re.split(r"\n\s*\n|\n", text)]
    result = []
    for p in paragraphs:
        if not p:
            continue
        chunks, cur = [], ""
        for s in re.split(r"(?<=[.!?;])\s+", p):
            pieces = pack(re.split(r"(?<=[,:])\s+", s), limit) if len(s) > limit else [s]
            for piece in pieces:
                if cur and len(cur) + 1 + len(piece) > limit:
                    chunks.append(cur)
                    cur = piece
                else:
                    cur = (cur + " " + piece).strip()
        if cur:
            chunks.append(cur)
        if chunks:
            result.append(chunks)
    return result


def read_text_file(f):
    if f is None:
        return ""
    raw = open(f if isinstance(f, str) else f.name, "rb").read()
    for enc in ("utf-8-sig", "cp1251", "utf-16"):
        try:
            return raw.decode(enc)
        except UnicodeDecodeError:
            pass
    return raw.decode("utf-8", errors="ignore")


# ---------------------------------------------------------------- действия
def log(*a):
    print(datetime.datetime.now().strftime("[%H:%M:%S]"), *a, flush=True)


def add_voice(name, files, progress=gr.Progress()):
    name = safe_name(name)
    if not name:
        raise gr.Error("Введите название голоса.")
    if not files:
        raise gr.Error("Загрузите хотя бы один аудиофайл с голосом (дождитесь, пока он появится в списке).")
    log(f"Сохраняю голос «{name}», файлов: {len(files)}")
    d = os.path.join(VOICES, name)
    os.makedirs(d, exist_ok=True)
    n = len(voice_samples(name))
    for i, f in enumerate(files):
        src = f if isinstance(f, str) else f.name
        progress(i / len(files), desc=f"Обрабатываю файл {i + 1}/{len(files)}")
        log(f"  файл {i + 1}: {os.path.basename(src)} ({os.path.getsize(src) / 1e6:.1f} МБ)")
        n += 1
        tmp = f"/tmp/xtts_sample_{n:02d}.wav"
        # первые 2 минуты, моно 22.05 кГц, срез гула, обрезка тишины в начале и конце
        ffmpeg("-i", src, "-vn", "-t", "120", "-ac", "1", "-ar", "22050", "-af",
               "highpass=f=70,silenceremove=start_periods=1:start_threshold=-45dB,"
               "areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse",
               tmp)
        shutil.move(tmp, os.path.join(d, f"sample_{n:02d}.wav"))
    total = sum(sf.info(p).duration for p in voice_samples(name))
    log(f"  готово, всего {total:.0f} сек")
    tip = "" if total >= 6 else "  ⚠️ Мало аудио: лучше 10–60 сек чистой речи."
    v = list_voices()
    return (f"✅ Голос «{name}» сохранён ({total:.0f} сек образцов).{tip}",
            gr.update(choices=v, value=name), gr.update(choices=v, value=name), voices_info())


def refresh_voices():
    v = list_voices()
    first = v[0] if v else None
    return gr.update(choices=v, value=first), gr.update(choices=v, value=first), voices_info()


def delete_voice(name):
    if name and os.path.isdir(os.path.join(VOICES, name)):
        shutil.rmtree(os.path.join(VOICES, name))
        _latent_cache.pop(name, None)
    v = list_voices()
    first = v[0] if v else None
    return (f"🗑 Голос «{name}» удалён.", gr.update(choices=v, value=first),
            gr.update(choices=v, value=first), voices_info())


def synthesize(voice, text, text_file, lang_label, speed, temperature, pause, normalize, formats,
               progress=gr.Progress()):
    if not voice:
        raise gr.Error("Сначала выберите (или добавьте) голос.")
    file_text = read_text_file(text_file)
    text = (file_text or text or "").strip()
    if not text:
        raise gr.Error("Нет текста для озвучки.")
    if not formats:
        formats = ["MP3"]
    lang = LANGS.get(lang_label, "ru")
    log(f"Озвучка: голос «{voice}», {len(text)} символов")
    progress(0, desc="Готовлю голос")
    gpt, spk = get_latents(voice)
    paragraphs = split_text(text, CHAR_LIMIT.get(lang, 170))
    total = sum(len(p) for p in paragraphs)

    small_gap = np.zeros(int(SR * 0.15), dtype=np.float32)
    par_gap = np.zeros(int(SR * pause), dtype=np.float32)
    parts, done = [], 0
    for pi, chunks in enumerate(paragraphs):
        for ci, chunk in enumerate(chunks):
            progress(done / total, desc=f"Озвучиваю {done + 1}/{total}")
            with torch.inference_mode():
                out = MODEL.inference(chunk, lang, gpt, spk, temperature=float(temperature),
                                      speed=float(speed), repetition_penalty=5.0, top_p=0.85,
                                      top_k=50, enable_text_splitting=False)
            wav = np.asarray(out["wav"], dtype=np.float32)
            parts.append(wav)
            if ci < len(chunks) - 1:
                parts.append(small_gap)
            done += 1
        if pi < len(paragraphs) - 1:
            parts.append(par_gap)
    audio = np.concatenate(parts)

    progress(1.0, desc="Сохраняю файлы")
    stamp = datetime.datetime.now().strftime("%Y%m%d_%H%M%S")
    first_words = safe_name(" ".join(text.split()[:4]))[:30]
    base = os.path.join(OUTPUTS, f"{stamp}_{voice}_{first_words}")
    raw = base + "_raw.wav"
    sf.write(raw, audio, SR, subtype="FLOAT")

    af = ["-af", "loudnorm=I=-16:TP=-1.5:LRA=11"] if normalize else []
    common = ["-i", raw, *af, "-ac", "1", "-ar"]
    files = []
    if "MP3" in formats:
        ffmpeg(*common, "44100", "-c:a", "libmp3lame", "-b:a", "320k", base + ".mp3")
        files.append(base + ".mp3")
    if "WAV" in formats:
        ffmpeg(*common, "44100", "-c:a", "pcm_s16le", base + ".wav")
        files.append(base + ".wav")
    if "FLAC" in formats:
        ffmpeg(*common, "44100", "-c:a", "flac", base + ".flac")
        files.append(base + ".flac")
    if "OGG" in formats:
        ffmpeg(*common, "48000", "-c:a", "libopus", "-b:a", "128k", base + ".ogg")
        files.append(base + ".ogg")
    os.remove(raw)
    log("  готово:", ", ".join(os.path.basename(f) for f in files))
    dur = len(audio) / SR
    msg = f"✅ Готово: {dur:.0f} сек, кусков: {total}. Файлы также лежат на Google Диске: {OUTPUTS}"
    return files[0], files, msg


# ---------------------------------------------------------------- интерфейс
def build_ui():
    v = list_voices()
    with gr.Blocks(title="Озвучка XTTS") as demo:
        gr.Markdown("## 🎙 Озвучка текста своими голосами (XTTS-v2)")
        with gr.Tab("Озвучить"):
            voice = gr.Dropdown(v, value=v[0] if v else None, label="Голос")
            text = gr.Textbox(lines=8, label="Текст", placeholder="Вставьте текст сюда…")
            text_file = gr.File(label="…или загрузите .txt файл (заменит текст из поля)",
                                file_types=[".txt"])
            with gr.Accordion("Настройки", open=False):
                lang = gr.Dropdown(list(LANGS), value="Русский", label="Язык текста")
                speed = gr.Slider(0.7, 1.4, value=1.0, step=0.05, label="Скорость речи")
                temperature = gr.Slider(0.1, 1.0, value=0.65, step=0.05,
                                        label="Выразительность (ниже = ровнее и стабильнее)")
                pause = gr.Slider(0.0, 2.0, value=0.6, step=0.1, label="Пауза между абзацами, сек")
                normalize = gr.Checkbox(True, label="Выровнять громкость (как у подкастов)")
                formats = gr.CheckboxGroup(["MP3", "WAV", "FLAC", "OGG"], value=["MP3", "WAV"],
                                           label="Форматы файлов")
            go = gr.Button("▶ Озвучить", variant="primary")
            status = gr.Markdown()
            player = gr.Audio(label="Прослушать", type="filepath")
            out_files = gr.File(label="Скачать", file_count="multiple")
            go.click(synthesize, [voice, text, text_file, lang, speed, temperature, pause, normalize, formats],
                     [player, out_files, status])

        with gr.Tab("Голоса"):
            gr.Markdown(
                "Загрузите 1–5 записей **одного человека**: чистая речь без музыки и шума, "
                "всего 10–60 секунд. Подойдут любые форматы (голосовые из Telegram, диктофон, mp3, видео).\n\n"
                "Чтобы дополнить существующий голос — введите то же название.\n\n"
                "⏳ После выбора файла **дождитесь, пока он появится в списке ниже**, и только потом жмите «Сохранить». "
                "Если кнопка крутится больше минуты — обновите страницу: голос скорее всего уже сохранён "
                "и появится в списке.")
            vname = gr.Textbox(label="Название голоса", placeholder="например: Диктор_Иван")
            vfiles = gr.File(label="Аудио с голосом", file_count="multiple")
            add_btn = gr.Button("💾 Сохранить голос", variant="primary")
            vstatus = gr.Markdown()
            gr.Markdown("### Сохранённые голоса")
            info = gr.Markdown(voices_info())
            with gr.Row():
                del_sel = gr.Dropdown(v, value=v[0] if v else None, label="Удалить голос")
                del_btn = gr.Button("🗑 Удалить", variant="stop")
            add_btn.click(add_voice, [vname, vfiles], [vstatus, voice, del_sel, info])
            del_btn.click(delete_voice, [del_sel], [vstatus, voice, del_sel, info])
        # при открытии/обновлении страницы подтягиваем актуальный список голосов
        demo.load(refresh_voices, None, [voice, del_sel, info])
    return demo


if __name__ == "__main__":
    build_ui().queue().launch(share=True, debug=True)
