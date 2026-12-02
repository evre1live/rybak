#!/usr/bin/env python3
"""Голоса жителей (этап 46): реплики деда Матвея и скупщика бухты — одной дорожкой.

  python3 tools/voices.py <папка с исходниками>

Исходники — записи ElevenLabs (mp3), по одной на реплику: <ключ>.mp3, ключи и порядок — в tools/voices.json (там же текст,
голос и md5 каждой записи: исходник с другой суммой не берётся). Сами исходники в игру не входят.
Готовое:
  public/audio/sfx-voices.webm  реплики подряд (Opus, моно) с паузами между ними;
  client/voicetape.js           где в дорожке каждая реплика: VOICE_TAPE[ключ] = [начало, длина] в секундах.
Каждая запись: срез низа (до 70 Гц), тишина по краям срезается (остаётся 30 мс до и 150 мс после), громкость речи
выравнивается (средняя по звучащим кускам — −20 дБ, пики не выше −1 дБ). Готовая дорожка читается обратно: каждая реплика
должна звучать на своём месте, а паузы между ними — молчать.
Нужны ffmpeg (с libopus), numpy и scipy.
"""
import sys, os, json, hashlib, subprocess
import numpy as np
from scipy.signal import butter, sosfiltfilt

SR = 48000
GAP = 0.25  # пауза между репликами, с
KBPS = 32
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
db = lambda x: 20 * np.log10(max(float(x), 1e-9))


def dec(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-f', 'f32le', '-ac', '1', '-ar', str(SR), '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).astype(np.float64)


def hp(y, hz=70):
    return sosfiltfilt(butter(2, hz, 'hp', fs=SR, output='sos'), y)


def frames_db(y, win=480):
    n = len(y) // win
    f = y[:n * win].reshape(n, win)
    return 20 * np.log10(np.sqrt((f ** 2).mean(axis=1)) + 1e-9), win


def prep(y):
    y = hp(y)
    e, win = frames_db(y)
    thr = e.max() - 40
    on = np.where(e > thr)[0]
    a = max(0, on[0] * win - int(0.03 * SR))
    b = min(len(y), (on[-1] + 1) * win + int(0.15 * SR))
    y = y[a:b].copy()
    # громкость речи: средняя по звучащим кадрам
    e, win = frames_db(y)
    voiced = e > e.max() - 30
    f = y[:len(e) * win].reshape(len(e), win)[voiced]
    rms = np.sqrt((f ** 2).mean())
    y *= 10 ** ((-20 - db(rms)) / 20)
    pk = np.abs(y).max()
    if pk > 10 ** (-1 / 20):
        y *= 10 ** (-1 / 20) / pk
    # мягкие края: 5 мс в начале, 60 мс в конце
    n0, n1 = int(0.005 * SR), int(0.06 * SR)
    y[:n0] *= np.linspace(0, 1, n0)
    y[-n1:] *= np.linspace(1, 0, n1)
    return y


def enc(path, y):
    raw = np.clip(y, -1, 1).astype(np.float32).tobytes()
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libopus', '-b:a', f'{KBPS}k', '-vbr', 'on',
                    '-compression_level', '10', '-application', 'audio', '-frame_duration', '20', '-fflags', '+bitexact', '-flags:a', '+bitexact', path], input=raw, check=True)


def main():
    if len(sys.argv) < 2:
        print(__doc__)
        sys.exit(1)
    src = sys.argv[1]
    # VOICES_SPEC и VOICES_OUT — только для проверки самого инструмента: другая опись и папка для готового
    spec = json.load(open(os.environ.get('VOICES_SPEC') or os.path.join(ROOT, 'tools/voices.json'), encoding='utf-8'))
    dst = os.environ.get('VOICES_OUT') or ROOT
    parts, tape, t = [np.zeros(int(GAP * SR))], {}, GAP
    for ln in spec['lines']:
        p = os.path.join(src, ln['id'] + '.mp3')
        md5 = hashlib.md5(open(p, 'rb').read()).hexdigest()
        if md5 != ln['md5']:
            sys.exit(f'{ln["id"]}: md5 {md5}, ждали {ln["md5"]}')
        y = prep(dec(p))
        tape[ln['id']] = [round(t, 3), round(len(y) / SR, 3)]
        parts += [y, np.zeros(int(GAP * SR))]
        t += len(y) / SR + GAP
    out = os.path.join(dst, 'public/audio/sfx-voices.webm')
    enc(out, np.concatenate(parts))
    # проверка: дорожка, прочитанная обратно, звучит там, где опись, и молчит в паузах
    back = dec(out)
    for k, (a, d) in tape.items():
        seg = back[int(a * SR):int((a + d) * SR)]
        gap = back[int((a + d + 0.08) * SR):int((a + d + GAP - 0.08) * SR)]
        if db(np.sqrt((seg ** 2).mean())) < -32 or (len(gap) and db(np.abs(gap).max()) > -40):
            sys.exit(f'{k}: в дорожке не на месте (речь {db(np.sqrt((seg ** 2).mean())):.1f} дБ, пауза {db(np.abs(gap).max()) if len(gap) else -99:.1f} дБ)')
    js = ['// Сделано tools/voices.py из tools/voices.json — руками не править.',
          '/** Голоса жителей: где в дорожке audio/sfx-voices.webm каждая реплика — [начало, длина] в секундах. */',
          'export const VOICE_TAPE = {']
    js += [f"  '{k}': [{a}, {d}]," for k, (a, d) in tape.items()]
    js[-1] = js[-1].rstrip(',')
    js += ['};', '']
    open(os.path.join(dst, 'client/voicetape.js'), 'w', encoding='utf-8').write('\n'.join(js))
    print(f'  public/audio/sfx-voices.webm  {len(tape)} реплик, {t:.1f} с, {os.path.getsize(out) // 1024} КБ')


if __name__ == '__main__':
    main()
