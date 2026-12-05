// Пространство звука (этап 47). Где стоит слушатель — под открытым небом, в лавке, под настилом причала — так и звучит
// мир вокруг:
//  - в лавке короткое эхо комнаты, а улица (море, ветер, дождь, чайки) — глухо, как сквозь стену;
//  - под настилом гулко: низкое, плотное эхо между досками и водой;
//  - звуки с места — объёмные (HRTF): слышно, справа или слева, спереди или сзади, выше или ниже; дальний — тише;
//  - звук из-за стены (говорит продавец в лавке, а мы снаружи) — тише и глуше.
// Эхо считается кодом: отклик комнаты — шум, который затухает и темнеет со временем, плюс несколько ранних отражений.
// Всё подключается к общим шинам Audio2 (sfx, amb, master); без звукового контекста ничего не делает.

const HRTF_OK = typeof window !== 'undefined' && typeof PannerNode !== 'undefined';

/**
 * Отклик помещения: dur — сколько звучит (с), decay — как быстро гаснет (больше — быстрее), lp0/lp1 — до каких частот
 * звенит в начале и в конце (комната «темнеет»), early — ранние отражения [задержка с, громкость], boom — подъём низа.
 */
export function impulse(ctx, { dur = 0.6, decay = 3, lp0 = 7000, lp1 = 1500, early = [], boom = 0, seed = 1 } = {}) {
  const sr = ctx.sampleRate;
  const n = Math.max(1, Math.floor(sr * dur));
  const buf = ctx.createBuffer(2, n, sr);
  let s = seed * 9301 + 49297;
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280) * 2 - 1;
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let lp = 0;
    let lo = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const k = t / dur;
      // однополюсный фильтр: частота среза уходит от lp0 к lp1 — хвост темнее начала
      const fc = lp0 + (lp1 - lp0) * Math.min(1, k * 1.6);
      const a = 1 - Math.exp((-2 * Math.PI * fc) / sr);
      lp += (rnd() - lp) * a;
      lo += (lp - lo) * 0.02; // гул: самое низкое из того же шума
      const env = Math.exp(-decay * t) * (1 - k) * Math.min(1, t * 400);
      d[i] = (lp + lo * boom * 6) * env;
    }
    // ранние отражения: короткие щелчки с разными задержками в левом и правом ухе
    for (const [dt, g] of early) {
      const at = Math.floor((dt * (ch ? 1.07 : 0.94)) * sr);
      for (let j = 0; j < 48 && at + j < n; j++) d[at + j] += g * (rnd() * 0.5 + 0.5) * Math.exp(-j / 9);
    }
  }
  // уровень: чтобы отклик не делал звук громче самого звука
  let e = 0;
  for (let ch = 0; ch < 2; ch++) for (const v of buf.getChannelData(ch)) e += v * v;
  const k = 1 / Math.sqrt(Math.max(1e-9, e / 2));
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < n; i++) d[i] *= k * 0.9;
  }
  return buf;
}

// какие места звучат как: wet — сколько эха у звуков рыбалки и шагов, amb — у звуков улицы, lp и trim — улица сквозь
// стену (частота среза и громкость)
export const ROOMS = {
  open: { hall: 0, pier: 0, amb: 0, lp: 20000, trim: 1 },
  hall: { hall: 0.34, pier: 0, amb: 0.05, lp: 650, trim: 0.5 },
  pier: { hall: 0, pier: 0.5, amb: 0.3, lp: 9000, trim: 0.95 }
};

export class Space {
  /** a — Audio2 (её ctx, шины sfx, amb, master уже заведены). */
  constructor(a) {
    this.a = a;
    const c = (this.ctx = a.ctx);
    this.room = 'open';
    // эхо: общий вход, две комнаты со своими откликами и своей громкостью; вход питают звуки рыбалки и (меньше) улица
    this.in = c.createGain();
    this.sendSfx = c.createGain();
    this.sendSfx.gain.value = 1;
    this.sendAmb = c.createGain();
    this.sendAmb.gain.value = 0;
    a.sfx.connect(this.sendSfx);
    this.sendSfx.connect(this.in);
    this.hallC = c.createConvolver();
    this.hallC.buffer = impulse(c, { dur: 0.75, decay: 6.5, lp0: 6500, lp1: 1800, early: [[0.009, 0.5], [0.017, 0.35], [0.026, 0.25], [0.041, 0.16]], seed: 3 });
    this.pierC = c.createConvolver();
    this.pierC.buffer = impulse(c, { dur: 0.9, decay: 5, lp0: 2600, lp1: 700, early: [[0.006, 0.6], [0.013, 0.5], [0.021, 0.4], [0.029, 0.3], [0.038, 0.22]], boom: 0.5, seed: 7 });
    this.hallW = c.createGain();
    this.hallW.gain.value = 0;
    this.pierW = c.createGain();
    this.pierW.gain.value = 0;
    this.in.connect(this.hallC);
    this.in.connect(this.pierC);
    this.hallC.connect(this.hallW);
    this.pierC.connect(this.pierW);
    this.hallW.connect(a.master);
    this.pierW.connect(a.master);
    // улица сквозь стену: фильтр и громкость на шине окружения (её перецепляет Audio2: amb → ambLP → ambTrim → back)
    this.ambLP = c.createBiquadFilter();
    this.ambLP.type = 'lowpass';
    this.ambLP.frequency.value = 20000;
    this.ambLP.Q.value = 0.5;
    this.ambTrim = c.createGain();
    this.ambTrim.gain.value = 1;
    this.ambLP.connect(this.ambTrim);
    this.ambTrim.connect(this.sendAmb);
    this.sendAmb.connect(this.in);
    this.lis = { x: 0, y: 0, z: 0 };
  }
  /** Где слушатель: room — 'open', 'hall' (лавка) или 'pier' (под настилом). Переходы — мягкие (четверть секунды). */
  setRoom(room) {
    const R = ROOMS[room] || ROOMS.open;
    const t = this.ctx.currentTime;
    if (room !== this.room) this.room = room;
    this.hallW.gain.setTargetAtTime(R.hall, t, 0.25);
    this.pierW.gain.setTargetAtTime(R.pier, t, 0.25);
    this.sendAmb.gain.setTargetAtTime(R.amb, t, 0.25);
    this.ambLP.frequency.setTargetAtTime(R.lp, t, 0.2);
    this.ambTrim.gain.setTargetAtTime(R.trim, t, 0.25);
  }
  /** Уши слушателя — по камере: где она и куда смотрит. */
  listen(cam) {
    const L = this.ctx.listener;
    const e = cam.matrixWorld.elements;
    const [x, y, z] = [e[12], e[13], e[14]];
    const f = [-e[8], -e[9], -e[10]];
    const u = [e[4], e[5], e[6]];
    this.lis.x = x;
    this.lis.y = y;
    this.lis.z = z;
    if (L.positionX) {
      const t = this.ctx.currentTime;
      L.positionX.setValueAtTime(x, t);
      L.positionY.setValueAtTime(y, t);
      L.positionZ.setValueAtTime(z, t);
      L.forwardX.setValueAtTime(f[0], t);
      L.forwardY.setValueAtTime(f[1], t);
      L.forwardZ.setValueAtTime(f[2], t);
      L.upX.setValueAtTime(u[0], t);
      L.upY.setValueAtTime(u[1], t);
      L.upZ.setValueAtTime(u[2], t);
    } else {
      if (L.setPosition) L.setPosition(x, y, z);
      if (L.setOrientation) L.setOrientation(f[0], f[1], f[2], u[0], u[1], u[2]);
    }
  }
  /**
   * Выход для звука с места (x, y, z): объёмный (HRTF), дальний — тише. ref — до скольких метров громкость полная,
   * roll — как быстро она падает дальше, wall — звук из-за стены (тише и глуше), amb — звук улицы (идёт через шину
   * окружения: в лавке глохнет вместе с морем), lp — срезать всё выше стольких герц, bus — своя шина ('mus' — радио:
   * его громкость — ползунок музыки). Возвращает узел-вход и сам
   * «динамик»: его можно двигать (move), пока звук играет.
   */
  spot(x, y, z, { vol = 1, ref = 3, roll = 1, wall = false, amb = false, lp = 0, bus = null } = {}) {
    const c = this.ctx;
    const g = c.createGain();
    g.gain.value = vol * (wall ? 0.45 : 1);
    let out = g;
    const cut = wall ? Math.min(lp || 20000, 750) : lp;
    if (cut) {
      const f = c.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = cut;
      f.Q.value = 0.5;
      out.connect(f);
      out = f;
    }
    const p = c.createPanner();
    p.panningModel = HRTF_OK ? 'HRTF' : 'equalpower';
    // roll = 0 — только сторона: громкость от расстояния уже посчитала игра
    p.distanceModel = roll ? 'inverse' : 'linear';
    p.refDistance = ref;
    p.rolloffFactor = roll;
    p.maxDistance = 10000;
    setPos(p, x, y, z);
    out.connect(p);
    p.connect(bus ? this.a[bus] : amb ? this.a.amb : this.a.sfx);
    g.panner = p;
    g.move = (nx, ny, nz) => setPos(p, nx, ny, nz);
    return g;
  }
}

function setPos(p, x, y, z) {
  if (p.positionX) {
    p.positionX.value = x;
    p.positionY.value = y;
    p.positionZ.value = z;
  } else if (p.setPosition) p.setPosition(x, y, z);
}

/**
 * Где слушатель (для эха): лавка, под настилом или под открытым небом. hall — внутри ли лавки; deckY — высота настила,
 * если над головой настил (иначе null); y — высота глаз.
 */
export function roomOf({ hall, deckY, y }) {
  if (hall) return 'hall';
  if (deckY != null && y < deckY - 0.05) return 'pier';
  return 'open';
}
