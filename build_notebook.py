# Собирает XTTS_Voice.ipynb из xtts_app.py (запускать после правок в xtts_app.py).
import json

app = open("xtts_app.py", encoding="utf-8").read()


def md(text):
    return {"cell_type": "markdown", "metadata": {}, "source": text.strip("\n").splitlines(True)}


def code(text, title=None):
    meta = {"cellView": "form"} if title else {}
    return {"cell_type": "code", "metadata": meta, "execution_count": None, "outputs": [],
            "source": text.strip("\n").splitlines(True)}


cells = [
    md("""
# 🎙 Озвучка текста своими голосами (Coqui XTTS-v2)

**Как запустить с телефона:**
1. Меню **Среда выполнения → Сменить среду выполнения → T4 GPU** → Сохранить.
2. Меню **Среда выполнения → Выполнить все** (или нажимайте ▶ у каждой ячейки по очереди).
3. Разрешите доступ к Google Диску (там хранятся голоса и готовые аудио).
4. Дождитесь ссылки вида `https://xxxx.gradio.live` в последней ячейке и откройте её — это и есть программа.

Первый запуск ~3–5 минут (скачивание модели ~2 ГБ). Вкладку Colab не закрывайте, пока работаете.
"""),
    code("""
#@title 1. Установка (≈2–3 мин)
сохранять_на_Google_Диск = True #@param {type:"boolean"}
import os, subprocess, torch
if not torch.cuda.is_available():
    print("⚠️ GPU не включён! Среда выполнения → Сменить среду выполнения → T4 GPU. На CPU будет ОЧЕНЬ медленно.")
else:
    print("GPU:", torch.cuda.get_device_name(0))
subprocess.run("pip install -q 'coqui-tts[codec]' six 'transformers==5.22.2'", shell=True, check=True)
if сохранять_на_Google_Диск:
    from google.colab import drive
    try:
        drive.mount('/content/drive')
    except Exception as e:
        raise SystemExit(
            "\\n❌ Google Диск не подключился (" + str(e) + ").\\n"
            "Запустите эту ячейку ещё раз (▶ слева). Во всплывающем окне:\\n"
            "  1) нажмите «Подключиться к Google Диску»;\\n"
            "  2) выберите свой аккаунт;\\n"
            "  3) на экране с разрешениями нажмите «Выбрать все» / поставьте ВСЕ галочки → «Продолжить».\\n"
            "Если окно не появляется — разрешите всплывающие окна для colab.research.google.com.\\n"
            "Можно и без Диска: снимите галочку «сохранять_на_Google_Диск» (но голоса удалятся после отключения)."
        )
    os.environ["XTTS_BASE"] = "/content/drive/MyDrive/XTTS"
else:
    os.environ["XTTS_BASE"] = "/content/XTTS"
print("✅ Установлено. Папка с голосами и аудио:", os.environ["XTTS_BASE"])
""", title=True),
    md("**2. Код программы** — просто запустите ячейку, ничего менять не нужно."),
    code("%%writefile /content/xtts_app.py\n" + app),
    code("""
#@title 3. Запуск — откройте ссылку *.gradio.live, которая появится ниже
import sys
sys.path.insert(0, "/content")
import xtts_app
xtts_app.build_ui().queue().launch(share=True, debug=True)
""", title=True),
]

nb = {
    "cells": cells,
    "metadata": {
        "accelerator": "GPU",
        "colab": {"provenance": [], "gpuType": "T4", "name": "XTTS_Voice.ipynb"},
        "kernelspec": {"display_name": "Python 3", "name": "python3"},
        "language_info": {"name": "python"},
    },
    "nbformat": 4,
    "nbformat_minor": 0,
}
json.dump(nb, open("XTTS_Voice.ipynb", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print("XTTS_Voice.ipynb собран")
