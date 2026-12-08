// РЫБАК — сборка игры: состояния (меню → лобби → рыбалка), главный цикл, связь всех частей.
// язык (этап 59) — первым: перевод страницы и надписей в картинку включается раньше, чем что-то нарисуется
import { addName, missing as langMissing, tr as langTr, LANG } from './i18n.js';
import { loadBindings, mapCode } from './keys.js';
import * as THREE from 'three';
import { Gfx, QUALITIES, LATE_LAYER, TONE } from './gfx.js';
import { shareThree } from './three-all.js';
import { PAL, usePalette } from './palette.js';
import { loadManifest, loadHero, heroes, fpLook, heroEye, heroRim, HERO_WET, HERO_WIND } from './hero.js';
import { wind as flagWind } from './flags.js';
import { loadModel, loadModels, modelInfo, modelReady, setWarmer } from './models.js';
import { setEnvLight, initSkyEnv, setSkyScene, updateSkyEnv } from './env.js';
import { bakeLightMap, lmU, roofAt } from './lightmap.js';
import { Footprints } from './steps.js';
import { Locals } from './locals.js';
import { Tutorial } from './tutorial.js';
import { offTut } from '../shared/tutorial.js';
import { setTrafficHour } from './critters.js';
// троллинг (этап 54): пока приманка за кормой, полный газ — это малый ход, верх лучшего для троллинга (6 м/с)
const TROLL_THROTTLE = Math.min(1, TROLL.hi / VMAX);
// этап 45: ?body=0 — без своего тела от первого лица
// Своё тело от первого лица (этап 45, заново — после этапа 48): голова, шея и руки героя не рисуются в шейдере (hero.js:
// addFP), кости больше не сжимаются — стянутых шеи и плеч у глаз нет. ?body=0 — выключить
const FP_BODY = typeof location === 'undefined' || new URLSearchParams(location.search).get('body') !== '0';
import { ENV } from './envmodels.js';
import { adopt, buildFish, warmFish, wetFish } from './fish3d.js';
import { modelShot, faceShot, fishIcon } from './icons.js';
import { World, drawMinimap, SEA_VIEW } from './world.js';
import { Character, VENDOR_PUPPET } from './character.js';
import { buildRod, itemModel, FLOAT_VIEW } from './gear3d.js';
import { ViewModel } from './viewmodel.js';
import { Inspect } from './inspect.js';
import { inHall } from './shopplan.js';
import { roomOf } from './space.js';
import { Radio, STATIONS, SONG, BREAK, buildRadio } from './radio.js';
import { ShopVendor } from './vendor.js';
import { Input, Player } from './player.js';
import { Fishing, TROLL, TROLL_LOCS } from './fishing.js';
import { Donka, DONKA } from './donka.js';
import { Kitchen } from './kitchen.js';
import { House } from './house.js';
import { Evening } from './evening.js';
import { FIRE, OCHE, DART, TABLE, nearFire, nearOche, nearTable } from './eveningplan.js';
import { strum, CHORDS, SONGS } from './guitar.js';
import { dartScore, dartText, dartSpread, DARTS_GAME, DARTS_PER_TURN, newDomino, fits, canMove, domPlay, domDraw, domPass, domBot, domPips, raceCourse, raceStart, raceTime } from '../shared/evening.js';
import { ORDER_FROM } from '../shared/life.js';
import { inHouse, noteOf } from './houseplan.js';
import { HOME_PRICE, buyHouse, buyAqua, tankAdd, tankRelease, setBoatLook, homeCard, boatCard } from '../shared/home.js';
import { savePhoto, shrink, listPhotos } from './photos.js';
import { DISHES, cook, kitchenStep, eat, feed, buffLeft, syncOrders, orderGive } from '../shared/life.js';
import { Fx } from './fx.js';
import { Ripples } from './ripples.js';
import { Wakes } from './wakes.js';
import { SeaFx } from './seafx.js';
import { FOAM_SPOTS } from './scenery.js';
import { Boat, BOAT_PRICE, Ride, BOAT_SEATS, VMAX, QUIET, PROPULSION, BOAT_WORDS } from './boat.js';
import { Remote } from './remote.js';
import { ReplayRec, planReplay, replayAt, replayCam, ReplayVideo } from './replay.js';
import { emoteDur, wantMocap } from './mocap.js';
import { Beasts } from './beast.js';
import { Cheats } from './cheats.js';
import { BEAST_LIST } from '../shared/beasts.js';
import { Net } from './net.js';
import { createVoice } from './voice.js';
import { Audio2, MOTOR_FAR } from './audio.js';
import { UI } from './ui.js';
import { loadProfile, saveProfile, saveProfileNow, lockProfile, hooks as profileHooks, settings, saveSettings, session } from './profile.js';
import { Cloud } from './cloud.js';
import { S, FS, FLAG, MARKS } from './proto.js';
import { cardText, cardFile, drawCard } from './postcard.js';
import { DECK_Y, MARKET, MOORINGS, RENT_DESK, MAP_VIEW, WORLD, canStand, FALLS, CAMPFIRE, AREAS, areaAt, HAS, groundH, SPAWN, deckAt, BUOYS, canSail, KITCHEN, standY, LH, onGallery, onLhWood, CAVE, HUT, HUT_SPOTS, WRECK_RAFT, onRaft, hutInside, spotAt, canSailBase } from './terrain.js';
import { climbPath, doorPath, lampDoor, logBox } from './lighthouse.js';
import { markPlace, PLACES, FIND_NAMES, LOG_TITLE, LOG_TEXT, LOG_B_TITLE, LOG_B_TEXT, CAVE_NOTE, DIARY_TITLE, DIARY_TEXT, BOOK_TITLE, BOOK_TEXT, CAPTAIN_NOTE, BELL_TEXT, BOX_TEXT, JAR_TEXT } from '../shared/places.js';
import { LOC_ID, LOC } from './loc/id.js';
import { Story } from './story.js';
import { Regatta } from './regatta.js';
import { FLY, FLY_SHOT, flyCam } from './flyover.js';
import { waveH } from './water.js';
import { Fireworks } from './fiesta.js';
import { GlowSparks } from './glow.js';
import { Meets, treasurePick, THIEF } from './meets.js';
import { glowAt, regattaS, REGATTA_PRIZE, TREASURE_COINS, TOW_COINS, treasureOf } from '../shared/events.js';
import { TOW_LINES } from './locals.js';
import { recordFind } from '../shared/home.js';
import { DEFAULT_LOC, cleanLoc, canHost, locOf } from '../shared/locations.js';
import { route, routeReady } from './route.js';
import { ITEMS, FISH_BY_ID, JUNK, JUNK_BY_ID, RARITY, zoneInfo, BAITS, LURES, clockHours, dayPart, fmtW, fmtCoins, fmtClock, isLure } from '../shared/data.js';
import {
  marketState, hashStr, buy, equip, sell, kitStats, levelInfo, tackleCount, fishValue, newProfile, speciesWeights,
  weatherAt, WEATHER, boltAt, BOLT_SLOT, syncQuests, questEvent, questText, questDay, claimMastery,
  TOURS, TOUR_COUNTDOWN, tourBlank, tourAdd, tourTable, tourPrize, tourMedal, medalPrize, tourScoreText, MEDALS,
  owns, assistBlock, fightAssist, recordAssist, assistXp, ASSIST_AT, ASSIST_GIANT, ASSIST_REACH, exportSave, importSave, priceOf, rollFish, topTrophies
} from '../shared/logic.js';
import { $, esc, clamp, damp, lerp, angDiff, isTouch, sstep, kinoSkip } from './util.js';
import { Perf, isSoftware, newTuner, tuneStep, longShare, pickQuality, TARGET_MS, UP_WORK_MS, dropReal, yieldNow, glowTry, glowFits, glowLooksOk } from './perf.js';
import { surfaceU, SKY_LAYER, detail } from './surface.js';
import { initCache, wakeServer } from './offline.js';

const SPAWNS = [[-2, 9], [0.6, 9.4], [-4, 8.2], [2.6, 8.6], [-1, 11], [1.6, 11.4], [-3.6, 11], [3.6, 10.4]];
const LINE_Z = 7;
const HOME_AREA = Object.keys(AREAS)[0]; // часть мира, где стоит база: там лавка и прокат (первая в списке локации)
const MENU_HOUR = 18.85; // который час на заставке и в лобби: золотой час (см. palette.js — ключ 18,9)
const BUMP_FAR = 80; // с какого расстояния слышен удар чужой лодки о преграду, м
const FLOCK_FAR = 130; // с какого расстояния слышны чайки над морским косяком, м
const DOLPHIN_FAR = 110; // с какого расстояния слышен всплеск дельфина после прыжка, м
const WARM_FISH = 'plotva'; // на этой модели собираются шейдеры для всей рыбы (у моделей рыб материалы устроены одинаково)
// почему рыбу друга сейчас не взять подсаком (ответ его игры на нашу просьбу; правила — assistBlock в logic.js)
const ASSIST_NO = {
  early: 'Рано: рыба ещё далеко от берега',
  far: 'Подойдите ближе к рыбаку — подсак не достаёт',
  boss: 'Легенда ещё не выдохлась — ждите её второго дыхания',
  stuck: 'Рыба залегла на дно — сначала её надо поднять',
  air: 'Рыба в воздухе — секунду!',
  late: 'Рыбу уже взяли'
};
// «Ультра» включили, а первые секунды она ещё не отработала: отметка лежит в браузере. Осталась с прошлого запуска —
// значит, тогда видеокарте не хватило памяти (вкладка упала или картинка пропала): возвращаем «высокую», иначе игра
// падала бы при каждой загрузке и до настроек было бы не добраться.
const ULTRA_TRY = 'rybak.ultra.try';
const ultraMark = (on) => {
  try {
    if (on) localStorage.setItem(ULTRA_TRY, '1');
    else localStorage.removeItem(ULTRA_TRY);
  } catch {
    /* личный режим — без отметки */
  }
};
const ultraMarked = () => {
  try {
    return !!localStorage.getItem(ULTRA_TRY);
  } catch {
    return false;
  }
};
// Свечение на «среднем» автоподбор убрал уже в игре (кадры просели там, а не на заставке) — три дня при загрузке его
// не пробуем: иначе каждый заход начинался бы с проседания и переключения.
const GLOW_REST_MS = 3 * 86400e3;
const NO_MOVERS = [];
const CALIB_V = 7; // версия правил подбора качества: сменились пороги (или цена ступени: этап 58 — сглаживание во времени и объёмные облака на «Высокой»; этап 64 — они же дешевле) — запомненный итог не годится, меряем заново
// Ступень выше при загрузке попробовали — не потянула: столько дней не пробуем снова (каждая попытка — секунды заставки).
const UP_REST_MS = 3 * 86400e3;
// Запас, при котором «высокое» рисует больше точек (gfx.setSharp): тяжёлый кадр при полном разрешении дешевле этого, мс.
const SHARP_MS = 8.5;
// Откуда меряем цену кадра при подборе качества: с конца причала на базу — вода с отражениями по обе стороны,
// лавка, зелень у базы, берег. Мерить нужно тяжёлый вид, а не тот, что случайно оказался на заставке.
const CALIB_VIEW = { p: [0.5, 3, -26], t: [-6, 2.5, 30] };
const lineX = (slot) => -5.0 + slot * 1.32;
const v3 = new THREE.Vector3();
/** Адрес страницы локации (и комнаты на ней): бухта — как раньше, без приставки; у остальных — ?loc=… */
const locUrl = (loc, code = '') => {
  const q = [];
  if (code) q.push('room=' + code);
  if (loc !== DEFAULT_LOC) q.push('loc=' + loc);
  return q.length ? '?' + q.join('&') : location.pathname;
};
/** Адрес комнаты в строке браузера; во встроенной рамке это может быть запрещено — тогда просто молчим. */
function setUrl(u) {
  try {
    history.replaceState(null, '', u);
  } catch {
    /* адрес не меняем */
  }
}
const VENDOR = LOC.vendor; // что говорит торговец — у каждой локации свои байки (shared/locations.js)
const _vmTip = new THREE.Vector3(); // конец своей удочки (луч отражения в воде её пропускает)
const _rl = new THREE.Vector3();
const _rb = new THREE.Box3();
const _rh = new THREE.Vector3(); // точка, куда смотрит камера повтора


/** Звук места по локации (audio.js, site). */
// beds — фон-записи локации: имя петли → [громкость днём, ночью, насколько стихает в дождь]; loons — гагары на озере;
// harbor — гудки яхт и судовой колокол в гавани
const SITE_SOUND = {
  bay: { surf: 1, gulls: true },
  lake: { surf: 0.4, gulls: false, birds: 'forest', beds: { lake: [0.3, 0.16, 0.4] }, loons: true },
  keys: { surf: 0.85, gulls: true, birds: 'tropic' },
  blue: { surf: 1, gulls: true, beds: { ocean: [0.42, 0.42, 0] } },
  cascade: { surf: 0.4, gulls: false, birds: 'tropic', frogs: true, cicadas: 0.6, beds: { jungle: [0.22, 0.05, 0.6], frogs: [0, 0.16, 0.3] } },
  mangrove: { surf: 0.25, gulls: false, birds: 'tropic', frogs: true, cicadas: 1, beds: { mangrove: [0.3, 0.24, 0.4], frogs: [0, 0.13, 0.3] } },
  marina: { surf: 0.35, gulls: true, clinks: true, crickets: 0.5, beds: { city: [0.1, 0.22, 0.2] }, harbor: true }
};
// у кого из живности есть голос (critters.js зовёт onSound): откуда слышно, м, и громкость вблизи
const CRITTER_VOICE = { parrot: [95, 0.42], toucan: [60, 0.34], flamingo: [75, 0.32], caiman: [35, 0.55] };
/** Манера музыки по локации (music.js, STYLES). */
const MUSIC_STYLE = { bay: 'calm', lake: 'pine', keys: 'reef', blue: 'ocean', cascade: 'jungle', mangrove: 'swamp', marina: 'lounge' };

class Game {
  constructor() {
    const q = new URLSearchParams(location.search);
    this.params = q;
    this.urlCode = (q.get('room') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
    // пробная версия без сервера (например, страница-витрина): только одиночная рыбалка
    this.offline = !!window.RYBAK_OFFLINE;
    this.profile = loadProfile();
    // коды (рынок → 10 раз «ТОРГОВЕЦ»): только на эту сессию; монеты «Богатейшего» в сохранения не попадают
    this.cheats = new Cheats(() => this.profile);
    this.cheats.resume(); // переехали на другую локацию — коды с прошлой страницы с нами
    profileHooks.view = (p) => this.cheats.saveView(p);
    // сохранение на сервере: прогресс уходит туда вслед за каждым сохранением в браузере (client/cloud.js)
    this.cloud = new Cloud({
      enabled: !this.offline,
      profile: () => {
        const { fresh, ...rest } = this.cheats.saveView(this.profile);
        return rest;
      },
      apply: (save, sum, asked) => this.cloudApply(save, sum, asked),
      changed: () => this.cloudChanged(),
      notify: (kind) => this.cloudNotify(kind)
    });
    profileHooks.saved = () => this.cloud.touch();
    this.canvas = $('#view');
    const touch = isTouch();
    document.body.classList.toggle('touch', touch);
    if (ultraMarked()) {
      ultraMark(false);
      if (settings.quality === 'ultra' || settings.quality === 'cinema') {
        settings.quality = 'high';
        saveSettings();
        this.ultraFell = true; // скажем об этом на заставке
      }
    }
    this.auto = settings.quality === 'auto';
    // на «авто» начинаем с того, что подобрали на этой машине в прошлый раз (calibrate), а не с «высокого»
    const was = this.auto && settings.autoQ && settings.autoQ.v === CALIB_V && QUALITIES.includes(settings.autoQ.tier) ? settings.autoQ : null;
    // холст без своего сглаживания — когда игра точно начнёт с «высокой» (её выбрали или подобрали здесь раньше): см. Gfx
    const postQ = ['high', 'ultra', 'cinema'];
    const canvasAA = !(postQ.includes(q.get('q')) || (!q.get('q') && (this.auto ? !!was && was.tier === 'high' : postQ.includes(settings.quality))));
    const tier0 = q.get('q') || (this.auto ? (was ? was.tier : touch ? 'medium' : 'high') : settings.quality);
    const GPU = window.RYBAK_GPU && window.RYBAK_GPU.ok ? window.RYBAK_GPU : null; // этап 65: пробная отрисовка на WebGPU
    this.gfx = GPU ? GPU.makeGfx(this.canvas, tier0, { TONE, LATE_LAYER, detail, surfaceU }) : new Gfx(this.canvas, tier0, { canvasAA });
    setWarmer((root) => this.gfx.warm(root)); // текстуры загруженных моделей — видеокарте заранее и по одной (gfx.warm)
    this.perf = new Perf(this.gfx.renderer);
    this.canvas.addEventListener('webglcontextlost', () => this.contextLost());
    this.canvas.addEventListener('webglcontextrestored', () => this.contextBack());
    document.addEventListener('visibilitychange', () => this.lostWatch()); // вернулись на вкладку, а картинки всё нет
    this.tuner = this.freshTuner();
    this.perfOn = false; // окошко со счётчиком кадров (F3)
    this.calib = null; // чем кончился подбор качества при загрузке
    // отражения неба (этап 44): заводим до сборки шейдеров — материалы сразу получают будущую текстуру. Только с
    // видеокартой и на «Высоком»: снимок неба с размытием стоит около миллисекунды на видеокарте, а на программной
    // отрисовке — секунды (тогда остаётся нарисованная панорама)
    this.skyLive = !isSoftware(this.perf.gpu) && this.gfx.quality === 'high' && !this.gfx.isGPU; // на WebGPU (этап 65) снимок неба — способом WebGL, пока не переведён
    if (this.skyLive || this.params.get('skyenv') === '1') initSkyEnv(this.gfx.renderer, SKY_LAYER);
    this.world = new World();
    this.scene = this.world.scene;
    setSkyScene(this.scene);
    this.camera = new THREE.PerspectiveCamera(settings.fov, this.gfx.w / Math.max(1, this.gfx.h), 0.07, 3400);
    this.camera.rotation.order = 'YXZ';
    this.camera.layers.enable(1); // слой 1 — мелочь, которой нет в отражении воды: игрок её видит, зеркальная камера — нет
    this.camera.layers.enable(LATE_LAYER); // «поздние»: руки с удочкой, леска, дождь (в «Кино» — поверх сглаженного кадра)
    this.scene.add(this.camera);
    this.input = new Input(this.canvas);
    this.input.touch.on = touch;
    this.player = new Player(this.camera);
    this.vm = new ViewModel(this.camera);
    this.inspect = new Inspect(this.gfx.renderer); // «витрина в 3D»: вещь крупно поверх кадра (inspect.js)
    this.vm.setLook(fpLook(this.profile.look));
    this.vm.setVisible(false);
    // вода отражает мир; сама вода, пена у свай, руки с удочкой, трава и дорожки огней в отражение не попадают
    this.gfx.setReflection(this.world.water.uniforms, [this.world.water.mesh, this.world.rings, this.vm.root, this.world.grass.tufts, this.world.grass.flowers, this.world.rain.mesh, this.world.seabed.mesh, this.world.seabed.kelp, this.world.rays.mesh, this.world.nightfx.wakeMesh, ...this.world.scenery.fauna.under].filter(Boolean), this.world.water.mesh);
    // живность: рыба и мальки шарахаются от шагов по воде, поплавка и лодки; всплеск играющей рыбы слышен неподалёку
    this.fauna = this.world.scenery.fauna;
    // вспугнутая со сваи чайка кричит: громче, когда рядом
    this.world.scenery.onGull = (x, z) => {
      const pl = this.player;
      const d = Math.hypot(x - pl.x, z - pl.z) || 1;
      if (d < 30) this.audio.gullAt(Math.min(0.5, 2.2 / d) * (1 - 0.7 * this.world.night), (((x - pl.x) * Math.cos(pl.yaw) - (z - pl.z) * Math.sin(pl.yaw)) / d) * 0.8, this.audio.at(x, DECK_Y + 1.5, z, { roll: 0, amb: true }));
    };
    this.fauna.onSplash = (x, z, pw) => {
      const d = Math.hypot(x - this.player.x, z - this.player.z);
      if (this.state === 'world' && d < 60) this.audio.splash(0.5 + pw * 0.5, clamp(1 - d / 60, 0, 1) * 0.7, this.audio.at(x, 0, z, { roll: 0 }));
    };
    // попугаи, туканы, фламинго кричат, кайман шипит, уходя под воду: слышно с той стороны, где они, вдали — глуше
    this.world.scenery.critters.onSound = (kind, x, z) => {
      const v = CRITTER_VOICE[kind];
      if (!v || this.state !== 'world') return;
      const pl = this.player;
      const d = Math.hypot(x - pl.x, z - pl.z) || 1;
      const k = clamp(1 - d / v[0], 0, 1);
      if (k < 0.04) return;
      // слышно с той стороны, где зверь (объёмно, space.js); громкость и глухость вдали — здесь
      const dst = this.audio.at(x, Math.max(0, groundH(x, z)) + 0.8, z, { roll: 0, amb: true });
      const side = ((x - pl.x) * Math.cos(pl.yaw) - (z - pl.z) * Math.sin(pl.yaw)) / d;
      this.audio.one(kind, { vol: v[1] * (0.25 + 0.75 * k * k), pan: dst ? 0 : side * 0.8, amb: true, lp: 1500 + 12000 * k * k, rate: 0.95 + Math.random() * 0.1, dest: dst });
    };
    // мелочь плещется над морским косяком: вблизи слышны короткие лёгкие всплески
    this.fauna.onBoil = (x, z) => {
      const d = Math.hypot(x - this.player.x, z - this.player.z);
      if (this.state === 'world' && d < 45) this.audio.splash(0.2, clamp(1 - d / 45, 0, 1) * 0.4, this.audio.at(x, 0, z, { roll: 0 }));
    };
    // дельфин после прыжка уходит в воду: тяжёлый всплеск слышен издалека
    this.fauna.dolphins.onLeap = (x, z) => {
      const d = Math.hypot(x - this.player.x, z - this.player.z);
      if (this.state === 'world' && d < DOLPHIN_FAR) this.audio.splash(1, clamp(1 - d / DOLPHIN_FAR, 0, 1) * 0.75, this.audio.at(x, 0, z, { roll: 0 }));
    };
    // погода: общая для комнаты, считается из её зерна и часов; ?w=rain|storm|fog|cloudy|clear — насильно (для проверок)
    this.forceWx = WEATHER[q.get('w')] ? q.get('w') : null;
    this.weather = weatherAt('title', 0);
    this.tour = null; // идущий турнир
    this.lastTour = null; // итоги прошлого
    this.ride = null; // сидим пассажиром в лодке друга (Ride)
    this.frameNo = 0;
    this.kinoClock = {}; // «Кино»: когда приходили и рисовались кадры экрана (kinoSkip)
    this.fx = new Fx(this.scene);
    // живая рябь: круги от всплесков, поплавка, лодки и дождя (ripples.js); вода читает её из своих униформ
    this.ripples = new Ripples(this.gfx.renderer, isTouch() ? 128 : 256).bind(this.world.water.uniforms);
    this.fx.field = this.ripples;
    // выключатели в адресе: ?wakes=0 — прежние пятна пены вместо ленты, ?seafx=0 — без брызг у свай в шторм
    if (this.params.get('wakes') !== '0') this.fx.trails = new Wakes(this.scene, this.world.water.uniforms); // пенный след за лодками (wakes.js)
    this.seaFx = this.params.get('seafx') === '0' ? null : new SeaFx(FOAM_SPOTS); // шторм: волна бьёт в сваи (seafx.js)
    // брызги у самого лица (рыба у ног, нос катера в волну) оставляют капли на «стекле»
    const wetFrom = (x, z, k, reach) => {
      const c = this.camera.position;
      const d = Math.hypot(x - c.x, z - c.z);
      if (this.state === 'world' && d < reach) this.gfx.wet(k * (1 - d / reach));
    };
    this.fx.onSplash = (x, z, pw) => {
      if (pw >= 0.9) wetFrom(x, z, 0.25 + 0.3 * pw, 5.5);
      if (pw >= 1) this.attn = { x, z, until: performance.now() / 1000 + 2.5, by: 0 }; // громкий всплеск: герои оборачиваются
    };
    this.fx.onSlam = (x, z, pw) => wetFrom(x, z, 0.45 + 0.4 * pw, 7);
    // лодка напрокат: стоит у пирса, пока её не возьмут
    this.boat = new Boat(this.scene, this.fx);
    // следы на мокром песке (этап 45, steps.js): свои и друзей
    this.steps = new Footprints(this.scene, groundH);
    // этап 46: жители базы — дед Матвей с собакой (locals.js); лодки по расписанию — critters.js
    this.locals = new Locals(this.scene, this.fx);
    // этап 53: «Первая рыбалка» — дед Матвей учит новичка (client/tutorial.js)
    this.tut = new Tutorial(this);
    this.boat.onBump = (sp, edge, x, z) => {
      this.boatBump(sp, edge, x, z, true);
      if (edge) this.ui.toast('Дальше — только океан. Поворачиваем назад', '', 2600);
      // удар слышат и чувствуют пассажиры, слышат все, кто рядом
      this.ev('boat', { k: 'bump', s: Math.round(sp * 10) / 10, e: edge ? 1 : 0, x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10 });
    };
    // мягкий свет от камеры на экране команды и в редакторе: лица не должны тонуть в тени, когда солнце сзади
    // Погашенная, она остаётся среди источников света: набор источников у сцены один на всю игру (см. setNight в scenery.js)
    this.fillK = 0; // подсветка своего героя в лобби и в редакторе: её даёт второй «кочующий» источник (lights.js)
    this.audio = new Audio2();
    this.locals.audio = this.audio; // голоса жителей (если записаны)
    // радио (этап 47): приёмник на прилавке рынка — общий для комнаты, свой — в лодке у каждого
    this.radio = new Radio(this.audio, { say: (r, text) => this.radioSay(r, text) });
    this.radioBase = -1;
    this.radioMesh = buildRadio();
    this.radioMesh.position.set(-6.86, DECK_Y + 1.085, 11.37); // на прилавке у окна рынка, между фонарём и лотком
    this.radioMesh.rotation.y = Math.PI / 2; // лицом к тем, кто подходит к рынку
    this.scene.add(this.radioMesh);
    this.radio.news = () => this.radioNews();
    // звук места: на озере волна тише морского прибоя и поют лесные птицы; в тропиках — свои птицы, в протоке и джунглях
    // ночью квакают лягушки и под вечер звенят цикады, в марине фалы звенят о мачты яхт
    this.audio.site = SITE_SOUND[LOC_ID] || (HAS.sea ? { surf: 1, gulls: true, birds: false } : { surf: 0.4, gulls: false, birds: 'forest' });
    this.audio.setMusicStyle(MUSIC_STYLE[LOC_ID] || 'calm');
    // голоса чудищ этой локации и крики её птиц и зверей лежат в отдельных дорожках — грузим только свои
    this.audio.wantTapes([...BEAST_LIST.filter((b) => b.loc === LOC_ID).map((b) => 'v-' + b.id), ...(['lake', 'cascade', 'mangrove', 'marina'].includes(LOC_ID) ? ['fauna'] : [])]);
    this.audio.motorLoop = PROPULSION === 'diesel' ? 'diesel' : 'motor'; // катер Синего простора и марины — дизель
    // этап 63: регата яхт жителей, салют после турнира, искры ночи свечения, встречи на воде (бутылка, пеликан, буксир)
    this.regatta = new Regatta(this.scene, this.fx, this.audio);
    this.regatta.onGun = (r) => this.regattaGun(r);
    this.regatta.onFinish = (d, place, t) => this.regattaBoatFin(d, place, t);
    this.fiesta = new Fireworks(this.scene, this.audio);
    this.glowFx = new GlowSparks(this.scene, this.world.water.uniforms);
    this.meets = new Meets(this);
    // шаги: доски причала, земля, вода по колено
    this.player.onStep = (land) => {
      const p = this.player;
      if (p.wade > 0.05) {
        this.audio.splash(0.3 + p.wade * 0.5, land ? 0.45 : 0.2);
        this.fx.ripple(p.x, p.z, 0.6 + p.wade, 0.9);
        this.fauna.scare(p.x, p.z, 2.8);
      } else {
        this.audio.step(this.stepKind(p), land);
        if (!p.onDeck && !p.boat) this.footprint(p.x, p.z, p.yaw);
        // топот у воды распугивает рыбу: к тени под причалом подходят шагом
        if (land || p.run > 0.5) this.fauna.scare(p.x, p.z, land ? 3.6 : 2.4, 0.6);
      }
    };
    this.state = 'title';
    this.solo = false;
    this.code = '';
    this.seed = 'title';
    this.t0 = Date.now();
    this.players = new Map();
    this.me = { id: 0, slot: 0 };
    this.hostId = 0;
    this.sendT = 0;
    this.emote = null;
    this.emoteT = 0;
    this.editing = false;
    this.frameMs = 16;
    this.slowT = 0;
    this.fixedHour = q.has('h') ? Number(q.get('h')) : null;
    // для автопроверок: ускорение времени и игра без отрисовки
    this.timeScale = Number(q.get('ts')) || 1;
    this.noRender = q.has('norender');
    // «Кино» (этап 39): облёт при входе на локацию и кадр с трофеем. В автопроверках (без отрисовки, с ускоренным
    // временем, под управлением программы) его нет, пока не попросят: ?cine=1. Выключить у себя — настройка «Кино» или ?cine=0.
    this.cineUrl = q.get('cine');
    this.cineAuto = !this.noRender && !q.has('ts') && !navigator.webdriver;
    this.cut = null; // идущий кадр «кино»: { kind: 'intro' | 'shot' | 'replay', t, dur }
    this.replayRec = new ReplayRec(); // последние 150 секунд своего состояния и событий — для повтора улова (replay.js)
    this.photo = null; // фоторежим: { x, y, z, yaw, pitch, fov, focus, blur, hour, hour0 }
    this.selfOn = false; // свой герой в кадре (вид со стороны)
    this.selfTip = (v) => this.meChar.rod.tip.getWorldPosition(v);
    this.selfDrip = (v) => this.selfHeld.getWorldPosition(v);
    addEventListener('wheel', (e) => {
      if (this.photo) this.photo.fov = clamp(this.photo.fov + Math.sign(e.deltaY) * 3, 18, 80);
    }, { passive: true });
    addEventListener('pointerdown', (e) => (this.ui.tap = [e.clientX, e.clientY]), { passive: true }); // откуда летят монеты (ui.coinsFly)
    this.fishing = new Fishing({ scene: this.scene, camera: this.camera, vm: this.vm, fx: this.fx, schools: this.world.scenery.schools, profile: this.profile, hour: () => this.hours, wx: () => this.weather.bite, emit: (t, d) => this.onFish(t, d), cheats: this.cheats });
    // «Кино» рисует их после сглаживания во времени: прикреплённое к камере и быстрое иначе тянуло бы шлейфы
    this.gfx.late = [this.vm.root, this.fishing.line.line, this.world.rain.mesh, this.world.splash && this.world.splash.mesh];
    this.gfx.kinoHide = [this.world.clouds, this.world.cloudsFar]; // в «Кино» облака объёмные; картинки остаются в зеркале воды
    // крупная рыба в воде замечает наживку, которая легла рядом (fauna.notice)
    this.fishing.stalk = (x, z, R, soft) => this.fauna.notice(x, z, R, soft);
    // донка с колокольчиком (этап 54): поставил у воды — и свободен; звякнуло — подойти и подсечь (H или E)
    this.donka = new Donka({ scene: this.scene, audio: this.audio, profile: this.profile, kit: () => this.fishing.kit, hour: () => this.hours, wx: () => this.weather.bite, emit: (t, d) => this.onDonka(t, d) });
    // кухня базы (этап 50а): мангал и коптильня у края настила
    this.kitchen = new Kitchen({ scene: this.scene, fx: this.fx, fishModel: (sp) => buildFish(sp) });
    // свой домик (этап 50б): на западных мостках, виден, если он есть у кого-то в комнате (house.js)
    this.house = new House(this.scene, this.world.scenery.lights);
    // вечер на базе (этап 50в): костёр с гитарой, мишень для дартса, стол для домино (evening.js)
    this.evening = new Evening(this.scene);
    // чудища и киты: общий бой вдвоём и больше (beast.js, server/beast.js)
    this.beasts = new Beasts(this);
    this.fishing.onBeastLand = (x, z, spot) => this.beasts.onLand(x, z, spot);
    this.afterBeast = (def, cheat) => {
      saveProfile(this.profile);
      this.sendCard();
      this.audio.coin(3);
      this.ui.refreshHud();
      if (def && !cheat) this.story.ev({ t: 'beast', id: def.id }); // этап 51: последний шаг истории — чудище вдвоём
    };
    // этап 51: история локации (житель даёт шаги) и события по часам — косяк рыбы, гроза на подходе (story.js)
    this.story = new Story(this);
    this.fishing.runSp = () => this.story.runSp();
    this.fishing.gullsOk = (c) => this.gullsOk(c); // этап 56: мелочь можно бросить чайкам (G)
    this.fishing.makeJunk = Remote.makeJunk = (id) => {
      // готовая модель стоит на «полу» (y = 0) — опускаем на половину высоты, чтобы в руках она была по центру, как процедурная
      const g = new THREE.Group();
      g.add(itemModel(id));
      const info = modelInfo('junk-' + id);
      return info ? adopt(g, 'junk-' + id, false, -(info.size ? info.size[1] : 1) / 2) : g;
    };
    // Заготовки для сборки шейдеров: рыба (процедурная и готовая модель) и хлам невидимо лежат в сцене с самой загрузки.
    // Шейдеры собираются по всей сцене — за заставкой, при смене света и ступени качества; с ними соберутся и «рыбьи».
    // Иначе они собирались бы в момент первой подсечки (три сборки подряд) — рывок в самом начале вываживания.
    this.warmBox = new THREE.Group();
    this.warmBox.name = 'warm';
    this.warmBox.visible = false;
    this.warmBox.add(warmFish(WARM_FISH));
    // водоросли из хлама — своя модель из кода, двусторонняя: и тень у неё своя (рыба в руках отбрасывает тень)
    const weed = this.fishing.makeJunk('weed');
    weed.traverse((o) => {
      if (o.isMesh) o.castShadow = true;
    });
    this.warmBox.add(weed);
    this.scene.add(this.warmBox);
    this.warmDone = false;
    loadModels(['fish-' + WARM_FISH, 'junk-boot']).then(() => {
      this.warmBox.add(buildFish(WARM_FISH), this.fishing.makeJunk('boot'));
      this.warmDone = true;
      // заставка модели не дождалась (медленная сеть) — собираем их шейдеры в фоне сейчас
      if (this.prepared) this.gfx.shaders(this.scene, this.camera);
    });
    this.ui = new UI(this);
    this.ui.mapBase = drawMinimap(512, 276);
    // карта всего моря рисуется дольше — готовим её чуть позже, не в первый кадр
    setTimeout(() => this.seaMap(), 2500);
    this.meChar = new Character(this.profile.look);
    this.meChar.setRod(buildRod(this.profile.equip.rod, this.profile.equip.reel, this.profile.equip.line, 1));
    this.meChar.group.visible = false;
    this.scene.add(this.meChar.group);
    // торговец за прилавком
    // за прилавком: без «присел» (уходил под прилавок) и без разминки (руки и ноги — сквозь прилавок)
    this.vendor = new Character(VENDOR_PUPPET, { puppet: true, idles: ['look_around', 'standing_relax', 'u_fold', 'u_drink'] });
    this.modelReady = (id) => !!modelReady(id); // для проверок: загружена ли модель (и её текстуры уже у видеокарты)
    /** Для подбора палитры на ходу (palette.js): сменить набор цветов и тональную кривую. */
    this.setPalette = (id) => {
      usePalette(id);
      this.gfx.retone();
      return PAL.id;
    };
    /** Снимок модели в картинку — им пользуются tools/bake-icons.cjs и проверочные листы. */
    this.modelShot = (id, view) => loadModel(id).then((t) => modelShot(t, view));
    this.fishShot = (sp) => fishIcon(sp); // значок рыбы — для проверок и листов (tools, test)
    /** Портрет героя — для tools/bake-icons.cjs --faces. */
    this.faceShot = (id) => loadHero(id).then(() => faceShot({ hero: id }));
    heroes.onLoad = () => {
      this.vm.setLook(fpLook(this.profile.look));
      this.ui.rerender();
    };
    // герои: список приходит отдельным файлом. У кого герой не выбран (новичок) или в сохранении остался
    // персонаж из частей (их в игре больше нет) — тому достаётся случайный герой, сменить можно на экране «Персонаж»
    loadManifest().then(() => {
      if (heroes.byId.has('npc-vendor')) this.vendor.setLook({ ...this.vendor.look, hero: 'npc-vendor' });
      const p = this.profile;
      if (!heroes.list.length) return;
      if (!heroes.list.some((h) => h.id === p.look.hero)) {
        p.look = { hero: heroes.list[Math.floor(Math.random() * heroes.list.length)].id };
        saveProfile(p);
        if (!this.solo && this.net.room) this.net.send({ t: 'card', card: this.card() });
      }
      this.meChar.setLook(p.look);
      this.vm.setLook(fpLook(p.look));
      this.player.eye = heroEye(p.look);
      this.ui.rerender();
    });
    this.vendor.group.position.set(-8.35, DECK_Y, 12.9);
    this.vendor.group.rotation.y = Math.PI / 2;
    this.scene.add(this.vendor.group);
    this.vendorAI = new ShopVendor(this.vendor, this.scene); // выходит в зал лавки показать товар (vendor.js)
    this.net = new Net(this.netHandlers());
    this.net.getCard = () => this.card();
    this.voice = createVoice({
      send: (m) => this.net.send(m), sendBinary: (b) => this.net.sendBin(b), audioCtx: () => (this.audio.start(), this.audio.ctx),
      onChange: (k) => this.voiceChanged(k), onError: (m) => this.ui.toast(m, 'bad', 5000), getVolume: (vid) => this.voiceVolume(vid)
    });
    this.input.typing = () => this.ui.chatOpen || (document.activeElement && /INPUT|SELECT/.test(document.activeElement.tagName));
    this.input.onFree = () => this.ui.toast('Мышь захватить не удалось — смотрите движением мыши: у краёв экрана камера доворачивается', '', 6500);
    this.input.onLockChange = (locked) => {
      // Esc в игре — пауза. Но если захват мыши сорвался сразу после закрытия меню, паузу не навязываем
      if (!locked && this.state === 'world' && !this.ui.panel && !this.ui.chatOpen && !this.input.touch.on && performance.now() - this.input.lockedAt > 700) this.ui.openPanel('pause');
    };
    addEventListener('keydown', (e) => this.onKey(e));
    addEventListener('pointerdown', () => this.audio.start(), { passive: true });
    addEventListener('beforeunload', () => saveProfile(this.profile));
    addEventListener('pagehide', () => (this.leaving = true)); // уходим со страницы: пропажа картинки тут не поломка
    addEventListener('pageshow', () => (this.leaving = false)); // вернулись кнопкой «назад»
    this.bindEditorDrag();
    if (touch) this.bindTouch();
    this.applySettings();
    if (this.profile.name) addName(this.profile.name);
    this.lang = { id: LANG, missing: langMissing, tr: langTr }; // для проверок (test/lang.cjs): что осталось без перевода
    if (this.params.get('q') === 'ultra') this.setUltra(true); // ?q=ultra — как «Ультра» в настройках
    if (this.params.get('q') === 'cinema') this.setCinema(true); // ?q=cinema — как «Кино» в настройках
    this.ui.refreshHud();
    this.ui.showTitle();
    this.last = performance.now();
    // кэш игры на устройстве и сервер: из кэша игра открывается раньше, чем проснётся сервер, — говорим об этом на заставке
    this.serverUp = null;
    initCache(this);
    wakeServer((ok) => {
      if (this.serverUp === ok) return;
      this.serverUp = ok;
      const el = $('#srvNote');
      if (el) el.classList.toggle('hidden', ok || this.state !== 'title');
      if (ok) this.cloud.start();
    });
    this.boot();
    setTimeout(() => $('#loading').classList.add('out'), 300);
    setTimeout(() => $('#loading').remove(), 1200);
  }

  // ───── время и рынок ─────
  nowSec() {
    return ((this.solo || !this.net.room ? Date.now() : this.net.now()) - this.t0) / 1000;
  }
  market() {
    const t = Math.max(0, this.nowSec());
    if (!this._m || this._m.period !== Math.floor(t / 600) || this._mseed !== this.seed) {
      this._m = marketState(this.seed, t, LOC_ID);
      this._mseed = this.seed;
      this.world.scenery.setBoard(this._m.hot.map((id) => FISH_BY_ID[id].name));
      if (this._mAnnounced && this.state === 'world') this.ui.feed(`Рынок обновил цены. В цене: <b>${this._m.hot.map((id) => FISH_BY_ID[id].name).join(', ')}</b>`);
      this._mAnnounced = true;
    }
    this._m.nextIn = 600 - (t % 600);
    return this._m;
  }
  vendorLine() {
    return VENDOR[Math.floor(this.nowSec() / 40) % VENDOR.length];
  }

  // ───── комната ─────
  card() {
    const p = this.profile;
    return { name: p.name || 'Рыбак', look: p.look, rod: p.equip.rod, reel: p.equip.reel, line: p.equip.line, fl: isLure(p.equip.tackle) ? p.equip.tackle : p.equip.float, lvl: levelInfo(p.xp).lvl, br: p.radioBoat ?? -1, hs: homeCard(p, this.homeBest()), bt: boatCard(p) };
  }
  sendCard() {
    if (!this.solo) this.net.send({ t: 'card', card: this.card() });
    this.meChar.setLook(this.profile.look);
    this.meChar.setRod(buildRod(this.profile.equip.rod, this.profile.equip.reel, this.profile.equip.line, 1));
  }
  setName(name) {
    this.profile.name = name.slice(0, 16);
    addName(this.profile.name);
    saveProfile(this.profile);
  }
  /** На телефоне с Android раскрываем игру на весь экран и кладём его на бок. Вызывать из обработчика нажатия. */
  goFullscreen() {
    if (!this.input.touch.on || document.fullscreenElement || !/Android/i.test(navigator.userAgent)) return;
    try {
      const el = document.documentElement;
      const p = el.requestFullscreen && el.requestFullscreen({ navigationUI: 'hide' });
      if (p && p.then) p.then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape').catch(() => {})).catch(() => {});
    } catch {
      /* не дали — играем в окне */
    }
  }
  /**
   * Мир другой локации собирается заново: страница открывается с ?loc=…, а что делать после загрузки (go:
   * { a: 'solo' | 'create' | 'join', code? }) — запоминается до неё. Остальные параметры адреса сохраняются.
   */
  switchLoc(loc, go) {
    try {
      sessionStorage.setItem('rybak.go', JSON.stringify({ ...go, at: Date.now() }));
    } catch {
      /* без хранилища просто откроется заставка новой локации */
    }
    saveProfileNow(this.profile);
    this.cheats.handoff(); // коды переезжают вместе с игроком
    this.net.closed = true; // связь оборвётся вместе со страницей — не пытаться её вернуть
    const q = new URLSearchParams(location.search);
    q.delete('loc');
    q.delete('room');
    if (go && go.code) q.set('room', go.code);
    if (loc !== DEFAULT_LOC) q.set('loc', loc);
    const str = q.toString().replace(/=(&|$)/g, '$1');
    this.ui.toast(`${locOf(loc).name}: собираем мир…`, 'gold', 8000);
    location.assign(str ? '?' + str : location.pathname);
  }
  /** Что просили сделать перед сменой локации (см. switchLoc): выполняется один раз, сразу после загрузки. */
  resumeGo() {
    let go = null;
    try {
      go = JSON.parse(sessionStorage.getItem('rybak.go'));
      sessionStorage.removeItem('rybak.go');
    } catch {
      go = null;
    }
    // после плавания ждём дольше: на слабом телефоне новая локация собирается и две минуты (а плывёт вся команда)
    if (!go || !(Date.now() - go.at < (go.voyage ? 600000 : 120000)) || !this.profile.name) return;
    if (go.voyage) this.voyageArrive = true; // приплыли всей командой: сразу в мир, к причалу (этап 50в)
    if (go.a === 'solo') this.startSolo();
    else if (go.a === 'create' && !this.offline) this.createRoom();
    else if (go.a === 'join' && go.code && !this.offline) this.joinRoom(String(go.code));
  }
  /** Может ли игрок сам открыть рыбалку на локации (по уровню); в гости к другу — всегда. */
  canOpen(loc) {
    return canHost(loc, levelInfo(this.profile.xp).lvl);
  }
  startSolo(loc = LOC_ID) {
    if (!this.canOpen(loc)) return this.ui.toast(`${locOf(loc).name} открывается с ${locOf(loc).level}-го уровня`, 'bad', 3200);
    if (loc !== LOC_ID) return this.switchLoc(loc, { a: 'solo' });
    this.goFullscreen();
    this.audio.start();
    this.solo = true;
    this.code = '';
    this.seed = 'solo' + Math.floor(Math.random() * 1e9);
    this.t0 = Date.now();
    this.me = { id: 1, slot: 0 };
    this.hostId = 1;
    this.toLobbyState();
  }
  createRoom(loc = LOC_ID) {
    if (!this.canOpen(loc)) return this.ui.toast(`${locOf(loc).name} открывается с ${locOf(loc).level}-го уровня`, 'bad', 3200);
    if (loc !== LOC_ID) return this.switchLoc(loc, { a: 'create' });
    this.goFullscreen();
    this.audio.start();
    this.solo = false;
    this.net.create(LOC_ID);
    this.ui.toast('Создаю комнату…');
  }
  joinRoom(code) {
    this.goFullscreen();
    this.audio.start();
    this.solo = false;
    const s = session.get();
    this.net.join(code, s && s.code === code ? s.token : undefined);
    this.ui.toast('Захожу в комнату…');
  }
  netHandlers() {
    return {
      joined: (m, back) => {
        // комната — на другой локации (вошли по коду или по старой ссылке): открываем её мир и входим заново —
        // место в комнате за нами уже записано, вернёмся на него по жетону
        const loc = cleanLoc(m.loc);
        if (loc !== LOC_ID) return this.switchLoc(loc, { a: 'join', code: m.code });
        this.code = m.code;
        this.seed = m.seed;
        this.t0 = m.t0;
        this.me = { id: m.id, slot: m.slot };
        this.hostId = m.host;
        for (const p of this.players.values()) p.remote.dispose();
        this.players.clear();
        for (const p of m.players) this.addPlayer(p);
        this.tour = null;
        if (m.tour) this.setTour(m.tour, true);
        this.radioBase = m.radio ?? -1; // радио на прилавке — общее для комнаты (radio.js)
        this.beasts.set(m.beast || null);
        setUrl(locUrl(LOC_ID, m.code));
        this.urlCode = m.code;
        if (back) {
          this.ui.toast('Связь вернулась', 'good');
          this.net.send({ t: 'mode', m: this.state === 'world' ? 'world' : 'lobby' });
          this.voice.reconnected();
        } else this.toLobbyState();
        this.rosterChanged();
      },
      in: (m) => {
        const had = this.players.has(m.p.id);
        this.addPlayer(m.p);
        if (!m.back && !had) {
          this.ui.feed(`<b>${esc(m.p.card.name)}</b> ${LOC.say.enter}`);
          this.audio.tone(660, 0.12, 'triangle', 0.1);
          this.audio.tone(880, 0.16, 'triangle', 0.1, null, 0.1);
        }
        this.rosterChanged();
      },
      out: (m) => {
        const p = this.players.get(m.id);
        if (!p) return;
        this.ui.feed(`<b>${esc(p.card.name)}</b> ${m.why === 'lost' ? 'потерял связь' : 'уходит домой'}`);
        p.remote.dispose();
        this.players.delete(m.id);
        this.rosterChanged();
      },
      card: (m) => {
        const p = this.players.get(m.id);
        if (!p) return;
        p.card = m.card;
        p.remote.setCard(m.card);
        this.rosterChanged();
      },
      mode: (m) => {
        const p = this.players.get(m.id);
        if (!p) return;
        p.mode = m.m;
        if (m.m === 'world' && this.state === 'world') this.ui.feed(`<b>${esc(p.card.name)}</b> берётся за удочку`);
        this.rosterChanged();
      },
      host: (m) => {
        this.hostId = m.id;
        this.rosterChanged();
      },
      sts: (m) => {
        const now = performance.now() / 1000;
        for (const [id, st] of m.a) {
          const p = this.players.get(id);
          if (p) {
            p.st = st;
            p.remote.push(st, now);
          }
        }
      },
      ev: (m) => this.onRemoteEvent(m),
      radio: (m) => {
        // радио на прилавке переключил друг: у всей комнаты играет одно и то же
        this.radioBase = m.st;
        const p = this.players.get(m.id);
        if (p && this.state === 'world') this.ui.toast(m.st >= 0 ? `${p.card.name} включил радио: «${STATIONS[m.st].name}»` : `${p.card.name} выключил радио`, '', 2600);
      },
      tour: (m) => this.setTour(m.tour),
      // общее плавание (этап 50в): команда уходит на другую локацию
      voyage: (m) => {
        this.voyageBy = m.by;
        this.voyageGo(cleanLoc(m.loc), m.by === this.me.id);
      },
      beast: (m) => this.beasts.set(m.b),
      beastErr: (m) => this.ui.toast(m.message, 'bad'),
      tscore: (m) => {
        if (!this.tour || this.tour.id !== m.id) return;
        this.tour.scores.set(m.row.id, m.row);
        this.tourKey = '';
      },
      tend: (m) => this.endTour(m),
      chat: (m) => {
        const mine = m.id === this.me.id;
        const p = this.players.get(m.id);
        const name = mine ? this.profile.name : p ? p.card.name : '?';
        this.ui.feed(`<b>${esc(name)}:</b> ${esc(m.text)}`, 'chat');
        if (p) p.remote.bubble(esc(m.text), 6, true);
        if (!mine) this.audio.tone(900, 0.06, 'sine', 0.08);
        // этап 45: остальные герои оборачиваются на того, кто написал (свой — на себя не оборачивается)
        const at = mine ? { x: this.player.x, z: this.player.z } : p && p.st ? { x: p.st[S.X], z: p.st[S.Z] } : null;
        if (at) this.attn = { x: at.x, z: at.z, until: performance.now() / 1000 + 3, by: mine ? -1 : m.id };
      },
      error: (m) => {
        if (m.req === 'vjoin') return this.voice.joinError(m.message);
        if (m.req === 'join' || m.req === 'create' || m.code === 'REPLACED' || m.code === 'NET') {
          // комнаты больше нет (в ней давно никого не было) или связь не вернуть — в меню, прогресс цел
          const was = this.state !== 'title';
          this.voice.leave(true);
          for (const p of this.players.values()) p.remote.dispose();
          this.players.clear();
          this.backToTitle(was && m.code === 'NO_ROOM' ? 'Комната закрылась — создайте новую. Улов и снасти сохранены.' : m.message);
        } else {
          this.ui.toast(m.message, 'bad', 4000);
          if (m.req === 'tour') this.ui.rerender();
        }
      },
      // n — какая это попытка вернуться подряд: говорим сразу и потом изредка, а не на каждую
      down: (n, restart) => {
        if (n % 5) return;
        this.ui.toast(restart ? (n ? 'Сервер ещё запускается — комната вернётся вместе с ним' : 'Сервер обновляется — через минуту вернёмся в ту же комнату') : n ? 'Связи всё ещё нет — пробую снова…' : 'Связь пропала — возвращаюсь…', restart ? '' : 'bad', 5000);
      },
      voice: (m) => this.voice.handle(m),
      bin: (b) => this.voice.handleBinary(b)
    };
  }
  /** Для проверок: земля и вода этой локации (terrain.js). */
  get terrain() {
    return { standY, canStand, canSail, canSailBase, deckAt, spotAt, MOORINGS, LH, onGallery, groundH, CAVE, HUT, HUT_SPOTS, WRECK_RAFT, onRaft, hutInside };
  }
  addPlayer(p) {
    const old = this.players.get(p.id);
    if (old) old.remote.dispose();
    if (p.card) addName(p.card.name); // имя друга в переводе остаётся как есть (i18n.js)
    this.players.set(p.id, { id: p.id, slot: p.slot, card: p.card, mode: p.mode, st: p.st, remote: new Remote(this.scene, p) });
    {
      const r = this.players.get(p.id).remote;
      r.onStep = (x, z, yaw) => this.footprint(x, z, yaw, r); // следы друга на мокром песке (этап 45)
    }
  }
  roster() {
    const v = this.voice.state;
    const voiceOf = (id) => v.roster.find((r) => r.pid === id);
    const list = [{ id: this.me.id, slot: this.me.slot, name: this.profile.name || 'Рыбак', look: this.profile.look, me: true, mode: this.state === 'world' ? 'world' : 'lobby', voice: v.joined, muted: v.muted, talk: v.selfSpeaking }];
    for (const p of this.players.values()) {
      const vr = voiceOf(p.id);
      list.push({ id: p.id, slot: p.slot, name: p.card.name, look: p.card.look, mode: p.mode, voice: !!vr, muted: vr ? vr.muted : true, talk: vr ? this.voice.isSpeaking(vr.vid) : false });
    }
    return list.sort((a, b) => a.slot - b.slot);
  }
  rosterChanged() {
    this.ui.setCrew(this.roster());
    if (this.ui.view === 'lobby' && !this.ui.panel) this.ui.showLobby();
  }
  voiceState() {
    const v = this.voice.state;
    return { on: v.joined, muted: v.muted, joining: v.joining };
  }
  voiceChanged(kind) {
    // кто-то заговорил или замолчал — только подсветка, без перерисовки экранов
    if (kind === 'speaking') return this.ui.setCrew(this.roster());
    const v = this.voice.state;
    const chip = $('#voiceChip');
    chip.classList.toggle('hidden', this.solo);
    chip.classList.toggle('off', !v.joined || v.muted);
    const mk = this.input.touch.on ? '' : ' · M';
    $('#voiceTxt').textContent = v.joining ? 'Подключаю…' : !v.joined ? 'Включить голос' : v.muted ? `Микрофон выключен${mk}` : `Голос включён${mk}`;
    $('#voiceChip .ic').innerHTML = (v.joined && !v.muted ? '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4M8 22h8" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/></svg>' : '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4M8 22h8" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M3 3l18 18" stroke="#f04438" stroke-width="2.6" stroke-linecap="round"/></svg>');
    this.rosterChanged();
  }
  voiceVolume(vid) {
    let vol = settings.voiceVol;
    if (settings.near && this.state === 'world') {
      const pid = this.voice.pidOf(vid);
      const p = this.players.get(pid);
      if (p && p.mode === 'world' && p.st) vol *= clamp(1.25 - Math.hypot(p.st[S.X] - this.player.x, p.st[S.Z] - this.player.z) / 42, 0.1, 1);
    }
    return vol;
  }
  async toggleVoice() {
    if (this.solo) return;
    this.audio.start();
    const v = this.voice.state;
    if (v.joining) return;
    if (!v.joined) {
      const r = await this.voice.join();
      if (r.ok) {
        this.ui.toast('Голос включён — друзья вас слышат', 'good');
        if (settings.ptt) this.voice.setMuted(true);
      }
    } else {
      this.voice.setMuted(!v.muted);
      this.ui.toast(v.muted ? 'Микрофон выключен' : 'Микрофон включён', v.muted ? '' : 'good', 1400);
    }
  }
  copyLink() {
    const url = `${location.origin}/${locUrl(LOC_ID, this.code).replace(/^\//, '')}`; // у комнат не в бухте в ссылке есть локация: друг сразу откроет нужный мир
    const done = () => this.ui.toast(`Ссылка скопирована: ${url}`, 'good', 3500);
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(done, () => this.ui.toast(url, '', 8000));
    else this.ui.toast(url, '', 8000);
  }
  sendChat(text) {
    if (this.solo) return this.ui.feed(`<b>${esc(this.profile.name)}:</b> ${esc(text)}`, 'chat');
    this.net.send({ t: 'chat', text });
  }

  // ───── переходы ─────
  /** Сменился вид (лобби ↔ бухта): первые секунды новые предметы впервые попадают в кадр — по ним о скорости не судим. */
  settle() {
    this.tuner.bad = this.tuner.good = 0;
    this.tuner.hold = Math.max(this.tuner.hold, 4);
    this.tunePlan = null;
  }
  toLobbyState() {
    this.tut.stop();
    this.lhStop();
    this.roomStop();
    if (this.dartsOn) this.endDarts(true);
    if (this.guitarOn) this.endGuitar();
    if (this.race) {
      this.race = null;
      this.ui.raceHud(null);
    }
    this.fiesta.stop();
    this.towDrop();
    this.state = 'lobby';
    this.inWorld = false;
    this.settle();
    this.resetBoat();
    this.fishing.reelIn(true);
    this.donka.pick(true); // донку, оставленную у воды, забираем с собой
    this.vm.setVisible(false);
    this.input.enabled = false;
    this.input.unlock();
    this.ui.hudShow(false);
    this.ui.catchCard(null);
    this.ui.alert(null);
    this.ui.banner(null);
    this.ui.hideScreen();
    this.ui.showLobby();
    this.voiceChanged();
    this.market();
    this.syncQuests();
    if (this.checkMastery()) this.ui.showLobby(); // звёзды, заработанные раньше, — награда при первом же входе (и монеты в шапке сразу новые)
    if (!this.solo) this.net.send({ t: 'mode', m: 'lobby' });
    if (this.voyageArrive) {
      this.voyageArrive = false;
      this.voyageLand = true;
      setTimeout(() => this.state === 'lobby' && this.enterWorld(), 400);
    }
  }
  toLobby() {
    if (this.fishing.state === 'fight' || this.fishing.state === 'beast') return this.ui.toast('Сначала вытащите рыбу', 'bad');
    this.ui.panel = null;
    this.toLobbyState();
  }
  enterWorld() {
    this.audio.start();
    if (this.state !== 'world') this.ui.dip(); // лобби стоит в золотом часе, бухта — в своём: смену света прячем
    this.state = 'world';
    this.inWorld = true;
    this.settle();
    const sp = SPAWNS[this.me.slot % SPAWNS.length];
    this.resetBoat();
    this.player.place(sp[0], sp[1], 0);
    if (this.voyageLand) {
      // приплыли: стоим на причале у своей лодки
      this.voyageLand = false;
      const m = MOORINGS[0];
      // встаём в ряд лицом к воде, через 1,3 м друг от друга, а не друг в друге; где ряд упирается в воду — ближе
      const k = [0, 1, -1, 2, -2, 3, -3, 4][this.me.slot % 8];
      let x = m.sx + Math.cos(m.syaw) * 1.3 * k;
      let z = m.sz - Math.sin(m.syaw) * 1.3 * k;
      for (let t = 0; t < 3 && !canStand(x, z); t++) {
        x = (x + m.sx) / 2;
        z = (z + m.sz) / 2;
      }
      if (!canStand(x, z)) {
        x = m.sx;
        z = m.sz;
      }
      this.player.place(x, z, m.syaw);
      this.arrived = LOC_ID; // для проверок: приплыли сюда всей командой
      this.ui.toast(`Приплыли: ${LOC.place || locOf(LOC_ID).name}. Команда здесь`, 'gold', 4200);
    }
    this.player.eye = heroEye(this.profile.look);
    this.ui.hideScreen();
    this.ui.setPlates([]);
    this.ui.hudShow(true);
    this.ui.refreshHud();
    this.meChar.group.visible = false;
    this.vm.setVisible(true);
    this.fishing.refreshGear();
    this.rosterChanged();
    this.syncQuests();
    this.ui.questTracker();
    this.wxKind = null;
    if (!this.solo) this.net.send({ t: 'mode', m: 'world' });
    this.story.enter(); // история локации: начнётся (или напомнит шаг) через пару секунд после облёта и обучения
    // первый вход на локацию за этот запуск — облёт от общего вида к герою (пропускается любой клавишей)
    if (this.cine && !this.introDone) return this.flyNeeded() ? this.startFlyover() : this.startIntro();
    this.enterDone();
  }
  /**
   * Вход закончен: новичку — памятка, остальным — управление. noLock — мышь не захватывать: после облёта, который
   * кончился сам, нажатия игрока под рукой нет, а захват уже просили в его начале (второй отказ подряд игра сочла бы
   * за «мышь захватить нельзя»); не захвачена — захватит первый же щелчок.
   */
  enterDone(noLock) {
    // новичка учит дед Матвей (этап 53): вместо памятки — «Первая рыбалка» прямо в игре
    const tut = this.tut.start();
    if (!this.profile.seenIntro) {
      this.profile.seenIntro = true;
      saveProfile(this.profile);
      if (!tut) return this.ui.openPanel('help', { first: true });
    }
    this.input.enabled = true;
    if (!noLock) this.input.lock();
  }

  // ───── кино: облёт при входе и кадр с трофеем ─────
  /** Включено ли «кино». */
  get cine() {
    return this.cineUrl === '1' || (this.cineUrl !== '0' && this.cineAuto && settings.cine !== false);
  }
  /** Вид со стороны: свой герой в кадре вместо рук с удочкой. */
  selfShow(on) {
    this.selfOn = on;
    this.selfReady = false;
    this.fishing.tipFrom = this.fishing.dripFrom = null;
    this.vm.setVisible(!on && this.state === 'world' && !this.editing);
    if (on) wantMocap();
    else this.selfFish(null);
  }
  /** Облёт при входе: камера идёт по дуге над водой от общего вида базы к герою; в конце — затемнение и вид из глаз. */
  startIntro() {
    this.introDone = true;
    this.cut = { kind: 'intro', t: 0, dur: 5.2 };
    this.selfShow(true);
    this.ui.hudShow(false);
    // мышь захватываем сразу, пока действует нажатие «В путь» (позже браузер может не дать); сами нажатия во время
    // облёта до игры не доходят (см. кадр игры)
    this.input.enabled = true;
    this.input.lock();
    this.ui.cine(LOC.name, LOC.sub, this.input.touch.on ? 'Коснитесь экрана — пропустить' : 'Любая клавиша — пропустить');
    this.cutBind();
  }
  /** Первый приезд на локацию (этап 63): облёт главных мест — один раз на профиль. */
  flyNeeded() {
    const f = this.profile.flown;
    return !!(FLY && FLY.length && !(f && typeof f === 'object' && f[LOC_ID]));
  }
  /** Облёт главных мест локации, кадр за кадром с подписью, потом — обычный облёт к герою. */
  startFlyover() {
    const p = this.profile;
    p.flown = p.flown && typeof p.flown === 'object' ? p.flown : {};
    p.flown[LOC_ID] = Date.now();
    saveProfile(p);
    this.startIntro();
    const n = FLY.length;
    this.cut = { kind: 'intro', fly: FLY, flyT: n * FLY_SHOT, shot: -1, t: 0, dur: n * FLY_SHOT + 5.2 };
  }
  /** Кадр с трофеем: герой с уловом в руке, камера обходит его полукругом; потом — обратно в вид из глаз. */
  startShot() {
    const f = this.fishing;
    if (this.cut || this.photo || this.state !== 'world' || this.boat.active || this.ride || this.ui.panel || this.ui.chatOpen || f.state !== 'landed' || f.fly) return false;
    this.cut = { kind: 'shot', t: 0, dur: 3.6 };
    this.selfShow(true);
    document.body.classList.add('cinema');
    this.cutBind();
    return true;
  }
  /**
   * Повтор улова (этап 49): последние секунды до улова — на «кукле» героя с постановочных камер (replay.js).
   * Идёт, когда рыба уже в руках или снасть смотана; любая клавиша — выйти. Пишется в видео, если браузер умеет:
   * в конце — предложение сохранить файл.
   */
  startReplay() {
    const f = this.fishing;
    if (this.cut || this.photo || this.state !== 'world' || this.ui.chatOpen || (f.state !== 'landed' && f.state !== 'idle') || f.fly) return false;
    const now = performance.now() / 1000;
    const last = this.replayRec.lastCatch(now);
    if (!last) {
      this.ui.toast('Повтор есть только у свежего улова', '', 2200);
      return false;
    }
    const plan = planReplay(this.replayRec, last);
    if (!plan.segs.length) return false;
    const puppet = new Remote(this.scene, { id: 'replay', slot: this.me ? this.me.slot : 0, mode: 'world', card: this.card(), st: null });
    this.cut = { kind: 'replay', t: 0, dur: plan.dur + 0.35, plan, puppet, evI: 0, rt: plan.segs[0].a, seg: null, shotN: 0, cam: null, sp: last.catch.d.sp };
    this.vm.setVisible(false);
    document.body.classList.add('cinema', 'replay');
    const fish = FISH_BY_ID[last.catch.d.sp] || JUNK_BY_ID[last.catch.d.sp];
    this.ui.cine('Повтор', fish ? fish.name : '', this.input.touch.on ? 'Коснитесь экрана — выйти' : 'Любая клавиша — выйти');
    this.cutBind();
    // видео: пишем весь повтор (кадры и звук игры); сохранить — по кнопке в конце
    this.replayVid = this.replayVid || (ReplayVideo.ok() ? new ReplayVideo(this.canvas, this.audio) : null);
    this.cut.rec = !!(this.replayVid && this.replayVid.start(30));
    return true;
  }
  /** Кадр повтора: часы показа → записанное время; кукла героя, события, камера куска. */
  replayFrame(c, dt0, tw) {
    c.t += dt0;
    if (c.t >= c.dur) {
      this.cutEnd();
      return false;
    }
    const R = this.replayRec;
    const P = c.puppet;
    const { seg, rt, k } = replayAt(c.plan, c.t);
    const jump = seg !== c.seg;
    if (jump) {
      // новый кусок: склейка — состояние ставим сразу, без перетекания из прошлого куска
      c.shotN++;
      c.seg = seg;
      c.cam = null;
      P.a = P.b = null;
    }
    // события до этого мига: всплески — только если их время показано, а не пропущено склейкой
    const E = R.ev;
    while (c.evI < E.length && E[c.evI].t <= rt) {
      const e = E[c.evI++];
      const fxOk = e.t >= c.rt - 0.05;
      if (fxOk || (e.k !== 'land' && e.k !== 'bite' && e.k !== 'jump' && e.k !== 'cast')) P.event(e.k, e.d, fxOk ? this.fx : null);
    }
    c.rt = rt;
    // состояние: кукла показывает «сейчас минус задержка» — даём ей записанное с той же опорой времени
    const st = R.st;
    let i0 = 0;
    while (i0 < st.length - 1 && st[i0 + 1].t <= rt) i0++;
    const a = st[i0];
    const b = st[Math.min(st.length - 1, i0 + 1)];
    if (a && b) {
      P.a = { t: a.t, s: a.s };
      P.b = { t: b.t, s: b.s };
    }
    const sp = seg.speed;
    P.update(dt0 * sp, rt + 0.14, tw, this.fx, true);
    // камера куска; внутри куска — плавно, на склейке — сразу
    const g = P.char.group;
    // куда смотрит герой — на весь кусок тот, что был в его начале: иначе камера качалась бы за каждым поворотом головы
    if (c.yawSeg !== seg) {
      c.yawSeg = seg;
      c.yaw = g.rotation.y - Math.PI;
    }
    const hero = { x: g.position.x, y: g.position.y, z: g.position.z, yaw: c.yaw };
    let bob = P.fish && P.fish.visible ? P.fish.position : P.bob && P.bob.visible ? P.bob.position : null;
    if (seg.shot === 'orbit') {
      // облёт: камере нужен верх улова в руке — чтобы он не ушёл за край кадра
      bob = null;
      if (P.held && P.held.visible) {
        _rb.setFromObject(P.held);
        if (!_rb.isEmpty()) bob = _rh.set((_rb.min.x + _rb.max.x) / 2, _rb.max.y, (_rb.min.z + _rb.max.z) / 2);
      }
    }
    const v = replayCam(seg.shot, hero, bob, k, groundH, c.shotN);
    const cam = this.camera;
    if (!c.cam) c.cam = { p: v.pos.clone(), l: new THREE.Vector3(v.look.x, v.look.y, v.look.z) };
    else {
      const q = 1 - Math.exp(-dt0 * 6);
      c.cam.p.lerp(v.pos, q);
      c.cam.l.lerp(_rl.set(v.look.x, v.look.y, v.look.z), q);
    }
    cam.position.copy(c.cam.p);
    cam.lookAt(c.cam.l);
    if (Math.abs(cam.fov - v.fov) > 0.01) {
      cam.fov = v.fov;
      cam.updateProjectionMatrix();
    }
    cam.updateMatrixWorld();
    // размытие в движении в повторе — слабее: камера сама ездит, и шлейф от неё заметнее, чем от взгляда игрока
    this.gfx.mbK = 0.3;
    // резкость — на герое или рыбе, даль мягко расплывается
    const fd = cam.position.distanceTo(_rl.copy(seg.shot === 'side' || seg.shot === 'orbit' || seg.shot === 'cast' ? g.position : c.cam.l));
    this.replayFocus = fd;
    // рыба в руках у живого героя ждёт конца повтора, в садок сама не уходит
    if (this.fishing.state === 'landed') this.fishing.landT = Math.min(this.fishing.landT, 1.5);
    return true;
  }
  /** Конец повтора: кукла уходит, видео — в файл по кнопке. */
  replayEnd(c) {
    c.puppet.line.hide();
    c.puppet.dispose();
    document.body.classList.remove('replay');
    this.replayFocus = 0;
    this.gfx.mbK = 0.5;
    if (c.rec && this.replayVid) {
      const sp = c.sp;
      this.replayVid.stop().then((blob) => {
        if (!blob || !this.ui) return;
        const f = FISH_BY_ID[sp] || JUNK_BY_ID[sp];
        const name = `rybak-povtor-${(f ? f.id : 'ulov').replace(/[^a-z0-9_-]/gi, '')}-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}`;
        const save = (this.replaySave = () => {
          this.replaySave = null;
          this.replayVid.save(name);
          this.ui.unstick();
          this.ui.toast('Видео сохранено в «Загрузки»', 'good', 2600);
        });
        this.ui.sticky(this.input.touch.on ? 'Повтор записан в видео' : 'Повтор записан в видео · B — сохранить', 'Сохранить', save, 'good');
        clearTimeout(this.replayStickT);
        this.replayStickT = setTimeout(() => {
          this.replaySave = null;
          this.ui.unstick();
        }, 12000);
      });
    }
  }
  /** Любая клавиша, щелчок или касание — пропустить кадр «кино». */
  cutBind() {
    const skip = (e) => {
      const c = this.cut;
      if (!c || c.t < 0.4 || e.repeat) return;
      // в кадре с трофеем открытка и фоторежим работают как обычно — сам кадр они не обрывают
      if (c.kind === 'shot' && (mapCode(e.code) === 'KeyP' || mapCode(e.code) === 'KeyF')) return;
      this.cutEnd(true);
    };
    this.cutOff = () => {
      removeEventListener('keydown', skip);
      removeEventListener('pointerdown', skip);
    };
    addEventListener('keydown', skip);
    addEventListener('pointerdown', skip);
  }
  /** Конец кадра «кино»: короткое затемнение — и снова вид из глаз. byUser — кадр пропущен нажатием. */
  cutEnd(byUser) {
    const c = this.cut;
    if (!c) return;
    this.cut = null;
    if (this.cutOff) this.cutOff();
    this.cutOff = null;
    if (c.kind === 'replay') this.replayEnd(c);
    this.selfShow(false);
    this.ui.cine(null);
    document.body.classList.remove('cinema');
    if (this.state !== 'world') return; // ушли в лобби или на заставку — там всё своё
    this.ui.dip();
    if (c.kind === 'intro') {
      this.cutQuiet = 0.26; // нажатие, которым пропустили облёт, в игру не идёт
      this.ui.hudShow(true);
      if (!this.ui.panel) this.enterDone(!byUser);
    }
  }
  /** Камера кадра «кино» — каждый кадр игры, сразу после камеры игрока. dt0 — время кадра без ускорения. */
  cutFrame(dt0, tw) {
    const c = this.cut;
    if (!c) return false;
    if (c.kind === 'replay') return this.replayFrame(c, dt0, tw);
    const f = this.fishing;
    c.t += dt0;
    if (c.t >= c.dur || this.ui.panel || (c.kind === 'shot' && f.state !== 'landed')) {
      this.cutEnd();
      return false;
    }
    if (c.kind === 'reg') {
      // старт регаты со стороны: камера низко над водой сбоку от линии, смотрит на яхты
      const plan = this.regatta.plan;
      const boats = this.regatta.boats ? this.regatta.boats.filter((q) => q.group.visible) : [];
      if (!plan || !boats.length) {
        this.cutEnd();
        return false;
      }
      let cx = 0;
      let cz = 0;
      for (const q of boats) {
        cx += q.group.position.x;
        cz += q.group.position.z;
      }
      cx /= boats.length;
      cz /= boats.length;
      const st = plan.start;
      const o = plan.out;
      const k = c.t / c.dur;
      const side = (c.side ||= Math.random() < 0.5 ? -1 : 1);
      const px = st.x - o.z * side * (22 - 6 * k) - o.x * 4;
      const pz = st.z + o.x * side * (22 - 6 * k) - o.z * 4;
      const cam = this.camera;
      cam.position.set(px, Math.max(2.6, groundH(px, pz) + 2.2), pz);
      cam.lookAt(cx, 2.4, cz);
      if (Math.abs(cam.fov - 44) > 0.01) {
        cam.fov = 44;
        cam.updateProjectionMatrix();
      }
      cam.updateMatrixWorld();
      return true;
    }
    if (c.fly && c.t < c.flyT) {
      // знакомство с локацией (этап 63): место за местом, смена — через затемнение
      const i = Math.min(c.fly.length - 1, Math.floor(c.t / FLY_SHOT));
      const sh = c.fly[i];
      if (i !== c.shot) {
        if (c.shot >= 0) this.ui.dip();
        c.shot = i;
        this.ui.cine(LOC.name, sh.name, this.input.touch.on ? 'Коснитесь экрана — пропустить' : 'Любая клавиша — пропустить', 'fly');
      }
      const q = flyCam(sh, (c.t - i * FLY_SHOT) / FLY_SHOT);
      const cam = this.camera;
      cam.position.set(q.x, q.y, q.z);
      cam.lookAt(q.tx, q.ty, q.tz);
      if (Math.abs(cam.fov - 46) > 0.01) {
        cam.fov = 46;
        cam.updateProjectionMatrix();
      }
      cam.updateMatrixWorld();
      return true;
    }
    if (c.fly && c.shot !== 99) {
      // места показаны — дальше обычный облёт к герою, с затемнением на стыке
      c.shot = 99;
      this.ui.dip();
      this.ui.cine(LOC.name, LOC.sub, this.input.touch.on ? 'Коснитесь экрана — пропустить' : 'Любая клавиша — пропустить');
    }
    const pl = this.player;
    const k = c.fly ? Math.max(0, c.t - c.flyT) / (c.dur - c.flyT) : c.t / c.dur;
    const s = k * k * (3 - 2 * k);
    // вперёд — куда смотрит герой (у базы это вода), вправо — по правую руку
    const fx = -Math.sin(pl.yaw), fz = -Math.cos(pl.yaw);
    const rx = Math.cos(pl.yaw), rz = -Math.sin(pl.yaw);
    let a, r, h, ty, fov;
    if (c.kind === 'intro') {
      // От общего вида (шестьдесят метров, слева над водой) — к герою: дуга в сорок пять градусов, всё ниже и ближе.
      // Гирлянду, что тянется от лавки к фонарю на пирсе, камера проходит поверху (метром выше провода) и только
      // потом ныряет к настилу: кончает в четырёх с половиной метрах перед героем, на уровне глаз — между ними
      // уже ничего не висит. (База на всех локациях одна, поэтому путь один.)
      a = lerp(-0.86, -0.06, s);
      r = lerp(60, 4.6, s);
      h = 1.65 + 9.35 * (1 - s) ** 0.6;
      ty = lerp(3.2, 1.35, s);
      fov = lerp(50, 44, s);
    } else {
      // трофей: камера в трёх метрах перед героем обходит его справа налево на уровне груди
      f.landT = Math.min(f.landT, 1.5); // пока идёт кадр, улов сам в садок не уходит
      const low = pl.sit ? 0.5 : 0;
      const big = Math.max(0, (this.selfHeld ? this.selfHeld.scale.x : 0.4) - 0.4); // крупная рыба — камера дальше и смотрит выше: улов в кадре целиком
      a = lerp(0.62, -0.2, s);
      r = lerp(3.5, 2.9, s) + 0.9 * big;
      h = lerp(1.75, 1.5, s) - low;
      ty = 1.34 + 0.35 * big - low;
      fov = 42;
    }
    const px = pl.x + (fx * Math.cos(a) + rx * Math.sin(a)) * r;
    const pz = pl.z + (fz * Math.cos(a) + rz * Math.sin(a)) * r;
    // над скалой или берегом камера поднимается: в землю не уходит
    const py = Math.max(pl.y + h, groundH(px, pz) + (c.kind === 'intro' ? lerp(3.2, 0.6, s) : 1.1));
    let tx = pl.x, tz = pl.z;
    if (c.kind === 'shot') {
      // герой — левее середины кадра: справа карточка улова
      const dx = pl.x - px, dz = pl.z - pz, dl = Math.hypot(dx, dz) || 1;
      tx += (-dz / dl) * 0.5;
      tz += (dx / dl) * 0.5;
    }
    const cam = this.camera;
    cam.position.set(px, py, pz);
    cam.lookAt(tx, pl.y + ty, tz);
    if (Math.abs(cam.fov - fov) > 0.01) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
    cam.updateMatrixWorld();
    return true;
  }
  /** Улов в руке своего героя (вид со стороны): c — улов или null (убрать). */
  selfFish(c) {
    const key = c ? `${c.sp}|${c.len}` : '';
    if (key === (this.selfFishKey || '')) return;
    this.selfFishKey = key;
    if (this.selfHeld) {
      if (this.meChar.heldL === this.selfHeld) this.meChar.holdL(null);
      else if (this.selfHeld.parent) this.selfHeld.parent.remove(this.selfHeld);
      this.selfHeld = null;
    }
    if (!c || !FISH_BY_ID[c.sp] || !this.meChar.j || !this.meChar.j.eL) return;
    // как у друзей (remote.js): рыба в поднятой левой руке, размер — по длине. Только крупнее, чем видят друзья
    // (там метровая щука — полметра): в своём кадре трофей должен выглядеть трофеем
    const fish = buildFish(c.sp);
    const s = clamp(0.2 + clamp((c.len || 30) / 100, 0.16, 2.6) * 0.45, 0.26, 1);
    fish.scale.setScalar(s);
    fish.rotation.set(0, 0, -Math.PI / 2);
    this.meChar.holdL(fish, s); // в кулак героя (этап 45: идёт за рукой, когда герой нагибается за уловом)
    wetFish(fish, 1, 0.6);
    this.selfHeld = fish;
  }
  /** Этап 56: эту рыбу можно бросить чайкам — обычная мелочь (до 800 г, не трофей), и чайки на этой локации есть. */
  gullsOk(c) {
    const f = c && !c.junk ? FISH_BY_ID[c.sp] : null;
    return !!(f && HAS.gulls && f.rar <= 1 && !c.trophy && !c.cheat && c.w <= 0.8);
  }
  /**
   * Мелочь — чайкам (этап 56): рыбка летит дугой в воду перед рыбаком, стая слетается, одна чайка пикирует и хватает её
   * у самой воды (scenery.js: snatch). Воды впереди нет — просто отпустил.
   */
  feedGulls(c) {
    const cam = this.camera.position;
    const yaw = this.camera.rotation.y;
    let tx = cam.x;
    let tz = cam.z;
    let ok = false;
    for (let d = 8.5; d >= 3 && !ok; d -= 1.1) {
      tx = cam.x - Math.sin(yaw) * d;
      tz = cam.z - Math.cos(yaw) * d;
      ok = groundH(tx, tz) < -0.3 && !deckAt(tx, tz);
    }
    if (!ok) return this.audio.splash(0.45);
    if (this.gullToss) this.scene.remove(this.gullToss.fish);
    const fish = buildFish(c.sp);
    fish.scale.setScalar(clamp((c.len || 20) / 100, 0.14, 0.45));
    this.scene.add(fish);
    const from = new THREE.Vector3(cam.x - Math.sin(yaw) * 0.6, cam.y - 0.3, cam.z - Math.cos(yaw) * 0.6);
    this.gullToss = { fish, t: 0, dur: 0.95, from, to: new THREE.Vector3(tx, 0, tz) };
    const T = this.nowSec();
    this.locals.catchAt = { x: tx, z: tz, until: T + 12, on: 1, snatch: T };
    this.audio.gullAt(0.45, 0, this.audio.at ? this.audio.at(tx, 6, tz, { roll: 0, amb: true }) : null);
  }
  /** Полёт брошенной чайкам рыбки (каждый кадр, пока летит). */
  gullTossStep(dt) {
    const g = this.gullToss;
    if (!g) return;
    g.t += dt;
    const u = Math.min(1, g.t / g.dur);
    g.fish.position.lerpVectors(g.from, g.to, u);
    g.fish.position.y += Math.sin(u * Math.PI) * 1.8;
    g.fish.rotation.set(g.t * 7, 0, -Math.PI / 2 + g.t * 4);
    if (u < 1) return;
    this.fx.splash(g.to.x, g.to.z, 0.45);
    this.scene.remove(g.fish);
    this.gullToss = null;
    this.audio.gullAt(0.6, 0, this.audio.at ? this.audio.at(g.to.x, 2, g.to.z, { roll: 0, amb: true }) : null);
  }
  /** Этап 56: погладить собаку деда — герой присел (друзья видят), собака радуется и полминуты ходит следом. */
  petDog() {
    this.locals.petDog(this.nowSec());
    const d = this.locals.dog;
    const pl = this.player;
    pl.crouch = 2.4; // от первого лица — глаза ниже, удочка опущена, взгляд — на собаку
    pl.lookTo = { yaw: Math.atan2(-(d.x - pl.x), -(d.z - pl.z)), pitch: -Math.atan2(0.45, Math.max(0.9, Math.hypot(d.x - pl.x, d.z - pl.z))), t: 1.2 };
    this.emote = 'pet';
    this.emoteT = emoteDur('pet');
    this.ev('emote', { k: 'pet', n: 0 });
    if (this.selfOn) wantMocap();
  }
  /** Этап 60: погладить кота базы — как собаку: герой присел, кот встал, хвост трубой, потом ходит следом. */
  petCat() {
    this.locals.petCat(this.nowSec());
    const c = this.locals.cat;
    const pl = this.player;
    pl.crouch = 2.4;
    pl.lookTo = { yaw: Math.atan2(-(c.x - pl.x), -(c.z - pl.z)), pitch: -Math.atan2(0.5, Math.max(0.8, Math.hypot(c.x - pl.x, c.z - pl.z))), t: 1.2 };
    this.emote = 'pet';
    this.emoteT = emoteDur('pet');
    this.ev('emote', { k: 'pet', n: 0 });
    if (this.selfOn) wantMocap();
  }
  /** Жесты: клавиши 1–4 (на телефоне — кнопка «ЖЕСТ»). quiet — без подписи на экране (фоторежим). */
  emoteKeys(i, quiet) {
    for (const [k, em] of [['Digit1', 'wave'], ['Digit2', 'thumb'], ['Digit3', 'cheer'], ['Digit4', 'dance']]) {
      if (!i.hit(k)) continue;
      this.emote = em;
      this.emoteT = emoteDur(em);
      if (em === 'dance') this.danceN = (this.danceN || 0) + 1; // три танца по очереди
      this.ev('emote', { k: em, n: this.danceN || 0 });
      this.attn = { x: this.player.x, z: this.player.z, until: performance.now() / 1000 + 2.5, by: -1 }; // на жест оборачиваются
      if (this.selfOn) wantMocap();
      if (!quiet) this.ui.toast({ wave: 'Привет!', thumb: 'Браво!', cheer: 'Ура!', dance: 'Танцуем' }[em], '', 900);
    }
  }

  // ───── фоторежим ─────
  /** Свободная камера: герой остаётся на месте, интерфейс убран; F или Esc — выйти, Enter или щелчок — открытка. */
  photoStart() {
    if (this.photo || this.state !== 'world' || this.ui.panel) return false;
    const f = this.fishing;
    if (this.boat.active || this.ride) {
      this.ui.toast('Фоторежим работает на берегу и на причале', '', 2200);
      return false;
    }
    if (f.state !== 'idle' && f.state !== 'landed') {
      this.ui.toast('Фоторежим — когда снасть не заброшена или улов в руках', '', 2400);
      return false;
    }
    if (this.cut) this.cutEnd(); // из кадра с трофеем — сразу в фоторежим
    const pl = this.player;
    const fx = -Math.sin(pl.yaw), fz = -Math.cos(pl.yaw);
    const rx = Math.cos(pl.yaw), rz = -Math.sin(pl.yaw);
    // камера встаёт в трёх метрах перед героем, чуть сбоку (со стороны свободной руки: удочка не закрывает лицо), и смотрит на него
    const x = pl.x + fx * 3.0 - rx * 0.9;
    const z = pl.z + fz * 3.0 - rz * 0.9;
    const y = Math.max(pl.y + 1.5, groundH(x, z) + 0.5);
    this.photo = { x, y, z, yaw: Math.atan2(x - pl.x, z - pl.z), pitch: -0.06, fov: 46, focus: 3.3, blur: 1, hour: null, hour0: this.fixedHour };
    this.selfShow(true);
    this.ui.hudShow(false);
    this.photoHint();
    return true;
  }
  photoHint() {
    const ph = this.photo;
    const kb = (t) => `<kbd class="g">${t}</kbd>`;
    this.ui.cine('Фоторежим', '', `${kb('W')}${kb('A')}${kb('S')}${kb('D')} лететь · ${kb('Q')}${kb('E')} ниже и выше · ${kb('SHIFT')} быстрее · колесо — приблизить<br>${kb('[')}${kb(']')} час: ${ph.hour == null ? 'как есть' : fmtClock(ph.hour)} · ${kb('R')}${kb('T')} резкость на ${ph.focus.toFixed(1)} м · ${kb('G')} размытие фона: ${ph.blur ? 'есть' : 'нет'} · ${kb('1')}–${kb('4')} жест<br>${kb('ENTER')} или щелчок — открытка · ${kb('F')} выйти`, 'photo');
  }
  photoEnd() {
    const ph = this.photo;
    if (!ph) return;
    this.photo = null;
    this.fixedHour = ph.hour0;
    this.selfShow(false);
    this.gfx.dofNear = 1.6;
    this.gfx.dofFar = 9;
    this.ui.cine(null);
    if (this.state === 'world') this.ui.hudShow(true);
  }
  /** Управление фоторежима — каждый кадр, до всего остального. dt0 — время кадра без ускорения. */
  photoFrame(dt0) {
    const ph = this.photo;
    if (!ph) return false;
    const i = this.input;
    const f = this.fishing;
    if (this.ui.panel || this.ui.chatOpen || (f.state !== 'idle' && f.state !== 'landed')) {
      this.photoEnd();
      return false;
    }
    if (i.hit('KeyF') || i.hit('Escape')) {
      this.photoEnd();
      i.pressed.clear();
      i.primary = false;
      return false;
    }
    if (f.state === 'landed') f.landT = Math.min(f.landT, 1.5); // пока снимаем, улов сам в садок не уходит
    if (i.hit('Enter') || i.hit('Primary')) {
      // снимок: кадр уже без интерфейса и рук; дальше — открытка, как обычно
      i.pressed.clear();
      i.primary = false;
      this.photoCam();
      this.postcard();
      this.photoEnd();
      return false;
    }
    let hint = false;
    if (i.hit('BracketLeft') || i.hit('BracketRight')) {
      ph.hour = ((ph.hour == null ? Math.round(this.hours * 2) / 2 : ph.hour) + (i.hit('BracketRight') ? 0.5 : -0.5) + 24) % 24;
      this.fixedHour = ph.hour;
      hint = true;
    }
    if (i.hit('KeyG')) {
      ph.blur = ph.blur ? 0 : 1;
      hint = true;
    }
    const kf = (i.keys.has('KeyT') ? 1 : 0) - (i.keys.has('KeyR') ? 1 : 0);
    if (kf) {
      ph.focus = clamp(ph.focus * (1 + kf * dt0 * 0.9), 0.6, 60);
      hint = true;
    }
    if (hint) this.photoHint();
    this.emoteKeys(i, true); // жест героя — для снимка
    // взгляд — мышью, полёт — клавишами; от героя дальше сорока метров не улететь
    ph.yaw -= i.lookDX * 0.0022 * settings.sens;
    ph.pitch = clamp(ph.pitch - i.lookDY * 0.0022 * settings.sens * (settings.invertY ? -1 : 1), -1.45, 1.45);
    const mz = (i.keys.has('KeyW') ? 1 : 0) - (i.keys.has('KeyS') ? 1 : 0);
    const mx = (i.keys.has('KeyD') ? 1 : 0) - (i.keys.has('KeyA') ? 1 : 0);
    const my = (i.keys.has('KeyE') ? 1 : 0) - (i.keys.has('KeyQ') ? 1 : 0);
    const sp = 4.2 * (i.keys.has('ShiftLeft') || i.keys.has('ShiftRight') ? 3 : 1) * dt0;
    const cy = Math.cos(ph.yaw), sy = Math.sin(ph.yaw), cp = Math.cos(ph.pitch);
    ph.x += (-sy * cp * mz + cy * mx) * sp;
    ph.z += (-cy * cp * mz - sy * mx) * sp;
    ph.y += (Math.sin(ph.pitch) * mz + my) * sp;
    const pl = this.player;
    const dx = ph.x - pl.x, dz = ph.z - pl.z;
    const d = Math.hypot(dx, dz);
    if (d > 40) {
      ph.x = pl.x + (dx / d) * 40;
      ph.z = pl.z + (dz / d) * 40;
    }
    ph.y = clamp(ph.y, Math.max(groundH(ph.x, ph.z) + 0.25, 0.4), pl.y + 30);
    // всё остальное в этом кадре (заброс, ходьба, клавиши игры) этих нажатий не видит
    i.pressed.clear();
    i.primary = false;
    i.lookDX = i.lookDY = 0;
    return true;
  }
  photoCam() {
    const ph = this.photo;
    const cam = this.camera;
    cam.position.set(ph.x, ph.y, ph.z);
    cam.rotation.set(ph.pitch, ph.yaw, 0, 'YXZ');
    if (Math.abs(cam.fov - ph.fov) > 0.01) {
      cam.fov = ph.fov;
      cam.updateProjectionMatrix();
    }
    cam.updateMatrixWorld();
  }
  leaveRoom() {
    this.voice.leave(true);
    if (!this.solo) this.net.leave();
    for (const p of this.players.values()) p.remote.dispose();
    this.players.clear();
    this.solo = false;
    this.tour = null;
    this.ui.tourHud(null);
    setUrl(locUrl(LOC_ID));
    this.urlCode = '';
    this.backToTitle('');
  }
  backToTitle(err) {
    this.state = 'title';
    this.inWorld = false;
    if (this.donka) this.donka.pick(true);
    this.tour = null;
    this.ui.tourHud(null);
    this.resetBoat();
    this.fishing.reelIn(true);
    this.vm.setVisible(false);
    this.meChar.group.visible = false;
    this.input.enabled = false;
    this.input.unlock();
    this.ui.hudShow(false);
    this.ui.setPlates([]);
    this.ui.panel = null;
    this.ui.showTitle(err);
  }
  onPanel(name, was) {
    // «витрина в 3D»: открыли — вещь перед глазами; ушли с неё (назад к рынку, в игру) — убрать
    if (name === 'inspect') {
      this.inspect.open(this.ui.popts.id, this.profile);
      if (this.world.scenery.shop) this.world.scenery.shop.highlight(null);
      this.vm.setVisible(false); // свои руки с удочкой не лезут в кадр с вещью
    } else if (was === 'inspect') {
      this.inspect.close();
      this.vm.setVisible(this.state === 'world' && !this.selfOn && !this.editing);
    }
    if (name) {
      this.input.enabled = false;
      this.input.unlock();
      if (name === 'editor') this.startEdit();
      if (name !== was && (name === 'journal' || name === 'quests' || name === 'help' || name === 'top')) this.audio.page();
      return;
    }
    if (was === 'editor') this.endEdit();
    if (was === 'save') this.pendingSave = this.pendingCode = null; // выбранный, но не подтверждённый файл или код сохранения забываем
    if (was === 'card') this.pcard = null;
    if (this.state === 'world') {
      this.ui.hideScreen();
      this.ui.coinsTo(this.profile.coins); // монеты, полученные под панелью, набегают на глазах
      this.input.enabled = true;
      this.input.lock();
    } else if (this.state === 'lobby') this.ui.showLobby();
    else this.ui.showTitle();
  }

  // ───── редактор персонажа ─────
  startEdit() {
    this.editing = true;
    this.editH = null;
    this.editYaw = 0.35;
    if (this.state === 'world') {
      this.meChar.group.position.set(this.player.x, this.player.y, this.player.z);
      this.editBase = this.player.yaw;
    }
    this.vm.setVisible(false);
  }
  endEdit() {
    this.editing = false;
    this.meChar.setLook(this.profile.look);
    if (this.state === 'world') {
      this.meChar.group.visible = false;
      this.vm.setVisible(true);
    }
  }
  editLook(look) {
    this.meChar.setLook(look);
  }
  saveLook(look) {
    this.profile.look = look;
    saveProfile(this.profile);
    this.vm.setLook(fpLook(look));
    this.player.eye = heroEye(look);
    this.sendCard();
    this.rosterChanged();
    this.ui.toast('Образ сохранён', 'good');
  }
  bindEditorDrag() {
    let drag = null;
    this.canvas.addEventListener('pointerdown', (e) => {
      if (this.editing) drag = e.clientX;
    });
    addEventListener('pointermove', (e) => {
      if (drag == null || !this.editing) return;
      this.editYaw += (e.clientX - drag) * 0.012;
      drag = e.clientX;
    });
    addEventListener('pointerup', () => (drag = null));
    addEventListener('pointercancel', () => (drag = null));
  }

  // ───── лодка ─────
  seaMap() {
    return this._seaMap || (this._seaMap = drawMinimap(512, 276, SEA_VIEW));
  }
  /** Своя лодка куплена (лавка, «Прочее»): за выходы не платят, сдавать её не нужно, на носу — вымпел цвета игрока. */
  ownBoat() {
    return owns(this.profile, 'boat');
  }
  /** Вымпел на своей лодке — цвета метки игрока на карте; у прокатной его нет. */
  dressBoat() {
    const own = this.ownBoat();
    this.boat.vis.setOwner(own ? MARKS[this.me.slot % MARKS.length].color : null, own ? boatCard(this.profile) : null);
    if (own) this.boat.rented = true;
  }
  /** Первый выход бесплатный — чтобы новичок без монет тоже попробовал. */
  boatPrice() {
    return this.ownBoat() || !this.profile.boatTrips ? 0 : BOAT_PRICE;
  }
  rentBoat() {
    const p = this.profile;
    const price = this.boatPrice();
    if (p.coins < price) {
      this.audio.error();
      return this.ui.toast(`На прокат не хватает ${fmtCoins(price - p.coins)} монет — продайте улов на рынке`, 'bad', 3400);
    }
    p.coins -= price;
    p.boatTrips = (p.boatTrips || 0) + 1;
    saveProfile(p);
    this.boat.rented = true;
    this.boat.away = false;
    this.audio.buy();
    this.ui.refreshHud();
    this.ui.toast(price ? `Лодка ваша: −${price} монет. Вернёте её к этому пирсу` : 'Первый выход — бесплатно. Лодку вернёте к этому пирсу', 'good', 3800);
    this.ev('boat', { k: 'rent' });
    this.boardBoat();
  }
  boardBoat() {
    const b = this.boat;
    this.fishing.reelIn(true);
    b.board();
    this.player.boat = b;
    this.player.yaw = b.yaw;
    this.player.pitch = -0.1;
    this.audio.step(true, true);
    if (!this.boatHinted) {
      this.boatHinted = true;
      this.ui.toast(this.input.touch.on ? 'Джойстик вперёд — ход, в стороны — руль. Рыбачить можно прямо с борта' : this.input.device === 'pad' ? 'Левый стик — ход и руль. Рыбачить можно прямо с борта' : 'W — ход, S — назад, A и D — руль. Рыбачить можно прямо с борта', '', 6000);
    }
  }
  /** Причалить и выйти на настил. Дома после выхода в море лодка сдаётся. */
  dock(mi) {
    const b = this.boat;
    const m = MOORINGS[mi];
    b.toMooring(mi);
    this.player.boat = null;
    this.player.place(m.sx, m.sz, m.syaw);
    this.audio.motor(-1);
    this.audio.step(true, true);
    if (m.rent && b.away) {
      b.away = false;
      if (this.ownBoat()) this.ui.toast('Лодка на своём месте — выходите в море, когда захотите', 'good', 2600);
      else {
        b.rented = false;
        this.ui.toast('Лодка сдана. Захотите ещё — она ждёт у пирса', 'good', 3000);
      }
    } else if (!m.rent) this.ui.toast(`${m.name}. Лодка ждёт у причала`, '', 2600);
  }
  /** Лодка — на место у пирса, прокат закрыт: при входе в бухту и выходе из неё. */
  resetBoat() {
    this.boat.toMooring(0);
    this.boat.rented = false;
    this.boat.away = false;
    this.dressBoat();
    this.ride = null;
    this.player.boat = null;
    this.audio.motor(-1);
    this.audio.hush();
  }

  // ───── общая лодка: друг берёт пассажиров ─────
  /** Чья лодка: своя (если она в прокате) или друга — её картинка (BoatVisual), пока она видна. */
  rideBoat(id) {
    if (id === this.me.id) return this.boat.rented ? this.boat.vis : null;
    const p = this.players.get(id);
    return p ? p.remote.boat : null;
  }
  /**
   * Лодка друга, в которую сейчас можно сесть: стоит рядом (или у причала, на который мы вышли) и не на ходу.
   * aboard: true — только лодки, в которых сидит хозяин. Возвращает { p, seat }; seat = 0 — свободных мест нет.
   */
  rideTarget(aboard = false) {
    const pl = this.player;
    let best = null;
    let bd = 1e9;
    for (const p of this.players.values()) {
      const r = p.remote;
      if (p.mode !== 'world' || !p.st || !r.boat) continue;
      const bs = p.st[S.BOAT] | 0;
      if (!bs || (aboard && bs !== 1) || (bs === 1 && Math.abs(r.bv) > 2.5)) continue; // на ходу в лодку не запрыгнуть
      const g = r.boat.group.position;
      let d = Math.hypot(pl.x - g.x, pl.z - g.z);
      // у причала чужая лодка стоит борт к борту со своей, дальше от настила — садятся в неё с того же места
      if (bs >= 2 && MOORINGS[bs - 2] && Math.hypot(pl.x - MOORINGS[bs - 2].sx, pl.z - MOORINGS[bs - 2].sz) < 2.6) d = Math.min(d, 2);
      if (d < 4.6 && d < bd) {
        bd = d;
        best = p;
      }
    }
    if (!best) return null;
    const taken = new Set();
    for (const o of this.players.values()) if (o.mode === 'world' && o.st && (o.st[S.RIDE] | 0) === best.id) taken.add(o.st[S.SEAT] | 0);
    let seat = 0;
    for (let k = BOAT_SEATS; k >= 1; k--) if (!taken.has(k)) seat = k;
    return { p: best, seat };
  }
  boardRide(p, seat) {
    if (!p.remote.boat) return;
    this.fishing.reelIn(true);
    const ride = (this.ride = new Ride(p.id, p.remote.boat, seat));
    this.player.boat = ride;
    this.player.yaw = ride.yaw;
    this.player.pitch = -0.1;
    this.audio.step(true, true);
    this.ev('boat', { k: 'ride', to: p.id });
    this.ui.toast(`Вы в лодке у ${p.card.name}. Забрасывать можно, когда лодка стоит`, 'good', 4200);
  }
  nearMooring(x, z) {
    let best = 0;
    let bd = 1e9;
    MOORINGS.forEach((m, k) => {
      const d = Math.hypot(m.x - x, m.z - z);
      if (d < bd) {
        bd = d;
        best = k;
      }
    });
    return best;
  }
  /** Сойти с лодки друга на причал mi. forced — лодки больше нет: хозяин сдал её, ушёл в лобби или потерял связь. */
  leaveRide(mi, forced = false) {
    const ride = this.ride;
    if (!ride) return;
    this.ride = null;
    this.player.boat = null;
    this.fishing.reelIn(true);
    const m = MOORINGS[mi] || MOORINGS[0];
    // на шаг в сторону от места, куда выходит хозяин, — чтобы не встать друг в друга
    const side = ride.seatI === 1 ? 1 : -1;
    let x = m.sx + Math.cos(m.syaw) * 0.9 * side;
    let z = m.sz - Math.sin(m.syaw) * 0.9 * side;
    if (!canStand(x, z)) {
      x = m.sx;
      z = m.sz;
    }
    this.player.place(x, z, m.syaw);
    this.audio.motor(-1);
    this.audio.step(true, true);
    this.ev('boat', { k: 'off' });
    this.ui.toast(forced ? `Лодка ушла из-под вас — вы на причале: ${m.name}` : `${m.name}. Вы на причале`, forced ? '' : 'good', 3200);
  }
  /** Мотор чужой лодки слышен неподалёку — ближайшей из тех, где сидит хозяин; лодка, в которой едем сами, уже звучит. */
  hearBoats() {
    const pl = this.player;
    let bd = MOTOR_FAR, bx = 0, bz = 0, bk = -1;
    for (const p of this.players.values()) {
      const r = p.remote;
      if (p.mode !== 'world' || !p.st || !r.boat || (p.st[S.BOAT] | 0) !== 1 || (this.ride && this.ride.id === p.id)) continue;
      const g = r.boat.group.position;
      const d = Math.hypot(g.x - pl.x, g.z - pl.z);
      if (d < bd) {
        bd = d;
        bx = g.x - pl.x;
        bz = g.z - pl.z;
        bk = Math.abs(r.bv) / VMAX;
      }
    }
    this.audio.motorNear(QUIET ? -1 : bk, bd, bk >= 0 && bd > 0.01 ? (bx * Math.cos(pl.yaw) - bz * Math.sin(pl.yaw)) / bd : 0);
  }
  /** Гребки без мотора: на вёслах — пара лопастей с уключинами, с веслом — по очереди с каждого борта. k — ход от 0 до 1. */
  strokes(dt, k) {
    if (!(k > 0.08)) {
      this.strokePh = 0.7; // тронулись — первый гребок почти сразу
      return;
    }
    this.strokePh = (this.strokePh || 0) + dt * (0.5 + 0.55 * k);
    if (this.strokePh < 1) return;
    this.strokePh -= 1;
    this.strokeSide = -(this.strokeSide || 1);
    const oars = PROPULSION === 'oars';
    this.audio.one(oars ? 'oars' : 'paddle', { vol: 0.32 + 0.4 * k, rate: 0.94 + Math.random() * 0.12, pan: oars ? 0 : this.strokeSide * 0.45 });
  }
  /**
   * Лодка ударилась о преграду: на ходу sp (м/с), местом x, z; edge — у края карты, где преграды нет, а лодку разворачивает волна.
   * aboard — мы в этой лодке, за рулём или пассажиром: удар в полную силу, камеру встряхивает, геймпад и телефон вздрагивают.
   * Со стороны он тем тише и глуше, чем дальше, и слышен с той стороны, где случился. from — чья лодка (0 — своя).
   */
  boatBump(sp, edge, x, z, aboard, from = 0) {
    // 1,2 м/с — порог удара, от 7 м/с и выше — в полную силу
    const p = edge ? 0 : clamp((sp - 1.2) / 6, 0, 1);
    const pl = this.player;
    const dx = x - pl.x, dz = z - pl.z;
    const d = Math.hypot(dx, dz);
    const o = { vol: 1, pan: 0, from };
    if (!aboard) {
      const k = clamp(1.1 - d / BUMP_FAR, 0, 1);
      o.vol = k * k;
      // взгляд игрока — вдоль (−sin yaw, −cos yaw); справа от него — (cos yaw, −sin yaw)
      o.pan = d > 0.01 ? ((dx * Math.cos(pl.yaw) - dz * Math.sin(pl.yaw)) / d) * Math.min(1, d / 6) * 0.75 : 0;
    }
    const hit = this.audio.thud(p, o);
    if (edge && hit && o.vol > 0.02) this.audio.splash(0.8, o.vol);
    // брызги от удара видны всем, кто смотрит: у края карты — от волны, у преграды — только от сильного удара
    if (hit && (edge || hit === 2) && d < 160) this.fx.splash(x, z, edge ? 0.8 : 0.35 + 0.5 * p);
    if (!aboard) return;
    pl.shake = Math.max(pl.shake, Math.min(1, sp / 8));
    this.rumble(120, 0.7);
  }
  /** Каждый кадр, пока мы пассажир: лодку хозяина ставим раньше своей камеры, чтобы сидеть в ней без отставания. */
  rideStep(dt, pnow, tw) {
    const ride = this.ride;
    const o = this.players.get(ride.id);
    const bs = o && o.mode === 'world' && o.st ? o.st[S.BOAT] | 0 : 0;
    if (bs) {
      o.remote.update(dt, pnow, tw, this.fx, true);
      o.remote.stamp = this.frameNo;
    }
    if (!bs || !o.remote.boat) return this.leaveRide(this.nearMooring(this.player.x, this.player.z), true);
    ride.sync(o.remote.boat, o.remote.bv);
    ride.moored = bs >= 2 ? bs - 2 : -1;
    const f = this.fishing;
    if (Math.abs(ride.v) > 4 && f.lineOut && !f.troll && f.state !== 'fight' && f.state !== 'landed') {
      f.reelIn(true);
      this.ui.toast('Лодка пошла — леска смотана', '', 2200);
    }
  }
  /** Из меню: сразу домой, откуда бы ни было. Лодка при этом сдаётся. */
  goHome() {
    if (this.fishing.state === 'fight' || this.fishing.state === 'beast' || this.fishing.state === 'landed') return this.ui.toast('Сначала вытащите рыбу', 'bad');
    this.fishing.reelIn(true);
    const rode = !!this.ride;
    if (rode) this.ev('boat', { k: 'off' });
    this.resetBoat();
    const m = MOORINGS[0];
    this.player.place(m.sx, m.sz, m.syaw);
    this.ui.closePanel();
    this.ui.toast(rode ? LOC.say.back : this.ownBoat() ? `${LOC.say.back}. Лодка — у пирса` : `${LOC.say.back}. Лодка сдана`, 'good', 3000);
  }
  /** В какой части мира точка. */
  areaAt(x, z) {
    return areaAt(x, z);
  }

  // ───── магазин в лавке ─────
  /** Подсказка, когда смотришь на вещь в лавке: что это и почём (или что она уже есть). */
  shopText(id) {
    const it = ITEMS[id];
    const p = this.profile;
    let what;
    if (id === 'bread') what = 'ДАРОМ';
    else if (!it.count && owns(p, id)) what = it.slot && p.equip[it.slot] === id ? 'ВЫБРАНО' : 'ЕСТЬ';
    else what = `${it.cat === 'tackle' && it.pack > 1 ? `×${it.pack} ЗА ` : ''}${fmtCoins(priceOf(id))} МОНЕТ`;
    return `ПОСМОТРЕТЬ — ${it.name.toUpperCase()} · ${what}`;
  }
  /** «Витрина в 3D» (inspect.js, панель inspect): back — куда вернуться (окно рынка), иначе — в игру. */
  openInspect(id, back = null) {
    if (!ITEMS[id]) return;
    this.audio.tick();
    this.ui.openPanel('inspect', { id, back, shop: true });
  }
  /**
   * Дверь лавки открылась или закрылась: d — как далеко камера. Колокольчик звенит, когда открывают входную;
   * служебная (продавец выходит в зал) только скрипит — и слышно её лишь рядом.
   */
  shopDoor(open, d, service = false) {
    if (d > (service ? 7 : 16) || this.state !== 'world') return;
    this.audio.creak();
    if (open && !service) this.audio.shopBell(d);
  }

  // ───── свой домик и своя лодка (этап 50б) ─────
  /** Рекорд дома (щит над полкой): самый ценный трофей журнала. */
  homeBest() {
    const t = topTrophies(this.profile, 1)[0];
    return t ? { sp: t.sp, w: t.e.best } : null;
  }
  /** Чей домик стоит на мостках: свой; нет своего — первого друга, у кого он есть. { me, name, hs } или null. */
  houseHost() {
    const p = this.profile;
    if (p.home && p.home.house) return { me: true, name: p.name || 'Рыбак', hs: null };
    if (this.solo || this.state !== 'world') return null;
    let best = null;
    for (const f of this.players.values()) if (f.mode === 'world' && f.card && f.card.hs && (!best || f.slot < best.slot)) best = f;
    return best ? { me: false, name: best.card.name, hs: best.card.hs, id: best.id } : null;
  }
  /** Стоим в домике (он виден) — рыбку в аквариум пускают только отсюда. */
  inHouseNow() {
    const pl = this.player;
    return !!this.house && this.house.shown && !this.boat.active && !this.ride && inHouse(pl.x, pl.z);
  }
  /** В помещении: в зале лавки или в домике. 0 — снаружи, 1 — лавка, 2 — домик (звук через стену глуше). */
  roomAt(x, z) {
    if (inHall(x, z)) return 1;
    return this.house && this.house.shown && inHouse(x, z) ? 2 : 0;
  }
  /** Раз в секунду: виден ли домик и что в нём; поменялся — карта света базы переснимается, друзьям — новая карточка. */
  houseTick() {
    const h = this.house;
    if (!h) return;
    const host = this.houseHost();
    if (h.setShown(!!host)) {
      this.lmapDone = false; // внутри домика — тень от крыши (lightmap.js)
      this.lmCheck = 0;
      if (host && !this.houseWarm) {
        this.houseWarm = true;
        this.gfx.shaders(h.group, this.camera, this.gfx.quality, this.gfx.glow, this.scene);
      }
    }
    if (host) {
      const p = this.profile;
      const best = host.me ? this.homeBest() : null;
      const src = host.me
        ? { name: host.name, b: best ? [best.sp, best.w] : null, cu: p.stats.tours || 0, md: p.stats.medals || 0, aq: p.home.aqua ? p.home.tank.map((f) => f.sp) : null, fd: [p.home.finds.bottle || 0, p.home.finds.chest || 0] }
        : { name: host.name, b: host.hs.b, cu: host.hs.cu, md: host.hs.md, aq: host.hs.aq, fd: host.hs.fd };
      h.setContent(src);
      // снимки на доске — из своего альбома; перечитываем изредка и когда рядом
      const pl = this.player;
      if ((this.photoT = (this.photoT || 0) - 1) <= 0 && Math.hypot(pl.x + 32.5, pl.z - 10.2) < 20) {
        this.photoT = 6;
        listPhotos().then((l) => h.setPhotos(l));
      }
    }
    // друзьям — что в домике и какая лодка, если поменялось
    const sig = JSON.stringify([this.card().hs, this.card().bt]);
    if (sig !== this.homeSig) {
      const first = this.homeSig === undefined;
      this.homeSig = sig;
      if (!first) this.sendCard();
    }
  }
  /** Подсказка у вещи в домике. */
  houseText(k) {
    const host = this.houseHost();
    const mine = host && host.me;
    const h = this.profile.home;
    if (k === 'shelf') return 'ПОЛКА НАХОДОК — ЗАПИСКИ ИЗ БУТЫЛОК';
    if (k === 'aqua') return !mine ? 'АКВАРИУМ ДРУГА' : h.aqua ? 'АКВАРИУМ — ПУСТИТЬ РЫБКУ ИЗ САДКА' : `МЕСТО ПОД АКВАРИУМ — ${fmtCoins(HOME_PRICE.aqua)} МОНЕТ`;
    if (k === 'board') return 'ДОСКА СО СНИМКАМИ — АЛЬБОМ В ТЕЛЕФОНЕ';
    return 'ТРОФЕИ — ЖУРНАЛ РЫБ';
  }
  houseUse(k) {
    const host = this.houseHost();
    if (k === 'board') {
      this.ui.phoneTab = 'photo';
      return this.ui.openPanel('phone');
    }
    if (k === 'trophy') return this.ui.openPanel('journal');
    if (k === 'aqua' && host && !host.me) return this.ui.toast(`Аквариум ${host.name}: ${host.hs.aq && host.hs.aq.length ? host.hs.aq.map((sp) => FISH_BY_ID[sp].name.toLowerCase()).join(', ') : 'пока пустой'}`, '', 3600);
    this.ui.openPanel('home', { tab: k === 'shelf' ? 'finds' : 'aqua' });
  }
  // ───── маяк в бухте (этап 57): подъём на галерею, журнал смотрителя ─────
  /** Высоко на острове с маяком (выше первого марша лестницы, на тропе, на галерее): отсюда не забросить. */
  lhAbove() {
    const p = this.player;
    if (!LH || this.boat.active || this.ride || p.y <= 3.2) return false;
    const A = LH.area || { x0: -9, x1: 60, z0: -1e4, z1: -73 }; // в бухте — остров за мостками; на Маячной скале — своя (loc/blue.js)
    return p.x > A.x0 && p.x < A.x1 && p.z > A.z0 && p.z < A.z1;
  }
  /** Какой это маяк в записях мест: в бухте — 'lh', на Маячной скале — 'lhb' (этап 62). */
  lhPlace() {
    return (LH && LH.place) || 'lh';
  }
  /** Что делает «действие» у маяка: у двери — подняться, на галерее у дверцы фонаря — спуститься, у ящика — журнал. */
  lhAct(pl, f) {
    if (!LH || !this.world.scenery.tower || f.state !== 'idle' || f.lineOut || pl.track) return null;
    if (onGallery(pl.x, pl.z)) {
      // у дверцы фонаря — спуститься, у ящика на стене — журнал (что ближе)
      const L = logBox();
      const D = lampDoor();
      const dl = Math.hypot(pl.x - L.x, pl.z - L.z);
      const dd = Math.hypot(pl.x - D.sx, pl.z - D.sz);
      if (dl < 0.95 && dl < dd) return { text: 'ВАХТЕННЫЙ ЖУРНАЛ — ПРОЧИТАТЬ', short: 'ЖУРНАЛ', run: () => this.lhLog() };
      if (dd < 0.95) return { text: 'СПУСТИТЬСЯ С МАЯКА', short: 'ВНИЗ', run: () => this.lhClimb(false) };
      return null;
    }
    const D = LH.door;
    if (Math.hypot(pl.x - D.x, pl.z - D.z) < 2.4 && pl.y > D.y - 2.5) return { text: 'МАЯК — ПОДНЯТЬСЯ НА ГАЛЕРЕЮ', short: 'НАВЕРХ', run: () => this.lhClimb(true) };
    return null;
  }
  /** Затемнение экрана на время перехода (за дверью башни и в люке фонаря): o — 0…1. */
  lhVeil(o, ease = false) {
    let v = this._lhVeil;
    if (!v) {
      v = this._lhVeil = document.createElement('div');
      v.id = 'lhveil';
      document.body.appendChild(v);
    }
    v.style.transition = ease ? 'opacity .55s ease-out' : 'none';
    v.style.opacity = String(Math.max(0, Math.min(1, o)));
  }
  /**
   * Подъём на галерею (up) или спуск. Игрок идёт сам: к двери — затемнение — по винтовой лестнице (видно нутро
   * башни) — затемнение у люка — на галерее перед дверцей фонаря. Вниз — обратно. Смотреть по сторонам можно.
   */
  lhClimb(up) {
    const pl = this.player;
    const T = this.world.scenery.tower;
    if (!T || pl.track) return;
    pl.sit = false;
    const ss = (a, b, t) => {
      const k = Math.max(0, Math.min(1, (t - a) / (b - a)));
      return k * k * (3 - 2 * k);
    };
    const inside = (dir) => {
      T.showInside(true);
      pl.follow(climbPath(dir), {
        speed: dir ? 2.5 : 2.9,
        pitch: dir ? 0.14 : -0.3,
        run: (t) => this.lhVeil(1 - ss(0, 0.05, t) + ss(0.93, 1, t)),
        done: () => {
          T.showInside(false);
          if (dir) {
            // на галерее: перед дверцей фонаря, лицом к бухте; дверца закроется за спиной
            const D = lampDoor();
            T.openDoor(true);
            pl.place(D.sx, D.sz, D.yaw);
            pl.pitch = -0.08;
            setTimeout(() => T.openDoor(false), 1400);
            const id = this.lhPlace();
            const m = markPlace(this.profile, id, 'at');
            if (m.fresh) {
              saveProfile(this.profile);
              this.ui.toast(id === 'lhb' ? 'Галерея маяка на Маячной скале: отсюда виден весь Синий простор. Снимок (P) ляжет в альбом' : 'Галерея маяка: отсюда видно всю бухту. Снимок (P) ляжет в альбом', 'gold', 5200);
            }
            this.story.ev({ t: 'place', id }); // история бухты: «поднимись на маяк»
          } else {
            const D = LH.door;
            pl.place(D.x + D.nx * 1.95, D.z + D.nz * 1.95, Math.atan2(-D.nx, -D.nz));
            pl.pitch = -0.05;
          }
          this.lhVeil(1);
          requestAnimationFrame(() => this.lhVeil(0, true));
        }
      });
    };
    if (up) {
      this.audio.creak();
      pl.follow(doorPath(pl.x, pl.z, pl.y), { speed: 1.9, run: (t) => this.lhVeil(ss(0.35, 0.95, t)), done: () => inside(true) });
    } else {
      const D = lampDoor();
      T.openDoor(true);
      this.audio.creak();
      pl.follow([[pl.x, pl.y, pl.z], [D.sx, LH.gal.y, D.sz], [D.x, LH.gal.y, D.z]], {
        speed: 1.3,
        run: (t) => this.lhVeil(ss(0.45, 1, t)),
        done: () => {
          T.openDoor(false);
          inside(false);
        }
      });
    }
  }
  /** Сойти с винтовой лестницы сразу (выход из мира): без затемнения и нутра башни. */
  lhStop() {
    if (this.player.track) this.player.stopTrack();
    const T = this.world && this.world.scenery && this.world.scenery.tower;
    if (T) T.showInside(false);
    if (this._lhVeil) this.lhVeil(0);
  }
  // ───── пещера за Большим каскадом (этап 57) ─────
  /** Раз в секунду: впервые зашёл в пещеру — запомнить и сказать, что тут. */
  placeTick() {
    if (this.state !== 'world') return;
    // хижина Ирмы (этап 62): зашёл в первый раз — сказать, что тут
    if (HUT && !this.boat.active && hutInside(this.player.x, this.player.z)) {
      const m = markPlace(this.profile, 'hut', 'at');
      if (m.fresh) {
        saveProfile(this.profile);
        this.ui.toast('Хижина Ирмы: на столе — её тетрадь, на полке над очагом — банка с жемчугом', 'gold', 5200);
      }
      this.story.ev({ t: 'place', id: 'hut' });
    }
    if (!CAVE) return;
    const sc = this.world.scenery;
    if (sc.cave) sc.cave.setFound(!!(this.profile.places && this.profile.places.cave && this.profile.places.cave.chest));
    if (this.boat.active || this.ride) return;
    const pl = this.player;
    if (areaAt(pl.x, pl.z) !== 'cave' || pl.y > CAVE.floor + 3) return;
    const m = markPlace(this.profile, 'cave', 'at');
    if (m.fresh) {
      saveProfile(this.profile);
      this.ui.toast('Пещера за водопадом: в тихой заводи чаще берёт редкая рыба. А на камне у стены — сундучок', 'gold', 5600);
    }
    this.story.ev({ t: 'place', id: 'cave' }); // история Водопадной чаши: «сходи в пещеру»
  }
  /** «Действие» у сундучка в пещере: открыть (в первый раз) или перечитать записку. */
  caveAct(pl, f) {
    const sc = this.world.scenery;
    if (!CAVE || !sc.cave || f.state !== 'idle' || f.lineOut) return null;
    const C = CAVE.chest;
    if (Math.hypot(pl.x - C.x, pl.z - C.z) > 1.45 || Math.abs(pl.y - CAVE.hall.y) > 1.2) return null;
    const got = this.profile.places && this.profile.places.cave && this.profile.places.cave.chest;
    return got ? { text: 'ЗАПИСКА У СУНДУЧКА — ПРОЧИТАТЬ', short: 'ЗАПИСКА', run: () => this.caveOpen() } : { text: 'СУНДУЧОК — ОТКРЫТЬ', short: 'СУНДУЧОК', run: () => this.caveOpen() };
  }
  /** Сундучок: в первый раз — монеты (и сундучок на полку в домике), записка; потом — только записка. */
  caveOpen() {
    const p = this.profile;
    const m = markPlace(p, 'cave', 'chest');
    const sc = this.world.scenery;
    if (sc.cave) sc.cave.setFound(true);
    if (m.fresh) {
      saveProfile(p);
      this.ui.refreshHud();
      this.audio.coin(4);
    } else this.audio.ui();
    const foot = m.fresh ? `Находка места: сундучок — +${fmtCoins(m.coins)} монет${p.home && p.home.house ? ', сам сундучок — на полку в домике' : ''}.` : '';
    this.ui.openPanel('note', { title: 'Записка в сундучке', lines: [CAVE_NOTE], foot });
  }
  // ───── комнаты и новые места (этап 62): избушка егеря, трюм «Чайки», хижина Ирмы ─────
  /** «Действие» у двери комнаты, у находок внутри и у выхода; в хижине Ирмы — у её находок. */
  placeAct(pl, f) {
    if (f.state !== 'idle' || f.lineOut || pl.track || this.state !== 'world') return null;
    const sc = this.world.scenery;
    const R = pl.room;
    if (R) {
      const d = R.def;
      for (const k of PLACES[d.place].finds) if (R.near(k, pl.x, pl.z)) return this.findAct(d.place, k);
      if (R.near('exit', pl.x, pl.z)) return { text: d.id === 'hold' ? 'ПОДНЯТЬСЯ ИЗ ТРЮМА' : 'ВЫЙТИ ИЗ ИЗБУШКИ', short: 'ВЫЙТИ', run: () => this.roomGo(R, false) };
      return null;
    }
    for (const Q of sc.rooms || []) {
      const o = this.roomDoor(Q);
      if (o && Math.hypot(pl.x - o.x, pl.z - o.z) < 1.7 && Math.abs(pl.y - o.y) < 1.2) return { text: Q.def.id === 'hold' ? 'ЗАТОНУВШИЙ КОРАБЛЬ — СПУСТИТЬСЯ В ТРЮМ' : 'ИЗБУШКА ЕГЕРЯ — ВОЙТИ', short: 'ВОЙТИ', run: () => this.roomGo(Q, true) };
    }
    // банка — на полке над очагом: до неё тянутся через очаг
    if (HUT && HUT_SPOTS) for (const k of PLACES.hut.finds) if (Math.hypot(pl.x - HUT_SPOTS[k].x, pl.z - HUT_SPOTS[k].z) < (k === 'jar' ? 1.25 : 0.95) && pl.y > HUT.floor - 0.4) return this.findAct('hut', k);
    return null;
  }
  /** Снаружи у комнаты: где стоят, чтобы войти (у избушки — перед дверью, у трюма — на плоту у трапа). */
  roomDoor(R) {
    if (R.def.id === 'hold') return WRECK_RAFT ? { x: WRECK_RAFT.lx, z: WRECK_RAFT.lz, y: WRECK_RAFT.y } : null;
    const o = R.outAt();
    return { x: o.x, z: o.z, y: standY(o.x, o.z) };
  }
  /** Подпись «действия» у находки: прочитать, открыть, ударить; уже найденное — перечитать. */
  findAct(place, k) {
    const o = (this.profile.places && this.profile.places[place]) || {};
    const T = {
      diary: 'ДНЕВНИК ЕГЕРЯ — ПРОЧИТАТЬ',
      box: o.box ? 'КОРОБКА С БЛЁСНАМИ — ПОСМОТРЕТЬ' : 'КОРОБКА С БЛЁСНАМИ — ОТКРЫТЬ',
      book: 'ТЕТРАДЬ ИРМЫ — ПРОЧИТАТЬ',
      jar: o.jar ? 'БАНКА С ЖЕМЧУГОМ — ПОСМОТРЕТЬ' : 'БАНКА С ЖЕМЧУГОМ — ВЗЯТЬ',
      bell: 'СУДОВОЙ КОЛОКОЛ — УДАРИТЬ',
      captain: o.captain ? 'СУНДУК КАПИТАНА — ПЕРЕЧИТАТЬ ЗАПИСКУ' : 'СУНДУК КАПИТАНА — ОТКРЫТЬ'
    };
    return { text: T[k], short: k === 'bell' ? 'УДАРИТЬ' : 'СМОТРЕТЬ', run: () => this.placeFind(place, k) };
  }
  /** Находка: в первый раз — отметка (и монеты, если есть), записка — всегда. */
  placeFind(place, k) {
    const p = this.profile;
    const m = markPlace(p, place, k);
    if (m.fresh) {
      saveProfile(p);
      this.ui.refreshHud();
    }
    if (k === 'bell') {
      this.audio.bell();
      this.audio.tone(392, 2.2, 'sine', 0.12, null, 0.05);
      this.audio.tone(587, 1.6, 'sine', 0.06, null, 0.05);
    } else if (m.coins) this.audio.coin(4);
    else this.audio.ui();
    const N = {
      diary: [DIARY_TITLE, DIARY_TEXT],
      box: ['Коробка с блёснами', [BOX_TEXT]],
      book: [BOOK_TITLE, BOOK_TEXT],
      jar: ['Банка с жемчугом', [JAR_TEXT]],
      bell: ['Колокол «Чайки»', [BELL_TEXT]],
      captain: ['Записка в сундуке капитана', [CAPTAIN_NOTE]]
    }[k];
    const shelf = (k === 'captain' || k === 'chest') && p.home && p.home.house;
    const foot = m.fresh ? `Находка места: ${FIND_NAMES[k]}${m.coins ? ` — +${fmtCoins(m.coins)} монет` : ''}${shelf ? ', сам сундук — на полку в домике' : ''}.` : '';
    this.ui.openPanel('note', { title: N[0], lines: N[1], fresh: m.fresh, foot });
  }
  /**
   * Войти в комнату (on) или выйти. Игрок делает пару шагов к двери (к трапу), экран темнеет — и он уже внутри
   * (снаружи): комната видна только ему, оболочку дома он, пока внутри, не видит.
   */
  roomGo(R, on) {
    const pl = this.player;
    if (pl.track) return;
    pl.sit = false;
    const ss = (a, b, t) => {
      const k = Math.max(0, Math.min(1, (t - a) / (b - a)));
      return k * k * (3 - 2 * k);
    };
    this.audio.creak();
    const d = R.def;
    let to;
    const W = WRECK_RAFT;
    if (on && d.id === 'hold') to = [[W.fx, pl.y + 0.2, W.fz], [W.fx, W.ty - 0.1, W.fz], [W.hx, W.ty, W.hz]]; // по верёвочному трапу на борт
    else if (on) {
      const [x, z] = R.world(d.door[0], d.d / 2 + 0.25);
      to = [x, pl.y, z];
    } else {
      const [x, z] = R.world(d.door[0], d.door[1]);
      to = [x, pl.y + (d.id === 'hold' ? 1.4 : 0), z];
    }
    pl.follow([[pl.x, pl.y, pl.z], ...(Array.isArray(to[0]) ? to : [to])], {
      speed: on && d.id === 'hold' ? 1.1 : 1.5,
      pitch: on && d.id === 'hold' ? 0.35 : null,
      run: (t) => this.lhVeil(ss(0.3, 0.95, t)),
      done: () => {
        R.show(on, ENV);
        pl.room = on ? R : null;
        let at;
        if (on) at = R.enterAt();
        else if (d.id === 'hold') at = { x: WRECK_RAFT.sx, z: WRECK_RAFT.sz, yaw: WRECK_RAFT.syaw };
        else at = R.outAt();
        pl.place(at.x, at.z, at.yaw);
        pl.pitch = -0.05;
        if (on) {
          const m = markPlace(this.profile, d.place, 'at');
          if (m.fresh) {
            saveProfile(this.profile);
            this.ui.toast(d.id === 'hold' ? 'Трюм «Чайки»: под ногами вода, у дальней переборки — сундук капитана' : 'Избушка егеря: на столе — дневник, на полке — коробка с блёснами', 'gold', 5200);
          }
          this.story.ev({ t: 'place', id: d.place });
        }
        this.lhVeil(1);
        requestAnimationFrame(() => this.lhVeil(0, true));
      }
    });
  }
  /** Выйти из комнаты сразу (выход из мира, смена локации): без затемнения. */
  roomStop() {
    const pl = this.player;
    if (!pl.room) return;
    const R = pl.room;
    R.show(false, ENV);
    pl.room = null;
    if (R.def.id === 'hold' && WRECK_RAFT) pl.place(WRECK_RAFT.sx, WRECK_RAFT.sz, WRECK_RAFT.syaw);
    else {
      const o = R.outAt();
      pl.place(o.x, o.z, o.yaw);
    }
  }
  /** Вахтенный журнал на галерее: открыть записи; в первый раз — находка места. */
  lhLog() {
    const id = this.lhPlace();
    const m = markPlace(this.profile, id, 'log');
    if (m.fresh) saveProfile(this.profile);
    this.audio.ui();
    if (id === 'lhb') return this.ui.openPanel('note', { title: LOG_B_TITLE, lines: LOG_B_TEXT, fresh: m.fresh, foot: m.fresh ? 'Находка места: журнал маяка. Последняя запись ведёт на Сосновое озеро — в избушку егеря.' : '' });
    this.ui.openPanel('note', { title: LOG_TITLE, lines: LOG_TEXT, fresh: m.fresh, foot: m.fresh ? 'Находка места: вахтенный журнал. Последняя запись ведёт в Водопадную чашу.' : '' });
  }
  /** Деньги ушли — сохранить, обновить всё, что их показывает. */
  homeSpent(text) {
    saveProfile(this.profile);
    this.ui.refreshHud();
    this.audio.coin(3);
    this.ui.toast(text, 'gold', 3600);
    this.houseTick();
    if (this.ui.panel === 'home') this.ui.renderHome();
  }
  buyHouse() {
    const r = buyHouse(this.profile);
    if (!r.ok) {
      this.audio.error();
      return this.ui.toast(r.error, 'bad', 2600);
    }
    this.homeSpent('Домик ваш! Он на западных мостках — в конце дорожки от лавки');
  }
  buyAqua() {
    const r = buyAqua(this.profile);
    if (!r.ok) {
      this.audio.error();
      return this.ui.toast(r.error, 'bad', 2600);
    }
    this.homeSpent('Аквариум стоит на тумбе. Принесите мелочь в садке и пустите её туда');
  }
  tankAdd(i) {
    if (!this.inHouseNow()) return this.ui.toast('Рыбку пускают дома, у аквариума', '', 2400);
    const r = tankAdd(this.profile, i);
    if (!r.ok) return this.ui.toast(r.error, 'bad', 2600);
    saveProfile(this.profile);
    this.audio.splash(0.2, 0.6);
    this.ui.toast(`${FISH_BY_ID[r.sp].name} — в аквариуме`, 'good', 2400);
    this.ui.refreshHud();
    this.houseTick();
    if (this.ui.panel === 'home') this.ui.renderHome();
  }
  tankRelease(i) {
    const r = tankRelease(this.profile, i);
    if (!r.ok) return this.ui.toast(r.error, 'bad', 2400);
    saveProfile(this.profile);
    this.audio.splash(0.25, 0.5);
    this.ui.toast(`${FISH_BY_ID[r.sp].name} отпущена в море`, 'good', 2400);
    this.houseTick();
    if (this.ui.panel === 'home') this.ui.renderHome();
  }
  /** Краска, флаг и имя своей лодки. → удалось ли. */
  setBoatLook(look) {
    const r = setBoatLook(this.profile, look);
    if (!r.ok) {
      this.audio.error();
      this.ui.toast(r.error, 'bad', 2600);
      return false;
    }
    this.dressBoat();
    saveProfile(this.profile);
    this.sendCard();
    this.ui.refreshHud();
    this.audio.coin(r.price ? 3 : 1);
    this.ui.toast(r.price ? `Лодка готова: −${fmtCoins(r.price)} монет` : 'Лодка готова', 'good', 2600);
    return true;
  }
  /** Экран эхолота в своей лодке: дно и рыба под ней, раз в шестую долю секунды. */
  sonarStep(dt) {
    const b = this.boat;
    const on = !!(b && b.vis && this.ownBoat() && this.fishing.kit && this.fishing.kit.sonar && (b.active || b.rented));
    const scr = b && b.vis ? b.vis.setSonar(on) : null;
    if (!scr || !on) return;
    if ((this.sonarT = (this.sonarT || 0) - dt) > 0) return;
    this.sonarT = 1 / 6;
    const g = b.vis.group.position;
    let school = 0;
    for (const c of this.world.scenery.schools.centers) school = Math.max(school, 1 - Math.hypot(c.x - g.x, c.z - g.z) / 14);
    scr.push(-groundH(g.x, g.z), Math.max(0, school));
  }

  // ───── вечер на базе (этап 50в): дартс, гитара у костра, домино, гонка между буями, общее плавание ─────
  /** Каждый кадр: огонь в жаровне, полёт дротиков, автоигра гитары, гонка, ход жителя в домино. */
  eveningStep(dt) {
    const pl = this.player;
    // кто-то играет у костра (свой или друг недавно брал аккорд) — огонь горит и днём
    const now = performance.now() / 1000;
    const play = this.guitarOn || (this.strumAt && now - this.strumAt < 4);
    this.evening.update(dt, this.world.night, play);
    if (this.dartsOn) {
      // отошёл от черты — игра кончилась
      if (!nearOche(pl.x, pl.z) || this.boat.active || this.ride) this.endDarts(true);
      else this.dartShake = Math.max(0, (this.dartShake || 0) * Math.exp(-dt * 3) + Math.hypot(this.input.lookDX, this.input.lookDY) * 0.004 + (pl.speed || 0) * 0.08 * dt);
    }
    if (this.guitarOn) {
      if (!pl.sit || Math.hypot(pl.x - FIRE.x, pl.z - FIRE.z) > 3.2) this.endGuitar();
      else this.songStep(dt);
    }
    if (this.race) this.raceStep(dt);
    if (this.dom && this.dom.vs === 'bot' && !this.dom.g.over && this.dom.g.turn !== this.dom.me) {
      this.dom.wait = (this.dom.wait || 0) - dt;
      if (this.dom.wait <= 0) {
        this.dom.wait = 0.75;
        const r = domBot(this.dom.g, 1 - this.dom.me);
        if (r) this.domAfter(1 - this.dom.me, r.op);
      }
    }
  }

  // ── дартс ──
  startDarts() {
    const pl = this.player;
    this.dartsOn = true;
    this.dartN = 0;
    this.dartSum = 0;
    this.dartLast = [];
    this.dartShake = 0;
    this.evening.clearDarts('me');
    this.ev('darts', { op: 'start' });
    // лицом к мишени
    pl.yaw = Math.atan2(-(DART.x - pl.x), -(DART.z - pl.z));
    pl.pitch = Math.atan2(DECK_Y + DART.y - (pl.y + 1.6), Math.hypot(DART.x - pl.x, DART.z - pl.z));
    this.ui.toast(`Дартс: ${DARTS_GAME} дротиков, наводите прицел и жмите «${this.ui.key('primary')}». Чем спокойнее рука — тем точнее`, '', 4200);
    this.ui.dartsHud({ n: 0, sum: 0, last: [] });
  }
  throwDart() {
    if (!this.dartsOn || this.dartFly) return;
    const cam = this.camera;
    const dir = cam.getWorldDirection(new THREE.Vector3());
    const wz = DART.z;
    if (dir.z <= 0.05) return this.ui.toast('Мишень — на стене лавки, перед вами', '', 1800);
    const t = (wz - cam.position.z) / dir.z;
    const hit = cam.position.clone().addScaledVector(dir, t);
    // разброс: спокойная рука — около двух сантиметров
    const sd = dartSpread(this.dartShake);
    const gauss = () => Math.sqrt(-2 * Math.log(Math.random() + 1e-9)) * Math.cos(Math.PI * 2 * Math.random());
    const bx = DART.x - hit.x + gauss() * sd;
    const byy = hit.y - (DECK_Y + DART.y) + gauss() * sd - 0.01;
    const sc = dartScore(bx, byy);
    const from = cam.position.clone().addScaledVector(dir, 0.4).add(new THREE.Vector3(0, -0.12, 0));
    this.dartFly = true;
    this.audio.tone(320, 0.05, 'triangle', 0.05);
    this.evening.throwDart('me', from, bx, byy, () => {
      this.dartFly = false;
      this.onDartHit(sc);
    });
    // u, v — точка на мишени (не x, z: те у событий значат место в мире — для всплеска)
    this.ev('dart', { u: +bx.toFixed(4), v: +byy.toFixed(4) });
  }
  onDartHit(sc) {
    this.dartN++;
    this.dartSum += sc.pts;
    this.dartLast.push(dartText(sc));
    if (this.dartLast.length > DARTS_PER_TURN) this.dartLast = this.dartLast.slice(-1);
    // глухой стук в пробку; промах — звонко о стену
    if (sc.ring === 'miss' || sc.ring === 'out') this.audio.burst(0.08, 'bandpass', 2400, 1800, 0.12, 3);
    else this.audio.burst(0.06, 'lowpass', 900, 300, 0.3, 1);
    if (sc.pts >= 50 || sc.mult === 3) this.audio.jingle();
    this.ui.dartsHud({ n: this.dartN, sum: this.dartSum, last: this.dartLast, hit: dartText(sc) });
    if (this.dartN >= DARTS_GAME) this.endDarts(false);
  }
  endDarts(quit) {
    if (!this.dartsOn) return;
    this.dartsOn = false;
    this.ui.dartsHud(null);
    if (quit && this.dartN < DARTS_GAME) return;
    const p = this.profile;
    const best = p.stats.darts || 0;
    if (this.dartSum > best) p.stats.darts = this.dartSum;
    saveProfile(p);
    this.ev('darts', { op: 'end', sum: this.dartSum });
    this.ui.toast(`Дартс: ${this.dartSum} очков за ${DARTS_GAME} дротиков${this.dartSum > best ? ' — ваш рекорд!' : ` (рекорд — ${best})`}`, this.dartSum > best ? 'gold' : 'good', 4200);
    this.ui.feed(`<b>${esc(p.name || 'Вы')}</b>: дартс — <b class="y">${this.dartSum}</b>`);
  }

  // ── гитара у костра ──
  /** У костра и у кухни круги «подойти» заходят друг на друга: берём то, на что смотрим (±60°), иначе — что ближе. */
  kitchenFirst(pl) {
    const fx = -Math.sin(pl.yaw);
    const fz = -Math.cos(pl.yaw);
    const score = (x, z) => {
      const dx = x - pl.x;
      const dz = z - pl.z;
      const d = Math.hypot(dx, dz) || 1e-6;
      return d - ((dx * fx + dz * fz) / d > 0.5 ? 3 : 0);
    };
    return Math.min(score(KITCHEN.grill[0], KITCHEN.grill[1]), score(KITCHEN.smoke[0], KITCHEN.smoke[1])) < score(FIRE.x, FIRE.z);
  }
  startGuitar() {
    const pl = this.player;
    if (!pl.sit) pl.toggleSit();
    this.guitarOn = true;
    this.song = null;
    pl.yaw = Math.atan2(-(FIRE.x - pl.x), -(FIRE.z - pl.z));
    pl.pitch = -0.25;
    this.ui.guitarHud({ chords: CHORDS.map((c) => c.name), songs: SONGS.map((x) => x.name), song: null });
  }
  endGuitar() {
    if (!this.guitarOn) return;
    this.guitarOn = false;
    this.song = null;
    this.ui.guitarHud(null);
    if (this.player.sit) this.player.toggleSit();
  }
  /** Клавиши гитары: 1–8 — аккорды, 9 — песня сама (ещё раз — следующая, потом тишина). */
  guitarKeys(i) {
    for (let k = 0; k < CHORDS.length; k++) {
      if (!i.hit('Digit' + (k + 1))) continue;
      this.song = null;
      this.playChord(k, i.keys.has('ShiftLeft') || i.keys.has('ShiftRight'));
      this.ui.guitarHud({ chords: CHORDS.map((c) => c.name), songs: SONGS.map((x) => x.name), song: null, on: k });
    }
    if (i.hit('Digit9')) {
      const n = this.song ? this.song.i + 1 : 0;
      this.song = n < SONGS.length ? { i: n, t: 0, step: -1 } : null;
      this.ui.guitarHud({ chords: CHORDS.map((c) => c.name), songs: SONGS.map((x) => x.name), song: this.song ? this.song.i : null });
      if (this.song) this.ui.toast(`Играем: «${SONGS[this.song.i].name}» (9 — дальше)`, '', 2200);
    }
  }
  playChord(k, up = false) {
    const pl = this.player;
    strum(this.audio, k, up, this.audio.at(pl.x, pl.y + 0.9, pl.z, { ref: 3 }) || null, 0.55);
    this.strumAt = performance.now() / 1000;
    this.ev('strum', { c: k, u: up ? 1 : 0 });
  }
  /** Песня сама: аккорд на такт, бой по восьмым. */
  songStep(dt) {
    const s = this.song;
    if (!s) return;
    const S = SONGS[s.i];
    s.t += dt;
    const eighth = 60 / S.bpm / 2;
    const step = Math.floor(s.t / eighth);
    if (step === s.step) return;
    s.step = step;
    const bar = Math.floor(step / 8) % S.bars.length;
    const dirn = S.pattern[step % 8];
    if (!dirn) return;
    this.playChord(S.bars[bar], dirn < 0);
    if (step % 8 === 0) this.ui.guitarHud({ chords: CHORDS.map((c) => c.name), songs: SONGS.map((x) => x.name), song: s.i, on: S.bars[bar] });
  }

  // ── домино ──
  /** Соперник за столом: житель локации (по заказам — тот, кто первый в списке) или друг рядом. */
  domFoes() {
    const bot = (ORDER_FROM[LOC_ID] || ORDER_FROM.bay || ['Сосед'])[0];
    const out = [{ id: 0, name: bot, bot: true }];
    if (!this.solo)
      for (const p of this.players.values())
        if (p.mode === 'world' && p.st && Math.hypot(p.st[S.X] - TABLE.x, p.st[S.Z] - TABLE.z) < 4) out.push({ id: p.id, name: p.card.name });
    return out;
  }
  /** Начать партию: с жителем — сразу; с другом — позвать (он садится, когда примет). */
  domStart(foeId) {
    const seed = (Math.random() * 2 ** 31) >>> 0;
    if (!foeId) {
      this.dom = { g: newDomino(seed), me: 0, vs: 'bot', foe: this.domFoes()[0].name, wait: 1 };
      this.ui.renderDomino();
      return;
    }
    const f = this.players.get(foeId);
    if (!f) return this.ui.toast('Друг отошёл', '', 2000);
    this.domInvite = { to: foeId, seed };
    this.ev('dom', { op: 'invite', to: foeId, seed });
    this.ui.toast(`Зовём ${f.card.name} в домино…`, '', 2600);
  }
  domAccept() {
    const inv = this.domAsk;
    if (!inv) return;
    this.domAsk = null;
    const f = this.players.get(inv.from);
    if (!f) return this.ui.toast('Друг уже ушёл', '', 2000);
    this.dom = { g: newDomino(inv.seed), me: 1, vs: 'friend', foeId: inv.from, foe: f.card.name };
    this.ev('dom', { op: 'go', to: inv.from, seed: inv.seed });
    this.ui.openPanel('domino');
  }
  /** Свой ход: кость t к концу end ('L' или 'R'). */
  domMove(t, end) {
    const D = this.dom;
    if (!D) return;
    const r = domPlay(D.g, D.me, t, end);
    if (!r.ok) {
      this.audio.error();
      return this.ui.toast(r.error, 'bad', 1800);
    }
    if (D.vs === 'friend') this.ev('dom', { op: 'play', to: D.foeId, t, end });
    this.domAfter(D.me, 'play');
  }
  domDraw() {
    const D = this.dom;
    if (!D) return;
    const r = domDraw(D.g, D.me);
    if (!r.ok) return this.ui.toast(r.error, '', 1800);
    if (D.vs === 'friend') this.ev('dom', { op: 'draw', to: D.foeId });
    this.domAfter(D.me, 'draw');
  }
  domPass() {
    const D = this.dom;
    if (!D) return;
    const r = domPass(D.g, D.me);
    if (!r.ok) return this.ui.toast(r.error, '', 1800);
    if (D.vs === 'friend') this.ev('dom', { op: 'pass', to: D.foeId });
    this.domAfter(D.me, 'pass');
  }
  /** После любого хода: стук кости, конец партии — итог. */
  domAfter(who, op) {
    const D = this.dom;
    if (op === 'play') this.audio.burst(0.05, 'lowpass', 1800, 600, 0.22, 1);
    if (D.g.over && !D.done) {
      D.done = true;
      const o = D.g.over;
      const win = o.winner === D.me;
      const p = this.profile;
      if (win) p.stats.domino = (p.stats.domino || 0) + 1;
      saveProfile(p);
      const why = o.why === 'fish' ? '«Рыба» — ходить некому' : win ? 'Все кости выложены' : `${D.foe} выложил все кости`;
      this.ui.toast(o.winner < 0 ? `Домино: ничья. ${why}` : win ? `Домино: победа! ${why}, +${o.pts} очков` : `Домино: проигрыш. ${why}`, win ? 'gold' : '', 4200);
      if (win) this.audio.jingle();
    }
    if (this.ui.panel === 'domino') this.ui.renderDomino();
  }

  // ───── этап 63: истории на воде ─────
  /** Каждый кадр: яхты регаты, салют, искры ночи свечения; в мире — бутылка, налёт птицы, буксир, старт регаты. */
  happenFrame(dt, T, cam) {
    const inW = this.state === 'world';
    this.reg = this.regatta.update(dt, inW ? T : -1e9, this.fx.time, cam);
    this.fiesta.update(dt, cam, this.world.night);
    this.glowFx.update(inW ? this.world.water.uniforms.uGlow.value : 0, cam);
    if (!inW) {
      if (this.meets.bottle) this.meets.bottle.visible = false;
      return;
    }
    this.meets.update(dt, T, this.fx.time, cam);
    if (this.meets.thiefStep(dt, cam) === 'grab') this.thiefGrab();
    this.towFrame(dt);
    this.hookFrame();
    this.regattaFrame(dt, T);
  }
  // ── ночь свечения ──
  /** Ночь свечения сейчас или скоро (shared/events.js: glowAt) — для мира (glowK), сообщений и радио. */
  glowNow(T = this.nowSec()) {
    return T > 0 ? glowAt(this.seed, LOC_ID, T, LOC.start ?? 8, LOC.dayShare) : null;
  }
  // ── регата ──
  /** Ворота регаты: laps кругов через буйки и финиш у старта. */
  regattaGates() {
    const c = this.regatta.courseNow();
    const plan = this.regatta.plan;
    if (!c || !plan) return null;
    const marks = c.filter((q) => !q.finish);
    const out = [];
    for (let l = 0; l < plan.laps; l++) for (const m of marks) out.push({ ...m, lap: l + 1 });
    out.push({ ...c[c.length - 1], lap: plan.laps });
    return out;
  }
  /** Кадр регаты: перед стартом — отсчёт тому, кто в своей лодке у старта; выстрел — в регату. */
  regattaFrame(dt, T) {
    const r = this.reg;
    const b = this.boat;
    if (!r || this.race || !b.active || !this.regatta.plan) {
      if (this.regHud) {
        this.regHud = false;
        if (!this.race) this.ui.raceHud(null);
      }
      return;
    }
    const st = this.regatta.plan.start;
    const d = Math.hypot(b.x - st.x, b.z - st.z);
    if (r.soon && r.at - T < 75 && d < 160) {
      this.regHud = true;
      const left = Math.ceil(r.at - T);
      if (left !== this.regCd && left <= 3) this.audio.tone(left ? 660 : 990, 0.18, 'square', 0.08);
      this.regCd = left;
      this.ui.raceHud({ title: 'РЕГАТА', count: left, sub: d < 60 ? 'вы у старта — с выстрелом в регате!' : `к старту — ${Math.round(d)} м, к выстрелу будьте у линии`, next: st, x: b.x, z: b.z, yaw: b.yaw, i: 0, n: 2 });
    } else if (this.regHud) {
      this.regHud = false;
      this.ui.raceHud(null);
    }
  }
  /** Выстрел на старте регаты: кто в своей лодке у линии — в регате. */
  regattaGun(r) {
    const cam = this.camera.position;
    const st = this.regatta.plan.start;
    const d = Math.hypot(cam.x - st.x, cam.z - st.z);
    const k = Math.max(0, 1 - d / 700);
    if (k > 0.02) {
      this.audio.burst(1.3, 'lowpass', 1200, 50, 0.7 * k, 0.8, d / 340);
      this.audio.tone(70, 0.6, 'sine', 0.3 * k, 36, d / 340);
    }
    const b = this.boat;
    if (b.active && !this.race && Math.hypot(b.x - st.x, b.z - st.z) < 60) {
      const c = this.regattaGates();
      if (!c) return;
      this.regHud = false;
      this.race = { c, i: 0, at: r.at, t: 0, done: false, results: [], cd: 0, go: true, regatta: true, day: r.day, pi: 0 };
      this.ui.toast(`Регата! ${this.regatta.plan.laps} ${this.regatta.plan.laps === 1 ? 'круг' : 'круга'} через буйки — финиш у старта. Обгоняйте яхты!`, 'gold', 4200);
      this.ev('race', { op: 'reg', at: r.at });
    } else if (d < 260) {
      this.ui.feed('Выстрел — <b>регата</b> стартовала: яхты пошли к первому буйку');
      // на берегу рядом — кадр «кино»: яхты срываются со старта (если «кино» включено и руки свободны)
      const f = this.fishing;
      if (d < 150 && this.cine && !this.cut && !this.photo && !b.active && !this.ride && !this.ui.panel && !this.ui.chatOpen && (f.state === 'idle' || f.state === 'wait')) {
        this.cut = { kind: 'reg', t: 0, dur: 4.6 };
        this.selfShow(true); // руки с удочкой прячем — в кадре свой герой на берегу
        document.body.classList.add('cinema');
        this.ui.cine('Регата', 'старт!', this.input.touch.on ? 'Коснитесь экрана — назад' : 'Любая клавиша — назад');
        this.cutBind();
      }
    }
  }
  /** Яхта финишировала (place — среди яхт). Победитель — в ленту тем, кто рядом и не в гонке. */
  regattaBoatFin(d, place, t) {
    if (place !== 1 || this.state !== 'world') return;
    const st = this.regatta.plan.start;
    const cam = this.camera.position;
    if (Math.hypot(cam.x - st.x, cam.z - st.z) < 300 && this.audio.horn) this.audio.horn();
    if (!(this.race && this.race.regatta)) this.ui.feed(`Регата: первой финишировала яхта «<b>${esc(d.name)}</b>» — ${raceTime(t)}`);
    this.regWinner = { name: d.name, t, at: this.nowSec() };
  }
  /** Где идёт игрок в регате: отметка пути и место среди яхт сейчас. */
  regattaPlace(R) {
    const plan = this.regatta.plan;
    if (!plan) return 0;
    const P = plan.path;
    const b = this.boat;
    // ближайшая точка пути — недалеко вперёд от прошлой (путь петляет: ищем в окне)
    let best = R.pi;
    let bd = Infinity;
    for (let i = Math.max(0, R.pi - 4); i < Math.min(P.length, R.pi + 40); i++) {
      const dd = Math.hypot(P[i].x - b.x, P[i].z - b.z);
      if (dd < bd) {
        bd = dd;
        best = i;
      }
    }
    if (bd < 30) R.pi = best;
    const sMe = P.acc[R.pi];
    let place = 1;
    for (let i = 0; i < plan.boats.length; i++) if (Math.min(plan.L, regattaS(plan.boats[i], R.t)) > sMe) place++;
    return place;
  }
  // ── встречи ──
  /** Корма лодки игрока id (своя — «me» или свой id; друга — из его состояния) — для троса буксира. */
  towPos(id) {
    const mine = !id || (this.me && id === this.me.id) || id === 'me';
    if (mine) {
      const b = this.boat;
      if (!b.active) return null;
      const half = (b.vis && b.vis.spec && b.vis.spec.half) || 2.2;
      return { x: b.x + Math.sin(b.yaw) * half, z: b.z + Math.cos(b.yaw) * half, v: Math.abs(b.v || 0) };
    }
    const p = this.players.get(id);
    if (!p || !p.st || p.mode !== 'world' || !(p.st[16] >= 1)) return null;
    const y = p.st[15];
    return { x: p.st[S.X] + Math.sin(y) * 2.1, z: p.st[S.Z] + Math.cos(y) * 2.1, v: Math.abs(p.st[5] || 0) };
  }
  /** Буксир: трос, ход тише, дотянули до дома — спасибо и монеты. */
  towFrame(dt) {
    const meId = this.me ? this.me.id : 'me';
    const f = this.locals.towedBy(meId);
    const b = this.boat;
    b.towK = f ? 0.55 : 1;
    let rope = null;
    for (const fi of this.locals.fishers) {
      if (fi.tow.state !== 'towed') continue;
      const q = this.towPos(fi.tow.by);
      if (!q) continue;
      // нос лодки рыбака — к буксиру
      const y = fi.byaw;
      const bow = new THREE.Vector3(fi.cx - Math.sin(y) * 1.9, 0.45 + waveH(fi.cx, fi.cz, this.fx.time), fi.cz - Math.cos(y) * 1.9);
      const stern = new THREE.Vector3(q.x, 0.55 + waveH(q.x, q.z, this.fx.time), q.z);
      rope = [stern, bow];
      break;
    }
    this.meets.ropeAt(rope ? rope[0] : null, rope ? rope[1] : null);
    if (!f) return;
    if (!b.active) {
      // вышли из лодки — трос отдали: рыбак стоит, где бросили
      f.tow.state = 'stuck';
      f.tow.by = null;
      this.ev('meet', { op: 'drop', id: f.def.id, x: +f.tow.x.toFixed(1), z: +f.tow.z.toFixed(1) });
      this.ui.toast(`${f.def.name}: «Эх, бросили на полпути…»`, '', 3000);
      return;
    }
    const d = f.def;
    if (Math.hypot(f.cx - d.home[0], f.cz - d.home[1]) < 14) {
      // дома: рыбак благодарит, игроку — монеты
      f.tow.state = 'done';
      f.tow.by = null;
      const p = this.profile;
      p.coins += TOW_COINS;
      p.meets = p.meets && typeof p.meets === 'object' ? p.meets : {};
      p.meets.tows = (p.meets.tows || 0) + 1;
      saveProfile(p);
      this.ui.refreshHud();
      f.talk(TOW_LINES.thanks[p.meets.tows % TOW_LINES.thanks.length], 5);
      this.audio.coin(5);
      this.audio.jingle();
      this.ui.toast(`${d.name} дома — спасибо за буксир! +${fmtCoins(TOW_COINS)} монет`, 'gold', 4600);
      this.ui.feed(`<b>${esc(p.name || 'Вы')}</b> дотянул(а) до дома лодку жителя — <b>${esc(d.name)}</b> со сломанным веслом`);
      this.ev('meet', { op: 'towed', id: d.id });
    }
  }
  /** Взять рыбака на буксир (своя лодка рядом с ним). */
  towTake(f) {
    const meId = this.me ? this.me.id : 'me';
    if (this.locals.towedBy(meId)) return;
    f.tow.state = 'towed';
    f.tow.by = meId;
    f.talk(TOW_LINES.hooked[Math.floor(Math.random() * TOW_LINES.hooked.length)], 4);
    this.audio.creak();
    this.ui.toast(`Трос заведён: тяните ${f.def.name.split(' ').pop()} к его дому — отмечен на карте. На буксире лодка идёт тише`, 'gold', 5200);
    this.ev('meet', { op: 'tow', id: f.def.id });
  }
  /** Отдать трос (передумали тянуть). */
  towDrop() {
    const meId = this.me ? this.me.id : 'me';
    const f = this.locals.towedBy(meId);
    if (!f) return;
    f.tow.state = 'stuck';
    f.tow.by = null;
    this.ev('meet', { op: 'drop', id: f.def.id, x: +f.tow.x.toFixed(1), z: +f.tow.z.toFixed(1) });
    this.ui.toast('Трос отдан', '', 2000);
  }
  /** Что можно сделать с бутылкой или с рыбаком на воде рядом (клавиша E): действие или null. */
  meetAct(pl, f) {
    const b = this.boat;
    const bp = this.meets.bP;
    if (bp && !this.meets.hooked && f.state === 'idle') {
      const d = b.active ? Math.hypot(b.x - bp.x, b.z - bp.z) : Math.hypot(pl.x - bp.x, pl.z - bp.z);
      if (d < (b.active ? 3.6 : 2.6)) return { text: b.active ? 'БУТЫЛКА В ВОДЕ — ВЫЛОВИТЬ' : 'БУТЫЛКА У МОСТКОВ — ДОСТАТЬ', short: 'БУТЫЛКА', run: () => this.bottleTake() };
    }
    if (b.active) {
      const meId = this.me ? this.me.id : 'me';
      if (this.locals.towedBy(meId)) return null; // трос отдают из меню действия ниже (у причала) — здесь не мешаем
      const s = this.locals.stuckNear(b.x, b.z, 11);
      if (s) return { text: `ВЗЯТЬ НА БУКСИР — ${s.def.name.toUpperCase()}`, short: 'БУКСИР', run: () => this.towTake(s) };
    }
    return null;
  }
  /** Бутылку достали рукой или из лодки: карта — сразу. */
  bottleTake() {
    const bp = this.meets.bP;
    if (!bp) return;
    this.audio.splash(0.35, 0.5);
    this.bottleGot(bp.day);
    this.mapOpen(true);
  }
  /** Бутылка наша: у всех пропадает, на полку в домике, карта — в профиль. */
  bottleGot(day, count = true) {
    const p = this.profile;
    p.meets = p.meets && typeof p.meets === 'object' ? p.meets : {};
    p.meets.bottle = `${LOC_ID}:${day}:${this.seed}`;
    const x = treasureOf(this.seed, LOC_ID, day, treasurePick(spotAt));
    if (x) p.meets.map = { loc: LOC_ID, x: x.x, z: x.z, day };
    if (count && p.home) recordFind(p, 'bottle'); // на крючке её посчитает сам улов (recordCatch)
    saveProfile(p);
    this.meets.takeBottle(day);
    this.ev('meet', { op: 'bottle', day });
  }
  /** Карта из бутылки: картинка — кусок мини-карты под старину, крест — где клад. */
  mapOpen(fresh) {
    const m = this.profile.meets && this.profile.meets.map;
    if (!m) return;
    const here = m.loc === LOC_ID;
    const img = here ? this.mapImage(m) : null;
    this.ui.openPanel('note', {
      title: 'Карта из бутылки',
      img,
      lines: [
        'Клочок старой карты в бутылке, залитой сургучом. На обороте — криво, наспех: «Тут я уронил свой сундучок. Достанешь — твой».',
        here ? 'Крест на воде: доплывите туда (на мини-карте он красный, в лодке туда ведёт маршрут) и забросьте рядом — сундучок клюнет.' : `Крест — на другой воде: ${locOf(m.loc).name}.`
      ],
      fresh,
      foot: fresh ? `Находка: бутылка с картой${this.profile.home && this.profile.home.house ? ' — сама бутылка встанет на полку в домике' : ''}. В сундучке — ${fmtCoins(TREASURE_COINS)} монет.` : ''
    });
  }
  /** Картинка карты: мини-карта вокруг креста и причала, под старину. */
  mapImage(m) {
    const base = this.ui.mapBase;
    if (!base) return null;
    const c = document.createElement('canvas');
    c.width = 480;
    c.height = 300;
    const g = c.getContext('2d');
    const V = MAP_VIEW;
    const X = (x) => ((x - V.x0) / (V.x1 - V.x0)) * base.width;
    const Z = (z) => ((z - V.z0) / (V.z1 - V.z0)) * base.height;
    // кадр: причал и крест внутри, с полями
    const h0 = MOORINGS[0];
    // не шире самой мини-карты: за её краем картинки нет
    const x0 = Math.max(0, Math.min(X(h0.x), X(m.x)) - 40);
    const x1 = Math.min(base.width, Math.max(X(h0.x), X(m.x)) + 40);
    const z0 = Math.max(0, Math.min(Z(h0.z), Z(m.z)) - 40);
    const z1 = Math.min(base.height, Math.max(Z(h0.z), Z(m.z)) + 40);
    const k = Math.min(c.width / (x1 - x0), c.height / (z1 - z0));
    const ox = (c.width - (x1 - x0) * k) / 2;
    const oz = (c.height - (z1 - z0) * k) / 2;
    g.fillStyle = '#e9d9b0';
    g.fillRect(0, 0, c.width, c.height);
    g.filter = 'sepia(1) saturate(0.7) contrast(0.95) brightness(1.05)';
    g.drawImage(base, x0, z0, x1 - x0, z1 - z0, ox, oz, (x1 - x0) * k, (z1 - z0) * k);
    g.filter = 'none';
    const P = (x, z) => [ox + (X(x) - x0) * k, oz + (Z(z) - z0) * k];
    // пунктир от причала к кресту
    const [ax, az] = P(h0.x, h0.z);
    const [bx, bz] = P(m.x, m.z);
    g.setLineDash([7, 7]);
    g.strokeStyle = 'rgba(120,40,20,.85)';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(ax, az);
    g.quadraticCurveTo((ax + bx) / 2 + (bz - az) * 0.2, (az + bz) / 2 - (bx - ax) * 0.2, bx, bz);
    g.stroke();
    g.setLineDash([]);
    // крест
    g.strokeStyle = '#a3180f';
    g.lineWidth = 6;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(bx - 13, bz - 13);
    g.lineTo(bx + 13, bz + 13);
    g.moveTo(bx + 13, bz - 13);
    g.lineTo(bx - 13, bz + 13);
    g.stroke();
    // якорь у причала и роза ветров
    g.fillStyle = '#5a3a1a';
    g.font = 'bold 22px serif';
    g.textAlign = 'center';
    g.fillText('⚓', ax, az + 8);
    g.font = 'bold 18px serif';
    g.fillText('С', c.width - 34, 34);
    g.strokeStyle = '#5a3a1a';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(c.width - 34, 40);
    g.lineTo(c.width - 34, 70);
    g.stroke();
    // старая бумага: потемневшие края
    const gr = g.createRadialGradient(c.width / 2, c.height / 2, c.height * 0.35, c.width / 2, c.height / 2, c.width * 0.62);
    gr.addColorStop(0, 'rgba(90,55,20,0)');
    gr.addColorStop(1, 'rgba(90,55,20,.55)');
    g.fillStyle = gr;
    g.fillRect(0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.85);
  }
  /** Поплавок у бутылки — она цепляется; у креста с картой — клюёт сундучок. Сорвалось — всё на месте. */
  hookFrame() {
    const f = this.fishing;
    const M = this.meets;
    const ro = f.rollOnce;
    if (M.hooked && (!ro || !ro.map) && f.state !== 'fight' && f.state !== 'landed') M.hooked = false;
    if (ro && (ro.map || ro.treasure) && (f.state === 'idle' || f.state === 'charge')) {
      f.rollOnce = null; // смотали — сорвалось
      M.hooked = false;
    }
    if (f.state !== 'wait' || f.rollOnce) return;
    const bp = M.bP;
    if (bp && Math.hypot(f.bx - bp.x, f.bz - bp.z) < 2.4) {
      f.rollOnce = { sp: 'bottle', junk: true, w: 0.6, len: 0, trophy: false, map: true, day: bp.day };
      f.biteLeft = Math.min(f.biteLeft, 0.5);
      if (f.nibbles) f.nibbles.length = 0;
      M.hooked = true;
      return;
    }
    const m = this.profile.meets && this.profile.meets.map;
    if (m && m.loc === LOC_ID && Math.hypot(f.bx - m.x, f.bz - m.z) < 6) {
      f.rollOnce = { sp: 'chest', junk: true, w: 5.5, len: 0, trophy: false, treasure: true };
      f.biteLeft = Math.min(f.biteLeft, 1.6);
      if (f.nibbles) f.nibbles.length = 0;
    }
  }
  /** Отметки этапа 63 на мини-карте: крест клада, бутылка у причала, рыбак со сломанным веслом, его дом. */
  mapMarks() {
    const out = [];
    const p = this.profile;
    const m = p.meets && p.meets.map;
    if (m && m.loc === LOC_ID) out.push({ x: m.x, z: m.z, kind: 'x' });
    const bp = this.meets.bP;
    if (bp && bp.at) out.push({ x: bp.x, z: bp.z, kind: 'bottle' });
    for (const f of this.locals.fishers) {
      if (f.tow.state === 'stuck' && f.show) out.push({ x: f.cx, z: f.cz, kind: 'help' });
      else if (f.tow.state === 'towed' && f.tow.by === (this.me ? this.me.id : 'me')) out.push({ x: f.def.home[0], z: f.def.home[1], kind: 'home' });
    }
    return out;
  }
  /** Сундучок по карте на берегу: монеты — сразу, карта больше не нужна (сам сундучок — в садок, его можно продать). */
  treasureFound() {
    const p = this.profile;
    const m = p.meets && p.meets.map;
    if (!m) return;
    p.coins += TREASURE_COINS;
    p.meets.map = null;
    p.meets.treasures = (p.meets.treasures || 0) + 1;
    saveProfile(p);
    this.ui.refreshHud();
    this.audio.coin(6);
    this.audio.jingle();
    this.ui.toast(`Клад по карте! В сундучке — ${fmtCoins(TREASURE_COINS)} монет, а сам сундучок можно продать`, 'gold', 5600);
    this.ui.feed(`<b>${esc(p.name || 'Вы')}</b> нашёл клад по карте из бутылки!`);
  }
  /** Салют после турнира: над водой метрах в шестидесяти перед причалом; кто победил — в ленту. */
  fiestaStart(res, mine) {
    const m = MOORINGS[0];
    let at = null;
    for (const k of [70, 55, 40, 28]) {
      const q = raceStart(m, k);
      if (canSailBase(q.x, q.z)) {
        at = q;
        break;
      }
    }
    if (!at) at = raceStart(m, 30);
    const solo = res.solo;
    this.fiesta.start(at.x, at.z, solo ? 22 + 6 * (res.medal || 0) : 44, solo ? 0.55 + 0.15 * (res.medal || 0) : 1);
    const win = res.table && res.table[0];
    const who = win ? (win.id === this.me.id ? this.profile.name || 'вы' : (this.players.get(win.id) || { card: { name: '' } }).card.name) : '';
    this.ui.feed(solo ? `Салют над причалом — в честь вашей медали!` : `Праздник на причале: салют в честь победителя турнира${who ? ` — <b>${esc(who)}</b>` : ''}!`);
    this.fiestaAt = { at: this.nowSec(), who };
  }
  /** Птица схватила рыбу из рук: улов — ей (опыт за рыбу остаётся). */
  thiefGrab() {
    const f = this.fishing;
    if (f.state !== 'landed') return;
    this.stolen = true;
    f.finish('gulls');
  }
  /** Улов в руках: может, на него нацелится пеликан (чайка). Раз в игровые сутки, только мелкая рыба, с берега. */
  thiefTry(c) {
    if (!THIEF || this.boat.active || this.ride || c.junk || c.trophy || this.cut || this.meets.thief) return;
    const fish = FISH_BY_ID[c.sp];
    if (!fish || fish.rar > 1 || c.w > 2.5) return;
    const p = this.profile;
    const T = this.nowSec();
    const key = `${LOC_ID}:${Math.floor(T / 1800)}`;
    p.meets = p.meets && typeof p.meets === 'object' ? p.meets : {};
    // в проверках без отрисовки — только когда проверка сама просит (thiefK): иначе налёт мешал бы другим проверкам улова
    if (p.meets.thief === key || Math.random() > (this.thiefK ?? (this.noRender ? 0 : 0.22))) return;
    if (!this.meets.startThief(c.sp, this.camera)) return;
    p.meets.thief = key;
    saveProfile(p);
    this.ui.toast(`${THIEF === 'gull' ? 'Чайка нацелилась' : 'Пеликан нацелился'} на ваш улов! Скорее в садок — ${this.ui.key('use')}`, 'bad', 2600);
  }

  // ── гонка на лодках ──
  /** Круг гонки этой локации (одинаковый у всех). */
  raceCourseNow() {
    return (this._course ||= raceCourse(raceStart(MOORINGS[0]), BUOYS, canSail));
  }
  /** Позвать гонку: все, кто ведёт свою лодку, едут через 6 секунд от старта у домашнего причала. */
  raceCall() {
    const c = this.raceCourseNow();
    if (!c) return this.ui.toast('Здесь гонке негде пройти', 'bad', 2400);
    if (!this.boat.active) return this.ui.toast('Гонка — на своей лодке: сядьте в неё у причала', '', 2600);
    if (this.race) return this.ui.toast('Гонка уже идёт', '', 2000);
    const at = this.nowSec() + 6;
    this.ev('race', { op: 'go', at });
    this.raceJoin(at, true);
  }
  raceJoin(at, mine) {
    const c = this.raceCourseNow();
    if (!c || !this.boat.active) {
      if (!mine) this.ui.feed('Гонка на лодках у буёв: чтобы участвовать, нужно быть в своей лодке');
      return;
    }
    this.race = { c, i: 0, at, t: 0, done: false, results: [], cd: 4 };
    this.ui.toast('Гонка между буями! Старт — перед причалом, круг через буйки и обратно', 'gold', 3600);
  }
  raceStep(dt) {
    const R = this.race;
    const now = this.nowSec();
    const b = this.boat;
    if (!b.active) {
      this.ui.raceHud(null);
      this.race = null;
      return this.ui.toast('Гонка: сошли с дистанции', '', 2400);
    }
    if (now < R.at) {
      const left = Math.ceil(R.at - now);
      if (left !== R.cd) {
        R.cd = left;
        if (left <= 3) this.audio.tone(left ? 660 : 990, 0.18, 'square', 0.08);
      }
      this.ui.raceHud({ count: left, next: R.c[0], x: b.x, z: b.z, yaw: b.yaw, i: 0, n: R.c.length });
      return;
    }
    if (!R.go) {
      R.go = true;
      this.audio.tone(990, 0.35, 'square', 0.1);
    }
    R.t = now - R.at;
    const cp = R.c[R.i];
    if (Math.hypot(b.x - cp.x, b.z - cp.z) < cp.r) {
      R.i++;
      this.audio.tone(1240, 0.12, 'triangle', 0.08);
      if (R.i >= R.c.length) return this.raceFinish();
    }
    if (R.regatta) {
      // регата: круги через те же буйки, место среди яхт — по тому, кто дальше прошёл
      const plan = this.regatta.plan;
      const nx = R.c[R.i];
      const marks = R.c.length - 1;
      const per = plan ? marks / plan.laps : marks;
      this.ui.raceHud({ title: 'РЕГАТА', t: R.t, next: nx, x: b.x, z: b.z, yaw: b.yaw, i: R.i, n: R.c.length, finish: !!nx.finish, lap: nx.lap, laps: plan ? plan.laps : 1, mark: (R.i % per) + 1, marks: per, place: this.regattaPlace(R), of: (plan ? plan.boats.length : 4) + 1 });
      if (!plan || R.t > plan.end + 90) {
        this.race = null;
        this.ui.raceHud(null);
        this.ui.toast('Регата: яхты давно на финише — заплыв не засчитан', '', 2800);
      }
      return;
    }
    this.ui.raceHud({ t: R.t, next: R.c[R.i], x: b.x, z: b.z, yaw: b.yaw, i: R.i, n: R.c.length, finish: !!R.c[R.i].finish });
    if (R.t > 600) {
      this.race = null;
      this.ui.raceHud(null);
      this.ui.toast('Гонка: время вышло', '', 2400);
    }
  }
  raceFinish() {
    const R = this.race;
    this.race = null;
    this.ui.raceHud(null);
    const p = this.profile;
    if (R.regatta) return this.regattaFinish(R);
    const rb = (p.stats.raceBest && typeof p.stats.raceBest === 'object' ? p.stats.raceBest : (p.stats.raceBest = {}));
    const best = rb[LOC_ID];
    if (!best || R.t < best) rb[LOC_ID] = +R.t.toFixed(1);
    saveProfile(p);
    this.audio.jingle();
    this.ev('race', { op: 'fin', t: +R.t.toFixed(1) });
    this.ui.toast(`Финиш! ${raceTime(R.t)}${!best || R.t < best ? ' — рекорд этой локации' : ` (рекорд — ${raceTime(best)})`}`, 'gold', 4200);
    this.ui.feed(`<b>${esc(p.name || 'Вы')}</b> — гонка у буёв: <b class="y">${raceTime(R.t)}</b>`);
  }

  /** Финиш регаты: место среди яхт (кто пришёл раньше), приз за первые три — раз в регату. */
  regattaFinish(R) {
    const p = this.profile;
    const plan = this.regatta.plan;
    const place = plan ? 1 + plan.boats.filter((b) => b.fin < R.t).length : 1;
    const of = (plan ? plan.boats.length : 4) + 1;
    p.meets = p.meets && typeof p.meets === 'object' ? p.meets : {};
    const key = `${LOC_ID}:${R.day}:${this.seed}`;
    const prize = place <= REGATTA_PRIZE.length && p.meets.reg !== key ? REGATTA_PRIZE[place - 1] : 0;
    if (prize) {
      p.coins += prize;
      p.meets.reg = key;
    }
    p.meets.regs = (p.meets.regs || 0) + 1;
    if (place === 1) p.meets.regWins = (p.meets.regWins || 0) + 1;
    saveProfile(p);
    this.ui.refreshHud();
    this.audio.jingle();
    if (prize) this.audio.coin(4);
    if (place === 1) this.audio.level();
    const first = plan ? [...plan.boats].sort((a, b) => a.fin - b.fin)[0] : null;
    this.ui.toast(
      `Финиш регаты: ${place === 1 ? 'вы первые!' : `${place}-е место из ${of}`} · ${raceTime(R.t)}${prize ? ` · +${fmtCoins(prize)} монет` : ''}${place > 1 && first ? ` (первой — «${first.name}», ${raceTime(first.fin)})` : ''}`,
      place <= 3 ? 'gold' : '',
      5200
    );
    this.ui.feed(`<b>${esc(p.name || 'Вы')}</b> — регата: <b class="y">${place}-е место</b>, ${raceTime(R.t)}`);
    this.ev('race', { op: 'rfin', t: +R.t.toFixed(1), place });
  }

  // ── общее плавание ──
  /** Плыть всей командой на другую локацию (из своей лодки). */
  voyage(loc) {
    if (loc === LOC_ID) return;
    if (!this.boat.active) return this.ui.toast('Плывут на лодке: сядьте в неё у причала', '', 2600);
    if (!this.canOpen(loc)) return this.ui.toast(`${locOf(loc).name} открывается с ${locOf(loc).level}-го уровня`, 'bad', 3000);
    if (this.solo) return this.voyageGo(loc, true);
    this.net.send({ t: 'voyage', loc });
  }
  /** Команда отправилась (решил тот, кто у руля): короткая заставка, потом новая локация — та же комната. */
  voyageGo(loc, mine) {
    if (this.voyaging) return;
    this.voyaging = true;
    this.ui.closePanel();
    this.ui.voyage(locOf(loc).name, mine ? '' : (this.players.get(this.voyageBy) || { card: { name: '' } }).card.name);
    this.audio.horn && this.audio.horn();
    setTimeout(() => this.switchLoc(loc, this.solo ? { a: 'solo', voyage: 1 } : { a: 'join', code: this.code, voyage: 1 }), 2600);
  }

  // ───── покупки ─────
  buy(id) {
    const r = buy(this.profile, id);
    if (!r.ok) {
      this.audio.error();
      return this.ui.toast(r.error, 'bad');
    }
    this.audio.buy();
    this.ui.toast(`Куплено: ${ITEMS[id].name}`, 'good');
    this.vendorAI.bought(id); // продавец в зале радуется покупке
    if (!ITEMS[id].count && !this.solo) this.net.send({ t: 'ev', k: 'buy', d: { id } });
    if (id === 'boat') {
      // лодка у пирса теперь своя: с вымпелом, без платы и без сдачи
      this.dressBoat();
      this.ui.toast('Лодка ваша — ждёт у пирса под вывеской проката. Платить за выходы больше не нужно', 'gold', 5200);
    }
    this.afterGear();
    this.tut.ev('bought');
  }
  equip(id) {
    const r = equip(this.profile, id);
    if (!r.ok) return this.ui.toast(r.error, 'bad');
    this.audio.tick();
    this.afterGear();
  }
  afterGear() {
    saveProfile(this.profile);
    if (this.fishing.state !== 'fight' && this.fishing.state !== 'landed') {
      this.fishing.reelIn(true);
      this.fishing.refreshGear();
    } else this.fishing.pendingGear = true;
    this.sendCard();
    this.ui.refreshHud();
    this.ui.rerender();
    if (this.world.scenery.shop) this.world.scenery.shop.syncTags(this.profile); // ценники лавки: «ЕСТЬ», «ВЫБРАНО»
  }
  sell(index) {
    const m = this.market();
    const r = sell(this.profile, index, m);
    if (!r.ok) return this.ui.toast(r.error, 'bad');
    this.audio.coin(index == null ? 4 : 1);
    this.ui.toast(`+${fmtCoins(r.total)} монет`, 'gold');
    if (!this.solo && r.total >= 50) this.net.send({ t: 'ev', k: 'sold', d: { n: r.n, total: r.total } });
    this.questEv({ t: 'sell', total: r.fair }); // улов под кодами продаётся, но в задания не идёт
    saveProfile(this.profile);
    this.ui.refreshHud();
    this.ui.rerender();
    this.ui.coinsFly(3 + r.n);
    this.tut.ev('sold');
  }
  cycleTackle() {
    const p = this.profile;
    const list = [...BAITS, ...LURES].map((i) => i.id).filter((id) => tackleCount(p, id) > 0);
    const i = list.indexOf(p.equip.tackle);
    const next = list[(i + 1) % list.length];
    if (next === p.equip.tackle) return this.ui.toast('Другой наживки нет — купите на рынке');
    this.equip(next);
    this.ui.toast(`На крючке: ${ITEMS[next].name}`, '', 1400);
  }
  // ───── открытка ─────
  /**
   * Открытка: кадр игры с подписью. С уловом в руках — про улов (вид, вес, отметки), без него — просто вид бухты.
   * Кадр рисуем сами и тут же забираем: у холста WebGL картинка живёт только до конца этого шага.
   */
  postcard() {
    if (this.state !== 'world' || this.ui.panel) return null;
    const f = this.fishing;
    const c = f.state === 'landed' ? f.catch : null;
    const lv = levelInfo(this.profile.xp);
    const jn = c && !c.junk ? this.profile.journal[c.sp] : null;
    const date = new Date();
    const t = cardText({
      c, name: this.profile.name, lvl: lv.lvl, title: lv.title, zone: c && f.spot ? f.spot.zone : '', date,
      isNew: !!c && !c.junk && (!jn || jn.n === 0), record: !!c && !c.junk && !!jn && jn.n > 0 && c.w > jn.best,
      site: /^https?:$/.test(location.protocol) && !/^(localhost|127\.)/.test(location.hostname) ? location.host : '',
      loc: LOC_ID
    });
    // с галереи маяка (этап 57) — «вид с маяка»: подпись своя, а первый такой снимок — находка места
    const fromLh = !c && LH && onGallery(this.player.x, this.player.z) && !this.player.track;
    if (fromLh) {
      t.head = 'Вид с маяка';
      t.when = `${t.when.split(' · ')[0]} · ${PLACES[this.lhPlace()].where}`;
    }
    let cv;
    try {
      this.gfx.render(this.scene, this.camera, this.world.exposure);
      cv = drawCard(document.createElement('canvas'), this.gfx.renderer.domElement, t);
    } catch (e) {
      console.warn('открытка', e);
      return this.ui.toast('Не получилось сделать открытку', 'bad');
    }
    // открытка — в pcard: this.card — это карточка игрока для друзей (card()), её затирать нельзя
    this.pcard = { cv, t, file: cardFile(t, date), url: cv.toDataURL('image/jpeg', 0.9) };
    // открытка ложится и в альбом телефона (этап 50а) — уменьшенной, в базу браузера
    try {
      savePhoto({ url: shrink(cv), head: t.head, when: t.when, at: date.getTime() });
    } catch (e) {
      console.warn('альбом', e);
    }
    this.audio.shutter();
    this.ui.flash('#ffffff');
    this.ui.openPanel('card');
    if (fromLh && markPlace(this.profile, this.lhPlace(), 'photo').fresh) {
      saveProfile(this.profile);
      this.ui.toast('Находка места: снимок с галереи маяка — в альбоме телефона', 'gold', 4200);
    }
    return this.pcard;
  }
  /** Скачать открытку файлом. */
  saveCard() {
    const k = this.pcard;
    if (!k) return;
    k.cv.toBlob((blob) => {
      if (!blob) return this.ui.toast('Не получилось сохранить открытку', 'bad');
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = k.file;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      this.ui.toast(`Открытка скачана: ${k.file}`, 'good', 3200);
    }, 'image/jpeg', 0.9);
  }
  /** Отправить открытку через «Поделиться» устройства (телефон, Safari); где этого нет — скачиваем. */
  async shareCard() {
    const k = this.pcard;
    if (!k) return;
    try {
      const blob = await new Promise((ok) => k.cv.toBlob(ok, 'image/jpeg', 0.9));
      const file = new File([blob], k.file, { type: 'image/jpeg' });
      if (!navigator.canShare || !navigator.canShare({ files: [file] })) return this.saveCard();
      await navigator.share({ files: [file], title: 'Рыбак', text: k.t.sub ? `${k.t.head} — ${k.t.sub}` : k.t.head });
    } catch (e) {
      if (e && e.name !== 'AbortError') this.saveCard();
    }
  }

  /** Сохранение — файлом: перенести на другое устройство или оставить про запас. → { name, text } */
  saveToFile() {
    const p = this.profile;
    const text = exportSave(this.cheats.saveView(p), Date.now());
    const d = new Date();
    const who = String(p.name || '').replace(/[^\p{L}\p{N}_-]+/gu, '') || 'save';
    const name = `rybak-${who}-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.json`;
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    this.ui.toast(`Файл сохранения скачан: ${name}`, 'good', 3600);
    return { name, text };
  }
  /** Выбран файл сохранения: проверяем и спрашиваем, заменить ли нынешний прогресс (кнопка в настройках). */
  async loadFromFile(file) {
    // после загрузки игра открывается заново — в общей комнате это разорвало бы связь с друзьями посреди рыбалки
    if (!this.solo && this.state !== 'title') return this.ui.toast('Загрузить сохранение можно в одиночной игре или с главного экрана', 'bad', 4200);
    let text = '';
    try {
      if (file.size > 2e6) throw new Error('big');
      text = await file.text();
    } catch {
      this.audio.error();
      return this.ui.toast('Файл не читается', 'bad');
    }
    const r = importSave(text);
    if (!r.ok) {
      this.audio.error();
      return this.ui.toast(r.why, 'bad', 4200);
    }
    if (this.fishing.state === 'fight' || this.fishing.state === 'beast' || this.fishing.state === 'landed') return this.ui.toast('Сначала вытащите рыбу', 'bad');
    this.pendingSave = r;
    if (this.ui.panel === 'save') this.ui.renderSave();
  }
  /** Заменить прогресс загруженным сохранением: пишем сразу и открываем игру заново — так всё встаёт на места. */
  applySave() {
    const r = this.pendingSave;
    if (!r) return;
    this.pendingSave = null;
    const look = r.profile.look || this.profile.look;
    saveProfileNow({ ...r.profile, look });
    lockProfile();
    // игрок сам заменил прогресс: на сервер он уйдёт, даже если там опыта больше, — но уже после перезапуска, из нового профиля
    this.cloud.touch({ force: true });
    this.cloud.hold();
    this.ui.toast('Сохранение загружено — открываем игру заново', 'good', 2000);
    if (!this.noReload) setTimeout(() => location.reload(), 700);
  }

  // ───── сохранение на сервере ─────
  /**
   * Принять сохранение с сервера: с другого устройства (само) или по коду (asked — игрок сам попросил).
   * Прогресс заменяется на месте, без перезапуска игры. false — сейчас нельзя: рыба на крючке или в руках.
   */
  cloudApply(save, sum, asked) {
    if (!this.fishing || !this.ui) return false; // игра ещё собирается
    if (this.fishing.state === 'fight' || this.fishing.state === 'beast' || this.fishing.state === 'landed') return false;
    const r = importSave(exportSave(save, 0));
    if (!r.ok) {
      this.ui.toast('Сохранение с сервера не читается — оставляем то, что на этом устройстве', 'bad', 6000);
      return true;
    }
    const p = this.profile;
    const look = r.profile.look && r.profile.look.hero ? r.profile.look : p.look;
    for (const k of Object.keys(p)) delete p[k];
    Object.assign(p, r.profile, { look });
    this.cheats.forgetCoins(); // монеты пришли с сервера — настоящие
    saveProfileNow(p);
    // всё, что в игре выведено из профиля: герой, снасть в руках, лодка, задания, цифры на экране
    this.vm.setLook(fpLook(look));
    this.player.eye = heroEye(look);
    this.fishing.reelIn(true);
    this.fishing.refreshGear();
    if (this.me) this.dressBoat();
    this.sendCard();
    if (this.state !== 'title') {
      this.syncQuests();
      this.ui.questTracker();
      this.rosterChanged();
    }
    this.ui.refreshHud();
    if (this.state === 'title' && !this.ui.panel) this.ui.showTitle();
    else this.ui.rerender();
    this.ui.toast(`${asked ? 'Сохранение загружено' : 'Прогресс обновлён — вы играли на другом устройстве'}: ${r.name || 'Рыбак'}, уровень ${r.lvl}`, 'good', 5200);
    return true;
  }
  cloudChanged() {
    const ui = this.ui;
    if (!ui) return;
    // панель «Сохранение» перерисовываем целиком, только если поменялось её устройство (появился выбор, выключили хранение);
    // иначе правим одни подписи: человек может в эту секунду набирать код или вести ползунок в настройках
    if (ui.panel === 'save' && ui.saveKey !== ui.saveShape()) ui.renderSave();
    else if (ui.panel === 'save' || ui.panel === 'settings') {
      const line = $('#saveLine');
      if (line) line.textContent = ui.saveLine();
      const note = $('#cloudNote');
      if (note && !note.classList.contains('warn')) note.textContent = ui.cloudNote();
    }
    const el = $('#saveNote');
    if (el) el.innerHTML = ui.saveNote();
  }
  cloudNotify(kind) {
    if (kind === 'clash' && this.ui) this.ui.toast('Сохранение на сервере и на этом устройстве разошлись. Откройте «Настройки → Сохранение и перенос» и выберите, какое оставить', 'bad', 9000);
  }
  /** Настройки → «Загрузить по коду»: смотрим, что лежит под кодом, и спрашиваем, заменить ли нынешний прогресс. */
  async cloudLookup(text) {
    if (this.fishing.state === 'fight' || this.fishing.state === 'beast' || this.fishing.state === 'landed') return this.ui.toast('Сначала вытащите рыбу', 'bad');
    this.pendingCode = null;
    const r = await this.cloud.lookup(text);
    if (!r.ok) {
      this.audio.error();
      const why = { BAD_CODE: 'В коде сохранения 16 букв и цифр — проверьте, всё ли набрано', SAME: 'Это код этого же устройства — прогресс уже здесь', NO_SAVE: 'Под таким кодом сохранения нет. Проверьте код', SLOW_DOWN: 'Слишком много попыток — подождите минуту', NO_DB: 'Сервер сейчас не хранит сохранения' }[r.why] || 'Сервер не отвечает — попробуйте чуть позже';
      return this.ui.toast(why, 'bad', 4600);
    }
    this.pendingCode = r;
    if (this.ui.panel === 'save') this.ui.renderSave();
  }
  cloudAdopt() {
    const r = this.pendingCode;
    if (!r) return;
    this.pendingCode = null;
    if (!this.cloud.adopt(r)) return this.ui.toast('Сейчас загрузить не получится — сначала вытащите рыбу', 'bad', 4200);
    const inp = $('#cloudcode');
    if (inp) inp.value = '';
    if (this.ui.panel === 'save') this.ui.renderSave();
  }
  resetProgress() {
    const name = this.profile.name;
    const look = this.profile.look;
    Object.assign(this.profile, newProfile(), { name, look, seenIntro: true, tut: offTut() }); // игру уже знает — без обучения
    this.syncQuests();
    this.ui.questTracker();
    saveProfile(this.profile);
    this.cloud.touch({ force: true }); // игрок сам стёр прогресс — на сервере он тоже обнуляется
    this.fishing.reelIn(true);
    this.fishing.refreshGear();
    this.sendCard();
    this.ui.refreshHud();
    this.ui.closePanel();
    this.ui.toast('Начинаем с чистого листа', 'good');
  }
  /**
   * Сменить ступень качества без замирания. У ступени свои шейдеры: если просто переключить, они соберутся разом
   * в ближайшем кадре — на Apple M4 это три секунды неподвижной картинки. Поэтому сначала собираем их в фоне,
   * потом переключаем и сразу показываем всё спрятанное (rewarm). then — что сделать вместе с переключением.
   */
  switchTier(tier, then = () => {}) {
    const g = this.gfx;
    this.tierWant = tier;
    if (g.quality === tier) return then();
    if (!this.prepared || this.noRender) {
      // до конца загрузки и в проверках без отрисовки ждать нечего
      g.setQuality(tier);
      return then();
    }
    this.tierBusy = true;
    g.shaders(this.scene, this.camera, tier).then(() => {
      this.tierBusy = false;
      if (this.tierWant !== tier) return; // пока собирали, выбрали другую
      g.setQuality(tier);
      then();
      this.rewarm();
      this.ui.refreshQualityNote(); // подпись в настройках: «сейчас: …»
    });
  }
  /**
   * «Кино» (этап 49): «ультра» плюс сглаживание во времени, размытие в движении и зерно — и 30 кадров в секунду
   * вместо 60 (кадр рисуется через раз, см. frame): вдвое больше времени на кадр.
   */
  setCinema(on) {
    on = !!on && this.setUltra(on);
    this.gfx.setCinema(on);
    return on;
  }
  /** «Ультра» поверх «высокого»: сглаживание ×4 (на Apple — итоговым проходом), тени 4096, отражение в полный размер, дальше видна мелочь. */
  setUltra(on) {
    on = !!on && this.gfx.quality === 'high' && this.gfx.canPost;
    const changed = this.gfx.setUltra(on);
    this.world.shadowRes(on ? 4096 : 2048);
    if (on && changed) {
      // буферы «ультра» заводятся в ближайшем кадре: пока она не отработала первые секунды, держим отметку (ULTRA_TRY)
      ultraMark(true);
      this.ultraTry = { n: 0, t: performance.now() };
    } else if (!on) {
      ultraMark(false);
      this.ultraTry = null;
    }
    return on;
  }
  /**
   * Видеокарта сбросила картинку: кончилась память, перезапустился драйвер или видеопроцесс браузера. Чаще всего
   * браузер возвращает её сам за секунду-другую, и three.js заново отдаёт видеокарте всё нужное — тогда игра просто
   * идёт дальше (contextBack). Не вернул за три секунды — просим обновить страницу. Случилось на «ультра» — значит,
   * она видеокарте не по силам: запоминаем «высокую», на ней пойдут и продолжение, и следующая загрузка.
   */
  contextLost() {
    if (this.lostCtx) return;
    this.lostCtx = true;
    this.gfx.lost = true; // пока картинки нет, кадры не рисуем
    if (!this.leaving && !document.hidden && this.gfx.ultra && (settings.quality === 'ultra' || settings.quality === 'cinema')) {
      settings.quality = 'high';
      saveSettings();
      ultraMark(false);
      this.ultraDown = true;
    }
    this.lostWatch();
  }
  /** Картинка не вернулась за три секунды — говорим игроку. В фоновой вкладке не считаем: её браузер разгружает сам. */
  lostWatch() {
    clearTimeout(this.lostT);
    if (!this.lostCtx || this.leaving || document.hidden || !this.ui) return;
    this.lostT = setTimeout(() => {
      if (!this.lostCtx || this.leaving || document.hidden) return;
      this.ui.sticky(this.ultraDown ? '«Ультра» оказалась видеокарте не по силам. Обновите страницу — включится «Высокая».' : 'Видеокарта сбросила картинку. Обновите страницу.', 'Обновить', () => location.reload());
    }, 3000);
  }
  /** Картинка вернулась: рисуем дальше. После «ультра» — уже на «высокой». */
  contextBack() {
    if (!this.lostCtx) return;
    this.lostCtx = false;
    clearTimeout(this.lostT);
    this.gfx.lost = false;
    this.gfx.reflOk = false; // отражение в воде снимаем заново
    if (this.ui) this.ui.unstick();
    if (this.ultraDown) {
      this.ultraDown = false;
      this.setUltra(false);
      if (this.ui) {
        this.ui.toast('«Ультра» оказалась видеокарте не по силам — включена «Высокая»', 'bad', 7000);
        if (this.ui.panel === 'settings') this.ui.renderSettings();
      }
    }
  }
  applySettings() {
    // крупные подсказки и свои клавиши (этап 59)
    document.body.classList.toggle('big', !!settings.bigHints);
    loadBindings(settings.keys);
    this.camera.fov = settings.fov;
    this.camera.updateProjectionMatrix();
    this.audio.applyVolume();
    const auto = settings.quality === 'auto';
    if (!this.params.get('q')) {
      if (!auto) {
        const full = this.auto || settings.drs === false; // выбрали качество сами — разрешение полное
        const cinema = settings.quality === 'cinema'; // «Кино» — это «ультра» с добавками (setCinema)
        const ultra = cinema || settings.quality === 'ultra'; // «ультра» — это «высокое» с добавками (setUltra)
        this.switchTier(ultra ? 'high' : settings.quality, () => {
          this.gfx.setGlow(false); // свечение на «среднем» — только по замеру, на «авто»
          this.setUltra(ultra);
          this.setCinema(cinema);
          // запас точек «высокого» — как намерено для этой видеокарты (сам игрок числа точек не выбирает)
          const m = settings.autoQ;
          this.gfx.setSharp(!!(m && m.sharp && m.v === CALIB_V && m.gpu === this.perf.gpu));
          if (full) {
            this.gfx.setScale(1);
            this.gfx.resetRefl(); // и отражения в воде — какие положены ступени, а не убавленные автоподбором
          }
        });
      } else if (!this.auto && !this.booting) {
        // вернулись на «авто»: берём то, что подобрано для этой видеокарты
        const a = settings.autoQ;
        this.setUltra(false);
        if (a && a.gpu === this.perf.gpu && QUALITIES.includes(a.tier)) {
          this.switchTier(a.tier, () => {
            this.gfx.setGlow(!!a.glow);
            this.gfx.setSharp(!!a.sharp && a.v === CALIB_V);
            this.gfx.setScale(a.scale || 1);
            if (a.refl != null && a.v === CALIB_V) this.gfx.setRefl(+a.refl);
          });
        }
      }
    }
    this.auto = auto;
    this.tuner = this.freshTuner();
    if (this.perfOn !== !!settings.fps) this.togglePerf(!!settings.fps);
    this.ui.hintKey = '';
  }

  // ───── события рыбалки ─────
  ev(k, d) {
    this.replayRec.event(performance.now() / 1000, k, d); // повтор улова (replay.js)
    if (!this.solo) this.net.send({ t: 'ev', k, d });
  }
  /** Своё состояние — как его видят друзья (proto.js, S): для сети и для записи повтора. */
  myState() {
    const n = this.fishing.net(this.netOut || (this.netOut = {}));
    const pl = this.player;
    const boat = this.boat;
    const flags = n.flags | (pl.sit ? FLAG.sit : 0) | (pl.dangle && pl.sit ? FLAG.dangle : 0) | (this.ownBoat() ? FLAG.own : 0);
    const rd = this.ride;
    return [pl.x, pl.y + pl.jump, pl.z, pl.yaw, pl.pitch, boat.active ? boat.v : pl.speed, n.fs, n.bx, n.by, n.bz, n.t, flags, n.k, this.input.steer, 0, boat.yaw, boat.net, rd ? rd.id : 0, rd ? rd.seatI : 0];
  }
  /** Удар молнии: вспышка и разряд сейчас, гром — когда дойдёт звук; близкий — встряхивает геймпад. */
  strike(b) {
    this.world.strike(b, this.camera.position);
    this.audio.thunder(b.dist);
    this.lastBolt = b;
    if (b.dist < 600) setTimeout(() => this.rumble(220, 0.5), (b.dist / 340) * 1000);
  }
  rumble(ms, strong) {
    const gp = navigator.getGamepads ? [...navigator.getGamepads()].find((g) => g && g.vibrationActuator) : null;
    if (gp) gp.vibrationActuator.playEffect('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: strong * 0.6 }).catch(() => {});
    else if (navigator.vibrate && this.input.touch.on) navigator.vibrate(ms);
  }
  /**
   * Пока поплавок на воде — подгружаем модели тех, кто здесь может клюнуть (от частых к редким), и хлама.
   * Кто именно клюнул, решается при подсечке; к этому времени модель и её текстуры уже у видеокарты,
   * и вываживание начинается без рывка. По две за раз: загрузка не должна мешать игре.
   */
  preloadCatch() {
    const f = this.fishing;
    if (!f.spot) return;
    const all = speciesWeights(f.spot, this.profile.equip.tackle, this.hours, LOC_ID, f.kit).sort((a, b) => b.w - a.w);
    // берём тех, на кого приходится девять поклёвок из десяти (на телефоне — не больше пяти видов: памяти мало);
    // редкий гость подгрузится при подсечке, как раньше, — шейдеры для него уже собраны
    const total = all.reduce((s, e) => s + e.w, 0);
    const fish = [];
    let acc = 0;
    for (const e of all) {
      if (fish.length >= (isTouch() ? 5 : 12) || acc >= total * 0.92) break;
      fish.push(e);
      acc += e.w;
    }
    this.preIds = [...fish.map((e) => 'fish-' + e.f.id), ...JUNK.map((j) => 'junk-' + j.id)].filter((id) => modelInfo(id));
    const q = (this.preQ = this.preIds.filter((id) => !modelReady(id)));
    const next = () => {
      if (this.preQ === q && q.length) loadModel(q.shift()).then(next, next);
    };
    next();
    next();
  }
  onFish(type, d) {
    const ui = this.ui;
    const a = this.audio;
    const p = this.profile;
    this.tut.fish(type, d); // первая рыбалка: заброс, поклёвка, бой, улов — шаги обучения
    switch (type) {
      case 'toast': return ui.toast(d);
      case 'troll':
        // троллинг (этап 54): приманка пошла за корму
        this.preloadCatch();
        return ui.toast('Троллинг: малый ход 2–6 м/с над глубиной. Ищите птиц над водой — там косяк', '', 4200);
      case 'strike':
        // удар на троллинге: катушка визжит, рыба уже на крючке; друзья слышат визг из нашей лодки
        a.strike();
        this.rumble(350, 0.8);
        ui.toast(this.ride ? 'Удар! Держите рыбу — рулевой подвернёт за ней' : 'Удар! Катушка визжит — сбавьте ход и держите рыбу', 'gold', 3200);
        return this.ev('strike', { x: +d.x.toFixed(1), z: +d.z.toFixed(1) });
      case 'cast':
        a.cast();
        return this.ev('cast', { x: +d.x.toFixed(1), z: +d.z.toFixed(1) });
      case 'land':
        a.plop();
        this.fauna.scare(d.x, d.z, 2.4);
        this.preloadCatch();
        if (d.short) ui.toast('Недолёт: держите кнопку дольше — до белой риски', '', 2200);
        else if (d.big) ui.toast(d.big > 0.6 ? 'Крупная тень заметила наживку!' : 'Рыба рядом заметила наживку', 'good', 2200);
        else if (d.spooked) ui.toast('Плюхнули прямо на рыбу — она ушла. Бросайте чуть в стороне', '', 2800);
        else if (d.hot) ui.toast('Прямо в косяк!', 'good', 1600);
        return this.ev('land', { x: +d.x.toFixed(1), z: +d.z.toFixed(1) });
      case 'stalk':
        return ui.toast('Хищник пошёл за блесной!', 'good', 1800);
      case 'nibble':
        this.fauna.nibble();
        return a.nibble();
      case 'early':
        return ui.toast('Рано! Ждите, пока поплавок нырнёт', '', 1500);
      case 'bite':
        a.bite();
        this.rumble(250, 1);
        ui.alert('КЛЮЁТ!', `${ui.key('primary')} ПОДСЕКАЙ`);
        return this.ev('bite', { x: +this.fishing.bx.toFixed(1), z: +this.fishing.bz.toFixed(1) });
      case 'missed':
        ui.alert(null);
        a.fail();
        ui.toast(d.switched ? 'Сорвалась. Наживка кончилась — на крючке хлеб' : 'Не успели — рыба ушла с наживкой', 'bad', 2000);
        ui.refreshHud();
        return saveProfile(p);
      case 'bait':
        ui.refreshHud();
        if (d.switched) ui.toast('Это была последняя наживка — дальше на хлеб', '', 2600);
        return;
      case 'hook': {
        this.fauna.baitTaken();
        ui.alert(null);
        this.hookText = d.legend ? 'ЛЕГЕНДА НА КРЮЧКЕ!' : d.giant ? 'ГИГАНТ НА КРЮЧКЕ!' : 'НА КРЮЧКЕ!';
        ui.banner(this.hookText);
        // гиганта в подсак не взять: без багра его вываживают до самого конца
        if (d.giant) ui.toast(this.fishing.kit.gaff ? 'Гигант! У борта он соберётся с силами — с 90 % пути берите багром.' : 'Гигант! В подсак он не влезет, а багра нет — вываживайте до конца.', '', 4200);
        // гигант и легенда: свой бой — с записанной музыкой боя, тяжёлыми всплесками и стоном удилища
        this.bigFight = !!(d.giant || d.legend);
        a.bigFight = this.bigFight;
        if (this.bigFight) a.one('big_splash', { vol: 0.55, rate: 0.96 + Math.random() * 0.08 });
        a.hook();
        this.rumble(120, 0.6);
        this.stopTime(0.07, 0.04);
        this.player.shake = Math.max(this.player.shake, 0.5);
        const c = this.fishing.catch;
        return this.ev('hook', { sp: c.sp, len: c.len });
      }
      case 'warn': return a.warn();
      case 'run':
        this.fauna.scare(this.fishing.bx, this.fishing.bz, 3);
        a.thrash(0.6);
        // гигант уходит в рывок: вода расходится у самой поверхности
        if (this.bigFight && Math.random() < 0.6) a.one('surge', { vol: 0.45, rate: 0.94 + Math.random() * 0.1, delay: 0.1 });
        return this.rumble(180, 0.8);
      case 'jump':
        this.fauna.scare(d.x, d.z, 3.5);
        a.splash(1);
        a.leap();
        if (this.bigFight) a.one('tail_slap', { vol: 0.6, rate: 0.93 + Math.random() * 0.1, delay: 0.35 });
        return this.ev('jump', { x: +d.x.toFixed(1), z: +d.z.toFixed(1) });
      case 'rage':
        // легенда собралась с силами: это видно, слышно и чувствуется в руке
        this.fauna.scare(d.x, d.z, 6);
        this.fightBanner(d.left ? 'ВТОРОЕ ДЫХАНИЕ!' : 'ПОСЛЕДНИЙ РЫВОК!', 1500);
        ui.flash('#f04438');
        a.rage();
        a.one('big_splash', { vol: 0.6, rate: 0.9 });
        a.one('tail_slap', { vol: 0.55, rate: 0.92, delay: 0.5 });
        this.rumble(420, 1);
        this.stopTime(0.12, 0.2);
        this.player.shake = Math.max(this.player.shake, 1);
        return this.ev('jump', { x: +d.x.toFixed(1), z: +d.z.toFixed(1) });
      case 'stuck':
        a.stuck();
        return this.rumble(90, 0.5);
      case 'unstuck':
        a.unstuck();
        return this.rumble(120, 0.6);
      case 'wrap':
        this.fightBanner('ЛЕСКА ЗА КАМНЯМИ!', 1300);
        a.wrap();
        this.player.shake = Math.max(this.player.shake, 0.7);
        return this.rumble(220, 1);
      case 'beastHooked':
        ui.banner('НА КРЮЧКЕ — ВМЕСТЕ!');
        a.splash && a.splash(1);
        return;
      case 'beastLost':
        this.net.send({ t: 'beast', a: 'snap' });
        ui.toast(d.why === 'snap' ? 'Леска лопнула! Забросьте рядом с существом снова — успеете подцепиться' : 'Леска ослабла и соскочила — забросьте рядом снова', 'bad');
        return;
      case 'lost': {
        ui.banner(d.why === 'snap' ? 'ОБРЫВ!' : 'СОШЛА!', 'red', 1600);
        a.strain(-1);
        this.bigFight = a.bigFight = false;
        if (d.why === 'snap') a.snap();
        else a.fail();
        this.player.shake = 1;
        const f = FISH_BY_ID[d.sp];
        const big = f && d.w > 2 ? ` Похоже, это была ${f.rar >= 3 ? 'настоящая громадина' : 'крупная рыба'}.` : '';
        // почему порвалась: обычная красная зона, свеча на тугой леске или камни
        const why = d.air ? 'в свече леску надо отпускать — рыба в воздухе рвёт тугую' : d.wrapped ? 'рыба завела её за камни — уводите против рывка' : 'держали в красной зоне';
        ui.toast(d.why === 'snap' ? `Леска лопнула: ${why}.${d.lostLure ? ' Приманка потеряна.' : ''}${big}` : `Рыба сошла: леска провисла.${big}`, 'bad', 4200);
        ui.refreshHud();
        saveProfile(p);
        return this.ev('lost', { why: d.why });
      }
      case 'caught': {
        const c = d.c;
        const f = FISH_BY_ID[c.sp];
        ui.banner(null);
        a.strain(-1);
        // легенда или гигант — аккорд легенды; трофей редкой рыбы — фанфары; иначе — короткий сигнал в тон музыке
        const big = this.bigFight;
        this.bigFight = a.bigFight = false;
        if (!((f && (f.rar >= 4 || big) && a.sting('legend')) || (f && c.trophy && f.rar >= 2 && a.sting('trophy')))) a.catch(f ? f.rar : 0);
        if (f) a.landed(this.fishing.kit.net && !f.giant);
        ui.catchCard(d);
        this.rumble(300, 0.5);
        this.stopTime(0.26, 0.45);
        this.lookUp = settings.follow !== false ? 1.1 : 0; // взгляд после вываживания смотрел в воду у ног — поднимаем к улову
        // трофей, легенда или гигант — через секунду, когда рыба уже в руках, кадр со стороны (startShot; если «кино» включено)
        if (f && (c.trophy || f.rar >= 4 || f.giant)) this.shotIn = 1.15;
        {
          // чем реже рыба, тем заметнее момент: встряска камеры и цветная вспышка
          const rar = f ? f.rar : c.sp === 'chest' ? 4 : 0;
          this.player.shake = Math.max(this.player.shake, 0.35 + rar * 0.28);
          if (rar >= 2) ui.flash(RARITY[rar].color);
        }
        this.tourCatch(c);
        this.locals.onCatch(this.player.x, this.player.z, c, this.nowSec()); // дед ахает на трофей, чайки слетаются
        if (c.help) ui.toast(`${c.help} подсачил вашу рыбу — спасибо другу!`, 'good', 3200);
        this.noteBest(this.profile.name || 'Вы', c);
        // этап 63: бутылка с картой (зацепили поплавком) и клад по карте; мелкую рыбу с берега может присмотреть пеликан
        if (c.map) {
          this.bottleGot(c.day | 0, false);
          ui.toast('Бутылка — а в ней карта с крестом!', 'gold', 3600);
        } else if (c.treasure) this.treasureFound();
        else this.thiefTry(c);
        // улов под кодами друзья видят с отметкой, а сервер не берёт его в турнир
        return this.ev('catch', { sp: c.sp, w: c.w, len: c.len, trophy: c.trophy, by: c.help ? this.helperId : undefined, cheat: c.cheat ? 1 : undefined });
      }
      case 'kept': {
        ui.catchCard(null);
        const c = d.c;
        const f = FISH_BY_ID[c.sp];
        // налёт птицы (этап 63): успели убрать — она отворачивает; не успели — рыба у неё (finish('gulls'))
        const stolen = this.stolen;
        this.stolen = false;
        if (stolen) {
          ui.toast(`${THIEF === 'gull' ? 'Чайка утащила' : 'Пеликан утащил'} ${f ? f.name.toLowerCase() : 'улов'}! Не зевайте. Опыт +${d.xp}`, 'bad', 3400);
          if (THIEF === 'gull' && a.gullAt) a.gullAt(0.6, 0);
        } else if (this.meets.thief && this.meets.thief.phase === 'come') {
          this.meets.thiefMiss();
          ui.toast(`Успели! ${THIEF === 'gull' ? 'Чайка осталась' : 'Пеликан остался'} ни с чем`, 'good', 2400);
        }
        if (d.forced) ui.toast('Садок полон — рыбу пришлось отпустить. Продайте улов на рынке', 'bad', 3600);
        else if (d.cheat) ui.toast(`${d.gulls ? 'Чайкам' : d.released ? 'Отпущена' : 'В садок'}. Улов под кодом — вне зачёта: без опыта и рекордов`, '', 2600);
        else if (d.gulls && !stolen) ui.toast(`Чайкам! Опыт +${d.xp}`, 'good', 1800);
        else if (d.released) ui.toast(`Отпущена. Опыт +${d.xp}`, 'good', 1800);
        else ui.toast(`В садок. Опыт +${d.xp}`, 'good', 1600);
        if (d.gulls && !stolen) this.feedGulls(c); // этап 56: рыбка летит в воду, чайка пикирует за ней
        else if (d.released) a.splash(0.45);
        else a.keep();
        if (d.cheat) {
          // вне зачёта: ни журнала, ни заданий, ни мастерства (shared/logic.js: recordCatch)
          ui.refreshHud();
          return saveProfile(p);
        }
        if (d.isNew && f) ui.toast(`Новый вид в журнале: ${f.name}`, 'gold', 3200);
        // первая рыба из тихой заводи в пещере за водопадом (этап 57) — находка места
        if (f && CAVE && this.fishing.spot && this.fishing.spot.zone === 'cave' && markPlace(p, 'cave', 'pool').fresh) ui.toast('Находка места: тихая заводь в пещере — здесь чаще берёт редкая рыба чаши', 'gold', 4600);
        // находка: записка в бутылке читается сразу; дома и бутылка, и сундучок встают на полку
        if (c.map) this.mapOpen(true); // этап 63: бутылка с картой — сама карта
        else if (d.find && c.sp === 'bottle') ui.toast(`Записка в бутылке: «${noteOf(d.find)}»${p.home.house ? ' — бутылка встанет на полку в домике' : ''}`, 'gold', 7000);
        else if (d.find && c.sp === 'chest' && p.home.house) ui.toast('Сундучок — на полку в домике (продать его тоже можно)', 'good', 3200);
        if (d.levelUp) {
          a.level();
          ui.toast(`Уровень ${d.levelUp} — ${levelInfo(p.xp).title}!`, 'gold', 4000);
          ui.levelUp(d.levelUp, levelInfo(p.xp).title);
          this.sendCard();
        }
        this.questEv({ t: 'catch', c, zone: d.zone, boat: d.boat, released: d.released && !d.gulls, wx: this.weather.kind });
        this.story.ev({ t: 'catch', c, zone: d.zone, h: this.hours, wx: this.weather.kind });
        this.checkMastery();
        ui.refreshHud();
        return saveProfile(p);
      }
      case 'reelin': return a.reelTicks(5, 0.035);
      default:
    }
  }
  /**
   * Мастерство на локациях: новая звезда (половина видов, все виды, крупный экземпляр каждого) — награда, один раз.
   * Проверяется после каждого улова и при входе: старым игрокам уже заработанные звёзды засчитываются сразу.
   */
  checkMastery() {
    const p = this.profile;
    const got = claimMastery(p);
    if (!got.length) return false;
    for (const m of got) {
      const txt = `Мастерство: ${locOf(m.loc).name} ${'★'.repeat(m.stars)} — награда ${fmtCoins(m.coins)} монет`;
      this.ui.toast(txt, 'gold', 5200);
      if (this.state === 'world') this.ui.feed(`${'★'.repeat(m.stars)} <b>${esc(locOf(m.loc).name)}</b>: новая звезда мастерства, <b class="y">+${fmtCoins(m.coins)}</b> монет`);
    }
    this.audio.coin(3);
    this.audio.jingle();
    this.ui.refreshHud();
    saveProfile(p);
    return true;
  }
  /** Красная плашка посреди вываживания (легенда собралась, леска за камнями); потом возвращается обычная «НА КРЮЧКЕ!». */
  fightBanner(text, ms) {
    this.ui.banner(text, 'red');
    clearTimeout(this.fbT);
    this.fbT = setTimeout(() => {
      if (this.fishing.state === 'fight') this.ui.banner(this.hookText || 'НА КРЮЧКЕ!');
    }, ms);
  }
  /** Остановить или замедлить время игры: sec — на сколько настоящих секунд, k — во сколько раз медленнее (0.05 — почти стоп). */
  stopTime(sec, k) {
    if (this.noRender) return; // в проверках время идёт ровно
    this.hitT = sec;
    this.hitK = k;
  }
  onRemoteEvent(m) {
    const p = this.players.get(m.id);
    if (!p) return;
    const d = m.d || {};
    const name = `<b>${esc(p.card.name)}</b>`;
    p.remote.event(m.k, d, this.state === 'world' || this.state === 'lobby' ? this.fx : null);
    // улов и жест друга привлекают внимание остальных героев
    if ((m.k === 'catch' || m.k === 'emote') && p.st) this.attn = { x: p.st[S.X], z: p.st[S.Z], until: performance.now() / 1000 + (m.k === 'catch' ? 3.5 : 2.5), by: p.id };
    const near = p.st ? Math.hypot(p.st[S.X] - this.player.x, p.st[S.Z] - this.player.z) : 99;
    const vol = clamp(1.1 - near / 40, 0.1, 1);
    if ((m.k === 'land' || m.k === 'jump') && d.x != null) {
      this.fauna.scare(d.x, d.z, 2.6);
      // друг плюхнул снасть рядом с нашей наживкой — выслеженная рыба уходит
      const F = this.fishing;
      if (Math.hypot(d.x - F.bx, d.z - F.bz) < 2.6 && F.spook()) {
        this.fauna.spook();
        this.ui.toast('Рядом плюхнулась чужая снасть — крупная рыба ушла', '', 2600);
      }
    }
    // всплеск — там, где снасть или рыба друга (объёмно); если места нет — у самого друга
    const sx = d.x != null ? d.x : p.st ? p.st[S.X] : null;
    const sz = d.x != null ? d.z : p.st ? p.st[S.Z] : null;
    const at = sx != null && this.state === 'world' ? this.audio.at(sx, 0, sz, { roll: 0 }) : null;
    if (m.k === 'land' || m.k === 'bite') this.audio.splash(0.4, vol, at);
    else if (m.k === 'jump') this.audio.splash(0.9, vol, at);
    else if (m.k === 'catch') {
      const f = FISH_BY_ID[d.sp];
      const j = JUNK_BY_ID[d.sp];
      const nm = f ? f.name : j ? j.name : '?';
      const col = f ? RARITY[f.rar].color : '#cbd5e1';
      const by = Number(d.by) || 0;
      const helper = by === this.me.id ? 'вы' : by && this.players.get(by) ? esc(this.players.get(by).card.name) : '';
      const cheat = !!d.cheat; // поймано под кодами — вне зачёта, и это видно всем
      this.ui.feed(`${name} — <b style="color:${col}">${esc(nm)}</b>, ${fmtW(Number(d.w) || 0)}${d.trophy && !cheat ? ' · трофей!' : ''}${helper ? ` · подсачил${helper === 'вы' ? 'и' : ''} ${helper}` : ''}${cheat ? ' · <span class="cheat">под кодом, вне зачёта</span>' : ''}`);
      if (by === this.me.id && this.assistAsk === p.id) this.assistDone(p, { sp: String(d.sp || ''), w: Number(d.w) || 0, trophy: !!d.trophy, junk: !f, cheat });
      this.noteBest(p.card.name, { sp: String(d.sp || ''), w: Number(d.w) || 0, junk: !f, cheat });
      p.remote.bubble(`${esc(nm)} · ${fmtW(Number(d.w) || 0)}`, 6);
      if (f && (f.rar >= 2 || d.trophy) && !cheat) this.radioCatch = { text: `${p.card.name} вытащил: ${f.name.toLowerCase()}, ${fmtW(Number(d.w) || 0)}`, at: this.nowSec() };
      if (p.st) this.locals.onCatch(p.st[S.X], p.st[S.Z], { sp: String(d.sp || ''), trophy: !!d.trophy }, this.nowSec());
      if (f && f.rar >= 3) {
        this.ui.toast(`${esc(p.card.name)} вытащил: ${f.name}, ${fmtW(d.w)}${cheat ? ' — под кодом, вне зачёта' : '!'}`, cheat ? '' : 'gold', 5000);
        this.audio.catch(f.rar);
      }
    } else if (m.k === 'assist') {
      // друг просит подсачить нашу рыбу — или отвечает, почему нашу просьбу выполнить нельзя
      if (Number(d.to) !== this.me.id) return;
      if (d.no) this.ui.toast(ASSIST_NO[d.no] || ASSIST_NO.early, '', 2600);
      else this.onAssist(p);
    } else if (m.k === 'treat') {
      // друг угостил блюдом с кухни базы (этап 50а): его силы — нам
      if (Number(d.to) !== this.me.id || !DISHES[d.dish]) return;
      feed(this.profile, d.dish, Date.now());
      saveProfile(this.profile);
      this.audio.jingle();
      this.ui.toast(`${esc(p.card.name)} угостил вас: ${DISHES[d.dish].name.toLowerCase()} — ${DISHES[d.dish].buffs.map((b) => (b === 'power' ? 'сила' : 'удача')).join(' и ')} на ${DISHES[d.dish].min} минут`, 'gold', 4200);
      this.lifeTick();
    } else if (m.k === 'dart' || m.k === 'darts') {
      // дартс друга (этап 50в): дротик летит от него в мишень; новая игра — его прежние дротики снимаются
      if (m.k === 'darts' && d.op === 'start') return this.evening.clearDarts(p.id);
      if (m.k === 'darts' && d.op === 'end') return this.ui.feed(`${name}: дартс — <b class="y">${Number(d.sum) | 0}</b>`);
      const g = p.remote.char.group.position;
      this.evening.throwDart(p.id, new THREE.Vector3(g.x, g.y + 1.5, g.z), clamp(Number(d.u) || 0, -0.5, 0.5), clamp(Number(d.v) || 0, -0.5, 0.5), () => this.audio.burst(0.06, 'lowpass', 900, 300, 0.3 * vol, 1, 0, this.audio.at(DART.x, DECK_Y + DART.y, DART.z)));
    } else if (m.k === 'strum') {
      // гитара друга: аккорд звучит с его места, над головой — нота
      const g = p.remote.char.group.position;
      strum(this.audio, clamp(Number(d.c) | 0, 0, CHORDS.length - 1), !!d.u, this.audio.at(g.x, g.y + 0.9, g.z, { ref: 3 }), 0.55);
      this.strumAt = performance.now() / 1000;
      if (!p.noteAt || performance.now() - p.noteAt > 1500) {
        p.noteAt = performance.now();
        p.remote.bubble('♪', 1.4);
      }
    } else if (m.k === 'dom') {
      // домино с другом: приглашение, согласие и ходы — у обоих одна партия по общему числу
      if (Number(d.to) !== this.me.id) return;
      if (d.op === 'invite') {
        this.domAsk = { from: p.id, seed: Number(d.seed) >>> 0 };
        this.ui.toast(`${esc(p.card.name)} зовёт сыграть в домино — подойдите к столу и нажмите «${this.ui.key('use')}»`, 'gold', 6000);
        if (this.ui.panel === 'domino') this.ui.renderDomino();
        return;
      }
      if (d.op === 'go') {
        if (!this.domInvite || this.domInvite.to !== p.id) return;
        this.dom = { g: newDomino(this.domInvite.seed), me: 0, vs: 'friend', foeId: p.id, foe: p.card.name };
        this.domInvite = null;
        this.ui.toast(`${esc(p.card.name)} сел за стол — партия!`, 'good', 2600);
        this.ui.openPanel('domino');
        return;
      }
      const D = this.dom;
      if (!D || D.vs !== 'friend' || D.foeId !== p.id) return;
      const who = 1 - D.me;
      const r = d.op === 'play' ? domPlay(D.g, who, [Number(d.t && d.t[0]) | 0, Number(d.t && d.t[1]) | 0], d.end === 'L' ? 'L' : 'R') : d.op === 'draw' ? domDraw(D.g, who) : domPass(D.g, who);
      if (r.ok) this.domAfter(who, d.op);
    } else if (m.k === 'race') {
      // гонка на лодках: друг позвал — кто в своей лодке, едет; финиш друга — в ленту
      if (d.op === 'go') {
        if (!this.race) this.raceJoin(Number(d.at) || this.nowSec() + 5, false);
        this.ui.feed(`${name} зовёт на гонку между буями`);
      } else if (d.op === 'fin') this.ui.feed(`${name} — финиш гонки: <b class="y">${raceTime(Number(d.t) || 0)}</b>`);
      else if (d.op === 'reg') this.ui.feed(`${name} — в регате вместе с яхтами`);
      else if (d.op === 'rfin') this.ui.feed(`${name} — регата: <b class="y">${Math.max(1, Number(d.place) | 0)}-е место</b>, ${raceTime(Number(d.t) || 0)}`);
    } else if (m.k === 'meet') {
      // встречи на воде (этап 63): бутылку достал друг — у нас она пропадает; рыбака взяли на буксир, бросили, дотянули
      const fi = d && d.id ? this.locals.fishers.find((q) => q.def.id === d.id) : null;
      if (d && d.op === 'bottle') {
        this.meets.takeBottle(Number(d.day) | 0);
        this.ui.feed(`${name} выловил(а) бутылку у причала — в ней карта`);
      } else if (d && d.op === 'tow' && fi) {
        fi.tow.state = 'towed';
        fi.tow.by = m.id;
        this.ui.feed(`${name} взял(а) на буксир лодку жителя — ${esc(fi.def.name)}`);
      } else if (d && d.op === 'drop' && fi && fi.tow.by === m.id) {
        fi.tow.state = 'stuck';
        fi.tow.by = null;
        if (Number.isFinite(d.x) && Number.isFinite(d.z)) {
          fi.tow.x = d.x;
          fi.tow.z = d.z;
        }
      } else if (d && d.op === 'towed' && fi) {
        fi.tow.state = 'done';
        fi.tow.by = null;
        this.ui.feed(`${name} дотянул(а) до дома лодку жителя — ${esc(fi.def.name)}`);
      }
    } else if (m.k === 'strike') {
      // удар на троллинге у друга (этап 54): визг катушки — из его лодки; если он сидит у нас — мы за штурвалом
      this.audio.strike(at, vol);
      p.remote.bubble('Удар!', 3);
      if (p.st && (p.st[S.RIDE] | 0) === this.me.id && this.boat.active) {
        this.ui.toast(`Удар у ${esc(p.card.name)}! Сбавьте ход и доверните нос к рыбе`, 'gold', 4200);
        this.helmFor = { id: p.id, until: performance.now() / 1000 + 120 };
      }
    } else if (m.k === 'lost') p.remote.bubble(d.why === 'snap' ? 'Обрыв!' : 'Сошла…', 3);
    else if (m.k === 'sold') this.ui.feed(`${name} продал улов на <b class="y">${fmtCoins(Number(d.total) || 0)}</b> монет`);
    else if (m.k === 'buy' && ITEMS[d.id]) this.ui.feed(`${name} купил: <b>${esc(ITEMS[d.id].name)}</b>`);
    else if (m.k === 'boat' && d.k === 'rent') this.ui.feed(`${name} берёт лодку и выходит в море`);
    else if (m.k === 'boat' && d.k === 'ride') {
      const to = Number(d.to);
      const host = this.players.get(to);
      if (to === this.me.id) {
        this.ui.feed(`${name} садится к вам в лодку`);
        this.audio.step(true, true);
      } else if (host) this.ui.feed(`${name} садится в лодку к <b>${esc(host.card.name)}</b>`);
    } else if (m.k === 'boat' && d.k === 'off') this.ui.feed(`${name} сходит на причал`);
    else if (m.k === 'boat' && d.k === 'bump' && this.state === 'world' && p.mode === 'world') {
      // чужая лодка ударилась о преграду: место берём из сообщения, а если его нет — там, где сейчас сама лодка
      const sp = clamp(Number(d.s) || 0, 0, VMAX);
      const g = p.remote.boat ? p.remote.boat.group.position : null;
      const x = Number.isFinite(d.x) ? clamp(d.x, WORLD.x0, WORLD.x1) : g ? g.x : null;
      const z = Number.isFinite(d.z) ? clamp(d.z, WORLD.z0, WORLD.z1) : g ? g.z : null;
      const aboard = !!this.ride && this.ride.id === p.id;
      if (sp > 1.2 && x != null && z != null) this.boatBump(sp, !!d.e, x, z, aboard, p.id);
      if (aboard && d.e) this.ui.toast('Дальше — только океан. Лодка поворачивает назад', '', 2600);
    }
  }

  // ───── дела помимо рыбалки (этап 50а): кухня, силы от еды, заказы жителей, телефон ─────
  /** Раз в секунду: блюда, которые дошли; силы, которые кончились или начались; заказы нового дня. */
  lifeTick() {
    const p = this.profile;
    const now = Date.now();
    const ready = kitchenStep(p, now);
    for (const d of ready) this.ui.toast(`${DISHES[d].name} — готово. С собой: ${p.dishes[d]} (кухня или телефон)`, 'good', 3600);
    if (ready.length) {
      this.audio.coin(1);
      saveProfile(p);
    }
    // силы: включилась или кончилась — снасти считаются заново, плашка в углу — тоже
    const left = buffLeft(p, now);
    const on = `${left.power > 0 ? 1 : 0}${left.luck > 0 ? 1 : 0}`;
    if (on !== this.buffOn) {
      if (this.buffOn && on < this.buffOn) this.ui.toast('Сила от еды кончилась', '', 2400);
      this.buffOn = on;
      this.fishing.refreshGear();
    }
    this.ui.buffs(left);
    this.ordersNow();
    if (this.ui.panel === 'kitchen') this.ui.renderKitchen();
  }
  /** Самая тяжёлая рыба комнаты за этот заход — для телефона («Рекорды»). */
  noteBest(name, c) {
    if (!c || c.junk || c.cheat || !FISH_BY_ID[c.sp] || !(c.w > 0)) return;
    if (!this.roomBest || c.w > this.roomBest.w) this.roomBest = { name: String(name || '').slice(0, 16), sp: c.sp, w: c.w };
  }
  /** Заказы жителей на сегодня (новый день — новые заказы). */
  ordersNow() {
    const d = new Date();
    const p = this.profile;
    const was = p.orders && p.orders.day;
    const O = syncOrders(p, questDay(d.getTime(), d.getTimezoneOffset()), LOC_ID);
    if (was !== O.day) saveProfile(p);
    return O;
  }
  /** Стоим у рынка базы: там отдают заказы. */
  atMarket() {
    const pl = this.player;
    return !this.boat.active && !this.ride && Math.hypot(pl.x - MARKET.x, pl.z - MARKET.z) < MARKET.r + 0.8;
  }
  /** Час игры в миг комнаты T, с — для прогноза в телефоне. */
  hourAt(T) {
    return this.fixedHour != null ? this.fixedHour : clockHours(T, LOC.start ?? 8, LOC.dayShare);
  }
  cook(dish) {
    const r = cook(this.profile, dish, Date.now());
    if (!r.ok) return this.ui.toast(r.error, 'bad', 2400);
    this.profile.stats.cooked = (this.profile.stats.cooked || 0) + 1;
    saveProfile(this.profile);
    this.ui.refreshHud();
    this.audio.splash(0.25, 0.5);
    this.ui.toast(`${DISHES[dish].name}: ${DISHES[dish].at === 'smoke' ? 'коптится' : 'готовится'} — ${r.used.map((c) => FISH_BY_ID[c.sp].name.toLowerCase()).join(', ')}`, '', 3000);
    if (this.ui.panel === 'kitchen') this.ui.renderKitchen();
  }
  eatDish(dish) {
    if (!eat(this.profile, dish, Date.now())) return;
    saveProfile(this.profile);
    this.audio.jingle();
    const d = DISHES[dish];
    this.ui.toast(`${d.name}: ${d.buffs.map((b) => (b === 'power' ? 'сила' : 'удача')).join(' и ')} на ${d.min} минут`, 'gold', 3200);
    this.lifeTick();
  }
  /** Друзья рядом, которых можно угостить: [{ id, name }]. */
  treatTargets() {
    if (this.solo) return [];
    const pl = this.player;
    const out = [];
    for (const p of this.players.values()) {
      if (p.mode !== 'world' || !p.st) continue;
      if (Math.hypot(p.st[S.X] - pl.x, p.st[S.Z] - pl.z) < 6) out.push({ id: p.id, name: p.card.name });
    }
    return out;
  }
  treat(dish, to) {
    const f = this.players.get(to);
    if (!f || !this.treatTargets().some((x) => x.id === to)) return this.ui.toast('Друг отошёл — подойдите ближе', '', 2200);
    if (!eat(this.profile, dish, Date.now(), false)) return;
    saveProfile(this.profile);
    this.ev('treat', { to, dish });
    this.ui.toast(`Вы угостили ${f.card.name}: ${DISHES[dish].name.toLowerCase()}`, 'good', 3000);
    if (this.ui.panel === 'kitchen') this.ui.renderKitchen();
  }
  giveOrder(id) {
    if (!this.atMarket()) return this.ui.toast('Заказы отдают у рынка на базе', '', 2400);
    const r = orderGive(this.profile, id);
    if (!r.ok) return this.ui.toast(r.error, 'bad', 2400);
    saveProfile(this.profile);
    this.audio.coin(3);
    this.ui.toast(`Заказ отдан: +${fmtCoins(r.coins)} монет, опыт +${r.xp}`, 'gold', 3600);
    this.ui.refreshHud();
    if (this.ui.panel === 'phone') this.ui.renderPhone();
  }

  // ───── морская охота (этап 54): троллинг и донка ─────
  /** Можно ли сейчас пустить приманку за корму: локация, лодка с мотором, приманка, глубина — без подсказок. */
  trollReady() {
    const b = this.player.boat;
    if (!TROLL_LOCS.has(LOC_ID) || !b || QUIET) return false;
    if (!isLure(this.profile.equip.tackle)) return false;
    const s = this.fishing.trollSpot(b);
    return !!(s && s.depth >= TROLL.deep);
  }
  /** Кнопка «действие» в лодке над глубиной: пустить приманку за корму (геймпад и телефон — без клавиши L). */
  trollAct() {
    return { text: 'ТРОЛЛИНГ — ПРИМАНКУ ЗА КОРМУ', short: 'ТРОЛЛИНГ', run: () => this.trollToggle() };
  }
  trollToggle() {
    const f = this.fishing;
    if (f.troll) return f.reelIn();
    if (f.state !== 'idle') return;
    if (!TROLL_LOCS.has(LOC_ID)) return this.ui.toast('Троллинг — пока в «Синем просторе»: там катер и океанская рыба', '', 3200);
    if (QUIET) return this.ui.toast('На вёслах троллинг не идёт — нужен мотор', '', 2600);
    const ride = this.ride;
    // у пассажира своя линия — вбок от кильватера, чтобы приманки не путались
    f.startTroll(this.player, ride ? (ride.seatI % 2 ? -3.5 : 3.5) : 0);
  }
  /**
   * Друг в нашей лодке вываживает рыбу, взятую на троллинге: { name, side — где рыба от носа, away — скорость лодки
   * от рыбы, м/с } или null.
   */
  helmTarget() {
    const h = this.helmFor;
    if (!h || !this.boat.active) return null;
    const p = this.players.get(h.id);
    const st = p && p.st;
    if (!st || (st[S.FS] | 0) !== FS.fight || (st[S.RIDE] | 0) !== this.me.id || performance.now() / 1000 > h.until) return null;
    const b = this.boat;
    const dx = st[S.BX] - b.x;
    const dz = st[S.BZ] - b.z;
    const fx = -Math.sin(b.yaw);
    const fz = -Math.cos(b.yaw);
    const l = Math.hypot(dx, dz) || 1;
    const ahead = (dx * fx + dz * fz) / l; // 1 — прямо по носу, −1 — за кормой
    const right = (dx * -fz + dz * fx) / l; // вправо от носа
    const side = ahead > 0.7 ? 'по носу' : ahead < -0.7 ? 'за кормой' : right > 0 ? (ahead < 0 ? 'справа за кормой' : 'справа') : ahead < 0 ? 'слева за кормой' : 'слева';
    return { name: p.card.name, side, away: -(b.v * (fx * dx + fz * dz)) / l };
  }
  /** H или «действие» у донки: поставить, подсечь, снять. */
  donkaKey() {
    const d = this.donka;
    const f = this.fishing;
    const pl = this.player;
    if (this.boat.active || this.ride) return this.ui.toast('Донку ставят с берега или причала', '', 2400);
    if (!d.on) {
      if (f.state !== 'idle') return this.ui.toast('Сначала смотайте удочку', '', 2000);
      if (d.place(pl.x, pl.z, pl.yaw)) saveProfile(this.profile);
      return;
    }
    if (!d.near(pl.x, pl.z)) return this.ui.toast('Донка стоит у воды — подойдите к ней', '', 2200);
    if (d.ringing) {
      if (f.state === 'fight' || f.state === 'landed') return this.ui.toast('Руки заняты — сначала вытащите рыбу', '', 2000);
      const r = d.strike();
      if (!r) return;
      // рыба на донке взяла донную наживку: кто это, решаем по ней, а не по снасти в руках
      f.rollOnce = rollFish(r.spot, r.tackle, this.hours, Math.random, LOC_ID, f.cheatKit());
      d.hold(true);
      f.strikeAt(r.x, r.z, r.spot);
      return;
    }
    d.pick();
  }
  onDonka(type, d) {
    const ui = this.ui;
    switch (type) {
      case 'toast': return ui.toast(d);
      case 'donka':
        if (d.on) {
          this.audio.cast();
          ui.toast('Донка стоит. Звякнет колокольчик — подойдите и подсеките (H)', '', 3600);
        } else ui.toast('Донку сняли', '', 1600);
        return;
      case 'donkaBite':
        this.rumble(160, 0.3);
        return ui.toast(d.far > 9 ? 'Звенит колокольчик на донке — бегите подсекать!' : 'Звенит колокольчик — подсекайте (H)!', 'gold', 3200);
      case 'donkaGone': return ui.toast('Не успели: рыба объела наживку на донке. Донка ждёт дальше', '', 3000);
      case 'donkaBait': return saveProfile(this.profile);
      case 'donkaEmpty': return ui.toast('Наживка для донки кончилась — донка больше не ловит', '', 3200);
    }
  }

  // ───── помощь друга: подсачить чужую рыбу ─────
  /**
   * Кому сейчас можно помочь подсаком: друг рядом (не дальше ASSIST_REACH) вываживает рыбу, а у нас руки свободны.
   * → { p, ready, k } — игрок, дошла ли рыба (с ASSIST_AT пути) и сколько пройдено; или null.
   */
  assistTarget() {
    // хозяин лодки берёт рыбу друга багром или подсаком, когда лодка стоит: рулевой бросил штурвал (этап 54)
    if (this.solo || this.fishing.state !== 'idle' || (this.boat.active && Math.abs(this.boat.v) > 0.6)) return null;
    const pl = this.player;
    let best = null;
    let bd = ASSIST_REACH;
    for (const p of this.players.values()) {
      const st = p.st;
      if (p.mode !== 'world' || !st || (st[S.FS] | 0) !== 5) continue;
      const d = Math.hypot(st[S.X] - pl.x, st[S.Z] - pl.z);
      if (d < bd) {
        bd = d;
        best = p;
      }
    }
    if (!best) return null;
    const k = clamp(Number(best.st[S.K]) || 0, 0, 1);
    // на леске гигант: его берут багром и позже
    const giant = ((best.st[S.FLAGS] | 0) & FLAG.giant) !== 0;
    const at = giant ? ASSIST_GIANT : ASSIST_AT;
    return { p: best, k, ready: k >= at, at, giant };
  }
  /** Мы подсачиваем рыбу друга: просим его игру отдать улов (решает она — рыба на его леске). */
  assist(p) {
    const now = performance.now();
    if (now < (this.assistCd || 0)) return;
    this.assistCd = now + 1400;
    this.assistAsk = p.id;
    this.ev('assist', { to: p.id });
    this.audio.plop();
    this.fx.splash(p.st[S.BX], p.st[S.BZ], 0.7);
  }
  /** Друг подсачивает нашу рыбу. Не вышло — отвечаем ему, почему. */
  onAssist(p) {
    const f = this.fishing;
    const far = !p.st || Math.hypot(p.st[S.X] - this.player.x, p.st[S.Z] - this.player.z) > ASSIST_REACH + 1.5;
    const why = f.state === 'landed' ? 'late' : f.state !== 'fight' ? 'early' : far ? 'far' : assistBlock(f.fight);
    if (why) return this.ev('assist', { to: p.id, no: why });
    this.helperId = p.id;
    f.assist(p.card.name);
  }
  /** Рыба друга взята нашим подсаком: нам — четверть её опыта и отметка в журнале. */
  assistDone(p, c) {
    this.assistAsk = 0;
    const f = FISH_BY_ID[c.sp];
    if (c.cheat) {
      // друг ловил под кодом: помощь видна, но опыта за неё нет — улов вне зачёта
      this.audio.catch(f ? Math.min(2, f.rar) : 0);
      return this.ui.toast(`Вы подсачили рыбу для ${p.card.name}${f ? `: ${f.name}, ${fmtW(c.w)}` : ''}. Она поймана под кодом — вне зачёта`, '', 3600);
    }
    const r = recordAssist(this.profile, c);
    this.audio.catch(f ? Math.min(2, f.rar) : 0);
    this.ui.toast(`Вы подсачили рыбу для ${p.card.name}${f ? `: ${f.name}, ${fmtW(c.w)}` : ''}. Опыт +${r.xp}`, 'good', 3600);
    if (r.levelUp) {
      this.audio.level();
      this.ui.toast(`Уровень ${r.levelUp} — ${levelInfo(this.profile.xp).title}!`, 'gold', 4000);
      this.ui.levelUp(r.levelUp, levelInfo(this.profile.xp).title);
      this.sendCard();
    }
    this.ui.refreshHud();
    saveProfile(this.profile);
  }

  // ───── задания на день ─────
  /** Задания на сегодня (день — по часам игрока). Возвращает true, если выданы новые. */
  syncQuests() {
    const d = new Date();
    const p = this.profile;
    const was = p.quests ? p.quests.list.map((q) => q.a).join() : '';
    const fresh = syncQuests(p, questDay(d.getTime(), d.getTimezoneOffset()), LOC_ID);
    // на другой локации задания могли подмениться здешними (см. shared/logic.js) — это тоже нужно записать и показать
    if (!fresh && was === p.quests.list.map((q) => q.a).join()) return false;
    saveProfile(p);
    this.ui.questTracker();
    return fresh;
  }
  /** Событие игры (улов, продажа, турнир) → задания: счёт, награды, сообщения. */
  questEv(ev) {
    const p = this.profile;
    const r = questEvent(p, ev);
    if (r.done.length) {
      for (const q of r.done) this.ui.toast(`Задание выполнено: ${questText(q, LOC_ID)}`, 'gold', 4200);
      this.ui.toast(`Награда: +${fmtCoins(r.coins)} монет, опыт +${r.xp}`, 'good', 4200);
      if (r.bonus) this.ui.toast(`Все задания дня выполнены! Премия +${fmtCoins(r.bonus)} монет`, 'gold', 5200);
      this.audio.coin(3);
      if (!r.levelUp) this.audio.jingle();
      if (r.levelUp) {
        this.audio.level();
        this.ui.toast(`Уровень ${r.levelUp} — ${levelInfo(p.xp).title}!`, 'gold', 4000);
        this.ui.levelUp(r.levelUp, levelInfo(p.xp).title);
        this.sendCard();
      }
      saveProfile(p);
      this.ui.refreshHud();
      if (this.ui.panel === 'quests') this.ui.rerender();
    }
    this.ui.questTracker();
    return r;
  }

  // ───── турнир ─────
  tourNow() {
    return this.solo || !this.net.room ? Date.now() : this.net.now();
  }
  /** Хозяин комнаты (или игрок в одиночку) запускает турнир. */
  startTour(kind, len) {
    if (this.tour) return this.ui.toast('Турнир уже идёт', 'bad');
    if (this.state !== 'world') return this.ui.toast('Сначала выйдите на рыбалку', 'bad');
    this.ui.closePanel();
    if (!this.solo) return this.net.send({ t: 'tour', a: 'start', kind, len });
    const now = Date.now();
    this.setTour({ id: now, kind, len, start: now + TOUR_COUNTDOWN * 1000, end: now + (TOUR_COUNTDOWN + len) * 1000, by: this.me.id, scores: [], solo: true });
  }
  stopTour() {
    if (!this.tour) return;
    this.ui.closePanel();
    if (this.tour.solo) this.endTour(null, true);
    else this.net.send({ t: 'tour', a: 'stop' });
  }
  /** Турнир объявлен (или мы вошли в комнату, где он уже идёт). */
  setTour(t, late = false) {
    this.tour = { ...t, scores: new Map((t.scores || []).map((r) => [r.id, r])), begun: late && this.tourNow() >= t.start };
    this.tourKey = '';
    const by = t.by === this.me.id ? '' : (this.players.get(t.by) || { card: { name: '' } }).card.name;
    const name = TOURS[t.kind].name;
    if (late) return this.ui.feed(`Идёт турнир: <b>${name}</b>`);
    this.ui.feed(t.solo ? `Заплыв на время: <b>${name}</b>` : `${by ? `<b>${esc(by)}</b> объявляет турнир` : 'Турнир объявлен'}: <b>${name}</b>, ${Math.round(t.len / 60)} мин`);
    this.audio.bell();
    if (this.ui.panel === 'tour') this.ui.rerender();
  }
  /** Свой улов во время заплыва в одиночку (в комнате очки считает сервер). */
  tourCatch(c) {
    const t = this.tour;
    if (!t || !t.solo || c.cheat) return; // улов под кодами — вне зачёта
    const now = this.tourNow();
    if (now < t.start || now >= t.end) return;
    const row = t.scores.get(this.me.id) || { id: this.me.id, name: this.profile.name || 'Рыбак', slot: this.me.slot, s: tourBlank() };
    if (tourAdd(row.s, c, now - t.start)) t.scores.set(this.me.id, row);
    this.tourKey = '';
  }
  /** Турнир кончился: m — итоги от сервера; в одиночку считаем сами. */
  endTour(m, early = false) {
    const t = this.tour;
    if (!t || (m && m.id !== t.id)) return;
    this.tour = null;
    this.ui.tourHud(null);
    const p = this.profile;
    const table = m ? m.table : tourTable(t.kind, [...t.scores.values()]);
    const players = m ? Math.max(m.n || 0, table.length) : 1;
    const mine = table.find((r) => r.id === this.me.id);
    const res = { kind: t.kind, len: t.len, solo: !!t.solo, early: !!(m ? m.early : early), table, players, me: this.me.id, place: mine ? mine.place : 0, score: mine ? tourScoreText(t.kind, mine.s) : '', prize: 0, medal: 0 };
    if (mine && mine.place) {
      if (t.solo) {
        res.medal = tourMedal(t.kind, t.len, this.fishing.kit, mine.s);
        res.prize = medalPrize(res.medal, t.len);
      } else res.prize = tourPrize(mine.place, players, t.len);
      p.stats.tours = (p.stats.tours || 0) + 1;
      if (res.medal || (!t.solo && players >= 2 && mine.place <= 3)) p.stats.medals = (p.stats.medals || 0) + 1;
      p.coins += res.prize;
    }
    this.lastTour = res;
    // праздник (этап 63): после турнира с друзьями или заплыва с медалью — салют над водой перед причалом
    if (this.state === 'world' && (res.medal || (!t.solo && players >= 2))) this.fiestaStart(res, mine);
    const head = t.solo ? (res.medal ? `Заплыв окончен — ${MEDALS[res.medal]}!` : 'Заплыв окончен') : res.place === 1 && players >= 2 ? 'Турнир окончен — вы победили!' : res.place ? `Турнир окончен — ваше место: ${res.place}` : 'Турнир окончен';
    this.ui.toast(`${head}${res.score ? ` · ${res.score}` : ''}${res.prize ? ` · +${fmtCoins(res.prize)} монет` : ''}`, res.prize ? 'gold' : '', 6000);
    if (res.prize) this.audio.coin(4);
    if (res.medal === 3 || (res.place === 1 && players >= 2)) this.audio.level();
    if (mine && mine.place) this.questEv({ t: 'tour' });
    saveProfile(p);
    this.ui.refreshHud();
    // итоги — на весь экран, если руки свободны; иначе они ждут в меню «Турнир»
    const f = this.fishing;
    if (this.state === 'world' && (!this.ui.panel || this.ui.panel === 'tour') && !this.ui.chatOpen && (f.state === 'idle' || f.state === 'wait')) this.ui.openPanel('tour', { result: true });
    else if (this.ui.panel === 'tour') this.ui.rerender();
  }

  // ───── клавиши вне игрового цикла ─────
  onKey(e) {
    const ui = this.ui;
    if (e.code === 'F3') {
      e.preventDefault();
      return this.togglePerf();
    }
    if (ui.chatOpen) {
      if (e.code === 'Escape') {
        this.input.lockedAt = performance.now(); // Esc заодно отпускает мышь — паузу из-за этого не открываем
        ui.chat(false);
      }
      return;
    }
    if (document.activeElement && document.activeElement.tagName === 'INPUT' && document.activeElement.type !== 'range') {
      if (e.code === 'Enter' && document.activeElement.id === 'cloudcode') {
        const b = $('[data-a="cloudlink"]');
        if (b) b.click();
        return;
      }
      if (e.code === 'Enter' && this.state === 'title') {
        const b = $('.tcard .btn.pri');
        if (b) b.click();
      }
      // Esc в поле ввода на открытой панели — как обычно, закрывает панель
      if (!(e.code === 'Escape' && ui.panel)) return;
      document.activeElement.blur();
    }
    if (ui.capture) return; // в настройках ждут новую клавишу для действия (ui.js, renderKeys)
    const code = mapCode(e.code); // свои клавиши (этап 59): спрашиваем клавишу по умолчанию
    if (code === 'KeyM') return this.toggleVoice();
    if (ui.panel === 'inspect') {
      // «витрина в 3D»: ← → — соседняя вещь, E — купить или взять (не с зажатой клавиши, которой её открыли)
      if (e.code === 'Escape' || code === 'Tab') {
        e.preventDefault();
        return ui.inspectBack();
      }
      if (e.code === 'ArrowLeft' || code === 'KeyA') return ui.inspectStep(-1);
      if (e.code === 'ArrowRight' || code === 'KeyD') return ui.inspectStep(1);
      if ((code === 'KeyE' || e.code === 'Enter') && !e.repeat && performance.now() - (ui.inspAt || 0) > 350) return ui.doAction();
      return;
    }
    if (ui.panel) {
      if (e.code === 'Escape' || code === 'Tab' && (ui.panel === 'tackle' || ui.panel === 'shop')) {
        e.preventDefault();
        if (ui.panel === 'keys') return ui.openPanel('settings'); // свои клавиши — внутри настроек
        if (ui.panel !== 'pause' && this.state === 'world' && ui.popts && ui.popts.fromPause) return ui.openPanel('pause');
        return ui.closePanel();
      }
      if (code === 'KeyE' || e.code === 'Enter') return ui.doAction();
      return;
    }
    if (this.state === 'lobby') {
      if (e.code === 'Enter' || code === 'Space') this.enterWorld();
      else if (e.code === 'Escape') this.leaveRoom();
      else if (code === 'Tab') {
        e.preventDefault();
        ui.openPanel('tackle');
      } else if (code === 'KeyC') ui.openPanel('editor');
      else if (code === 'KeyJ') ui.openPanel('journal');
      else if (code === 'KeyK') ui.openPanel('quests');
    }
  }
  worldKeys() {
    const i = this.input;
    const ui = this.ui;
    const f = this.fishing;
    if (ui.panel) return ui.prompt('');
    if (i.hit('Enter') && !this.solo) return ui.chat(true);
    if (i.hit('Escape')) return ui.openPanel('pause');
    // подъём или спуск по винтовой лестнице маяка (этап 57): игрок идёт сам — до конца пути нажатия не доходят до игры
    if (this.player.track) {
      i.pressed.clear();
      i.primary = false;
      return ui.prompt('');
    }
    const busy = f.state === 'fight' || f.state === 'landed';
    if (i.hit('KeyP') && f.state !== 'fight') return this.postcard();
    if (i.hit('KeyF') && !i.touch.on) return this.photoStart();
    if (i.hit('Tab')) return busy ? ui.toast('Сначала вытащите рыбу') : ui.openPanel('tackle');
    if (i.hit('KeyJ') && !busy) return ui.openPanel('journal');
    if (i.hit('KeyK') && !busy) return ui.openPanel('quests');
    if (i.hit('KeyT') && !busy) return ui.openPanel('tour');
    if (i.hit('KeyO') && !busy) return ui.openPanel('phone'); // телефон рыбака (этап 50а)
    const boat = this.boat;
    const ride = this.ride;
    if (i.hit('KeyC') && !busy) return boat.active || ride ? ui.toast('В лодке не переодеться — сначала причальте') : ui.openPanel('editor');
    if (i.hit('KeyQ') && !busy) this.cycleTackle();
    if ((i.hit('KeyR') || i.hit('PadReplay')) && !this.photo) this.startReplay(); // повтор свежего улова (replay.js); на геймпаде — крестовина вниз
    if (i.hit('KeyB') && this.replaySave) this.replaySave(); // сохранить видео повтора
    if (i.hit('KeyX') && !f.lineOut && !boat.active && !ride) this.player.toggleSit();
    if (i.hit('KeyN') && !ride) this.radioToggle(); // радио: у прилавка рынка — общее, в лодке — своё
    // троллинг (этап 54): в лодке пустить приманку за корму (у пассажира — своя линия, вбок от кильватера); ещё раз — смотать
    if (i.hit('KeyL') && (boat.active || ride)) this.trollToggle();
    // донка (этап 54): поставить у воды; у звенящей — подсечь; у тихой — снять
    if (i.hit('KeyH') && !busy) this.donkaKey();
    if (this.guitarOn) this.guitarKeys(i);
    else this.emoteKeys(i);
    if (settings.ptt && this.voice.state.joined) {
      const hold = i.keys.has('KeyV');
      if (hold === this.voice.state.muted) this.voice.setMuted(!hold);
    }
    // магазин в лавке (shop.js): на что смотрит игрок — подсказка с ценой; E или выстрел — «витрина в 3D»
    const sh = this.world.scenery.shop;
    const hall = !!sh && !boat.active && !ride && inHall(this.player.x, this.player.z);
    const look = hall && !f.lineOut && f.state === 'idle' ? sh.target(this.camera, 2.6, this.vendorAI.mode !== 'win' ? this.vendorAI.block : null) : null;
    // ни на что не смотрит — подсвечена вещь, на которую показывает продавец (за стеклом их несколько рядом)
    if (sh) sh.highlight(look || (hall && this.vendorAI.pointSlot()));
    this.shopLook = look;
    if (hall && f.state === 'idle' && i.hit('Primary')) {
      i.pressed.delete('Primary'); // в лавке кнопка не забрасывает
      if (look) return this.openInspect(look.id);
      if (!this.shopToastAt || performance.now() - this.shopToastAt > 2500) {
        this.shopToastAt = performance.now();
        ui.toast('В лавке не забросить — посмотрите товар или выйдите на причал');
      }
    }
    // дартс (этап 50в): кнопка бросает дротик, а не снасть
    if (this.dartsOn && i.hit('Primary')) {
      i.pressed.delete('Primary');
      this.throwDart();
    }
    // в домике (этап 50б) кнопка тоже не забрасывает; на что смотрим — полка, аквариум, доска, трофеи
    const home = this.inHouseNow();
    const hlook = home && f.state === 'idle' && !f.lineOut ? this.house.target(this.camera) : null;
    if (home && f.state === 'idle' && i.hit('Primary')) {
      i.pressed.delete('Primary');
      if (hlook) return this.houseUse(hlook);
      if (!this.shopToastAt || performance.now() - this.shopToastAt > 2500) {
        this.shopToastAt = performance.now();
        ui.toast('В домике не забросить — выйдите на мостки');
      }
    }
    // что сейчас делает кнопка «действие»: рынок, лодка, причал
    const pl = this.player;
    // остров с маяком (этап 57): с лестницы выше первого марша, с тропы и с галереи не забросить — до воды далеко
    if (this.lhAbove() && f.state === 'idle' && i.hit('Primary')) {
      i.pressed.delete('Primary');
      if (!this.shopToastAt || performance.now() - this.shopToastAt > 2500) {
        this.shopToastAt = performance.now();
        ui.toast(onGallery(pl.x, pl.z) ? 'С галереи маяка не забросить — рыбачат у причала внизу' : 'Отсюда до воды не добросить — спуститесь к причалу у маяка');
      }
    }
    // в избушке, в трюме и в хижине Ирмы не забросить (этап 62)
    if ((pl.room || (HUT && hutInside(pl.x, pl.z))) && f.state === 'idle' && i.hit('Primary')) {
      i.pressed.delete('Primary');
      if (!this.shopToastAt || performance.now() - this.shopToastAt > 2500) {
        this.shopToastAt = performance.now();
        ui.toast('Под крышей не забросить — выйдите к воде');
      }
    }
    const lhA = !boat.active && !ride ? this.lhAct(pl, f) : null;
    const caveA = !boat.active && !ride ? this.caveAct(pl, f) : null;
    const placeA = !boat.active && !ride ? this.placeAct(pl, f) : null;
    const meetA = !ride ? this.meetAct(pl, f) : null; // этап 63: бутылка у мостков, рыбак со сломанным веслом
    let act = null;
    const help = this.assistTarget();
    if (help) {
      // друг рядом вываживает рыбу: с 70 % пути её можно взять подсаком — это важнее причала и лавки
      const nm = help.p.card.name.toUpperCase();
      act = help.ready
        ? { text: help.giant ? `ВЗЯТЬ ГИГАНТА БАГРОМ — ${nm}` : `ПОДСАЧИТЬ РЫБУ — ${nm}`, short: help.giant ? 'БАГОР' : 'ПОДСАК', run: () => this.assist(help.p) }
        : { text: `${help.giant ? 'БАГОР' : 'ПОДСАК'} НАГОТОВЕ: РЫБА ${nm} ПОДОЙДЁТ — БЕРИТЕ (${Math.round(help.k * 100)} % ИЗ ${Math.round(help.at * 100)})`, short: '', run: () => {} };
    } else if (this.donka.on && !boat.active && !ride && this.donka.near(pl.x, pl.z) && (this.donka.ringing || !f.lineOut)) {
      // у своей донки: звенит — подсечь (это важнее всего рядом), молчит — можно снять
      act = this.donka.ringing ? { text: 'ДОНКА ЗВЕНИТ — ПОДСЕЧЬ!', short: 'ПОДСЕЧЬ', run: () => this.donkaKey() } : { text: 'СНЯТЬ ДОНКУ', short: 'ДОНКА', run: () => this.donkaKey() };
    } else if (f.troll) act = { text: 'СМОТАТЬ ПРИМАНКУ', short: 'СМОТАТЬ', run: () => this.trollToggle() };
    else if (!f.lineOut && f.state !== 'charge') {
      // друг сидит в своей лодке у настила и ждёт — садимся к нему (свою лодку берут у прилавка будки или когда он отойдёт)
      const rt = ride || boat.active ? null : this.rideTarget(true);
      if (ride) {
        // пассажир: сойти можно у любого причала — когда лодка стоит у него или подошла и не спешит
        let mi = ride.moored;
        if (mi < 0 && Math.abs(ride.v) < 6) {
          const g = ride.vis.group.position;
          MOORINGS.forEach((m, k) => {
            if (Math.hypot(m.x - g.x, m.z - g.z) < 9) mi = k;
          });
        }
        if (mi >= 0) act = { text: `СОЙТИ НА ПРИЧАЛ — ${MOORINGS[mi].name.toUpperCase()}`, short: 'СОЙТИ', run: () => this.leaveRide(mi) };
        else if (f.state === 'idle' && this.trollReady()) act = this.trollAct();
      } else if (rt && rt.seat) act = { text: `СЕСТЬ В ЛОДКУ — ${rt.p.card.name.toUpperCase()}`, short: 'К ДРУГУ', run: () => this.boardRide(rt.p, rt.seat) };
      else if (boat.active) {
        const mi = boat.mooringNear();
        if (meetA) act = meetA;
        else if (mi >= 0) {
          const m = MOORINGS[mi];
          act = m.rent && !boat.away ? { text: 'ВЫЙТИ НА ПИРС', short: 'НА ПИРС' } : { text: `${m.rent && !this.ownBoat() ? 'ПРИЧАЛИТЬ И СДАТЬ ЛОДКУ' : 'ПРИЧАЛИТЬ'} — ${m.name.toUpperCase()}`, short: 'ПРИЧАЛИТЬ' };
          act.run = () => this.dock(mi);
        } else if (f.state === 'idle' && this.trollReady()) act = this.trollAct();
      } else if (look) act = { text: this.shopText(look.id), short: 'СМОТРЕТЬ', run: () => this.openInspect(look.id) };
      else if (hlook) act = { text: this.houseText(hlook), short: 'СМОТРЕТЬ', run: () => this.houseUse(hlook) };
      else if (lhA) act = lhA;
      else if (caveA) act = caveA;
      else if (placeA) act = placeA;
      else if (meetA) act = meetA;
      else if (this.house && this.house.nearSign(pl.x, pl.z) && f.state === 'idle') act = { text: `ДОМИК РЫБАКА — ${fmtCoins(HOME_PRICE.house)} МОНЕТ`, short: 'ДОМИК', run: () => ui.openPanel('home', { tab: 'house' }) };
      // вечер на базе (этап 50в)
      else if (this.dartsOn) act = { text: 'ДАРТС — ЗАКОНЧИТЬ', short: 'ХВАТИТ', run: () => this.endDarts(true) };
      else if (this.guitarOn) act = { text: 'ГИТАРА — ВСТАТЬ', short: 'ВСТАТЬ', run: () => this.endGuitar() };
      else if (f.state === 'idle' && nearOche(pl.x, pl.z)) act = { text: `ДАРТС — ${DARTS_GAME} ДРОТИКОВ`, short: 'ДАРТС', run: () => this.startDarts() };
      else if (f.state === 'idle' && nearFire(pl.x, pl.z) && !(this.kitchen.near(pl.x, pl.z) && this.kitchenFirst(pl))) act = { text: 'ГИТАРА — СЫГРАТЬ У КОСТРА', short: 'ГИТАРА', run: () => this.startGuitar() };
      else if (f.state === 'idle' && nearTable(pl.x, pl.z)) act = { text: 'ДОМИНО — СЫГРАТЬ', short: 'ДОМИНО', run: () => ui.openPanel('domino') };
      else if (this.kitchen.near(pl.x, pl.z) && f.state === 'idle') act = { text: 'КУХНЯ — ПРИГОТОВИТЬ УЛОВ', short: 'КУХНЯ', run: () => ui.openPanel('kitchen') };
      else if (Math.hypot(pl.x - MARKET.x, pl.z - MARKET.z) < MARKET.r) act = { text: 'РЫНОК — ПРОДАТЬ УЛОВ, КУПИТЬ СНАСТИ', short: 'РЫНОК', run: () => ui.openPanel('sell') };
      // собака деда (этап 56): подошла понюхать — можно погладить
      else if (f.state === 'idle' && this.locals.dogNear(pl, this.nowSec())) act = { text: 'ПОГЛАДИТЬ СОБАКУ', short: 'ПОГЛАДИТЬ', run: () => this.petDog() };
      else if (f.state === 'idle' && this.locals.catNear(pl, this.nowSec())) act = { text: 'ПОГЛАДИТЬ КОТА', short: 'ПОГЛАДИТЬ', run: () => this.petCat() };
      // к лодке можно подойти самой, а дома — ещё и к прилавку будки проката
      else if (Math.hypot(pl.x - boat.x, pl.z - boat.z) < 3.6 || Math.hypot(pl.x - MOORINGS[boat.moor].sx, pl.z - MOORINGS[boat.moor].sz) < 2.6 || (boat.moor === 0 && Math.hypot(pl.x - RENT_DESK.x, pl.z - RENT_DESK.z) < RENT_DESK.r)) {
        const price = this.boatPrice();
        // на протоке напрокат дают каноэ, на островках — каяк, у водопадов — пирогу
        const [BOAT, INTO, OWN] = BOAT_WORDS;
        act = boat.rented ? { text: this.ownBoat() && boat.moor === 0 ? `${OWN} — В ПУТЬ` : `СЕСТЬ ${INTO}`, short: INTO, run: () => this.boardBoat() } : { text: `${BOAT} НАПРОКАТ — ${price ? `${price} МОНЕТ` : 'ПЕРВЫЙ ВЫХОД БЕСПЛАТНО'}`, short: BOAT, run: () => this.rentBoat() };
      } else {
        // лодка друга, оставленная у причала (или стоящая у берега): можно сесть и подождать хозяина
        const any = this.rideTarget();
        if (any) act = any.seat ? { text: `СЕСТЬ В ЛОДКУ — ${any.p.card.name.toUpperCase()}`, short: 'К ДРУГУ', run: () => this.boardRide(any.p, any.seat) } : { text: `В ЛОДКЕ НЕТ МЕСТА — ${any.p.card.name.toUpperCase()}`, short: '', run: () => {} };
      }
    }
    const noMouse = !i.grab && !i.touch.on && i.device !== 'pad';
    ui.prompt(noMouse ? 'КЛИКНИТЕ ПО ИГРЕ — ВЗЯТЬ УПРАВЛЕНИЕ' : act ? (i.touch.on ? act.text : `${ui.key('use')} ${act.text}`) : '');
    this.useAct = act;
    if (act && i.hit('KeyE')) act.run();
  }
  /**
   * Маршрут на мини-карте: { pts, len, sail, kind } или null. В лодке: с эхолотом — к ближайшему косяку, с полным садком
   * или из открытого моря — домой, к причалу; пешком с уловом — к торговцу. Путь по воде считает route.js
   * (сетка проходимости готовится понемногу, по три миллисекунды за кадр), пересчёт — не чаще раза в полторы секунды.
   */
  navStep(dt) {
    if (!(this.navReady = routeReady(3))) return null;
    const pl = this.player;
    const p = this.profile;
    const kit = this.fishing.kit;
    if (this.boat.active || this.ride) {
      const full = p.cooler.length >= kit.bagCap;
      let goal = null;
      // этап 63: на буксире — к дому рыбака; с картой из бутылки — к кресту
      const tw = this.boat.active ? this.locals.towedBy(this.me ? this.me.id : 'me') : null;
      const map = p.meets && p.meets.map && p.meets.map.loc === LOC_ID ? p.meets.map : null;
      if (tw) goal = { x: tw.def.home[0], z: tw.def.home[1], kind: 'tow' };
      else if (map && !full && Math.hypot(map.x - pl.x, map.z - pl.z) > 12) goal = { x: map.x, z: map.z, kind: 'treasure' };
      if (!goal && !full && kit.sonar) {
        let bd = Infinity;
        for (const c of this.world.scenery.schools.centers) {
          const d = Math.hypot(c.x - pl.x, c.z - pl.z);
          if (c.on > 0.5 && d < bd) {
            bd = d;
            goal = { x: c.x, z: c.z, kind: 'school' };
          }
        }
        if (goal && bd < 14) return null; // пришли: косяк под бортом
      }
      if (!goal && (full || this.area !== HOME_AREA)) goal = { x: MOORINGS[0].x, z: MOORINGS[0].z, kind: 'home' };
      if (!goal) return null;
      const key = `${goal.kind}|${Math.round(goal.x / 6)}|${Math.round(goal.z / 6)}`;
      this.navT = (this.navT || 0) - dt;
      if (key !== this.navKey || this.navT <= 0) {
        this.navKey = key;
        this.navT = 1.5;
        this.navPath = route(pl.x, pl.z, goal.x, goal.z);
      }
      const r = this.navPath;
      if (!r) return null;
      // между пересчётами линия начинается там, где мы сейчас: пройденные точки отбрасываем
      let i = 1;
      while (i < r.pts.length - 1 && Math.hypot(r.pts[i][0] - pl.x, r.pts[i][1] - pl.z) < 9) i++;
      const pts = [[pl.x, pl.z], ...r.pts.slice(i)];
      let len = 0;
      for (let k = 1; k < pts.length; k++) len += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]);
      return { pts, len, sail: true, kind: goal.kind };
    }
    this.navKey = '';
    if (p.cooler.length && this.area === HOME_AREA) {
      const d = Math.hypot(MARKET.x - pl.x, MARKET.z - pl.z);
      if (d > 7) return { pts: [[pl.x, pl.z], [MARKET.x, MARKET.z]], len: d, sail: false, kind: 'market' };
    }
    return null;
  }

  /** Подсказки управления справа внизу: по строке на действие — что сейчас можно сделать и чем. */
  hints() {
    const ui = this.ui;
    const f = this.fishing;
    const k = (a) => ui.key(a);
    const row = (...r) => r.filter(Boolean).map((t) => `<span>${t}</span>`).join('');
    const pad = this.input.device === 'pad';
    // за штурвалом, пока друг в нашей лодке тянет рыбу с троллинга (этап 54): где рыба и что делать
    const helm = this.helmTarget();
    if (helm && (f.state === 'idle' || f.state === 'wait')) return row(`${esc(helm.name)} тянет рыбу — она ${helm.side}`, helm.away > 1 ? 'Сбавьте ход' : 'Так держать', pad ? `${k('left')} Руль` : '<kbd class="g">A</kbd><kbd class="g">D</kbd> Руль');
    switch (f.state) {
      case 'idle':
        if (this.ride) return row('Вы пассажир', `${k('primary')} Удерживай — заброс, когда лодка стоит`, TROLL_LOCS.has(LOC_ID) && !QUIET && !pad ? '<kbd class="g">L</kbd> Троллинг на ходу' : '');
        // в лавке: товар смотрят, а не забрасывают
        if (!this.boat.active && inHall(this.player.x, this.player.z)) return row(`${k('primary')} или ${k('use')} Посмотреть товар в 3D`, `${k('tackle')} Снасти`, `${k('run')} Бег`);
        // радио (этап 47): в лодке — своё, у прилавка рынка — общее
        if (this.boat.active) return pad ? row(`${k('left')} Ход и руль`, `${k('primary')} Удерживай — заброс`) : row('<kbd class="g">W</kbd><kbd class="g">S</kbd> Ход', '<kbd class="g">A</kbd><kbd class="g">D</kbd> Руль', `${k('primary')} Удерживай — заброс`, TROLL_LOCS.has(LOC_ID) && !QUIET ? '<kbd class="g">L</kbd> Троллинг' : '', '<kbd class="g">N</kbd> Радио');
        if (!pad && !this.input.touch.on && this.radioNear()) return row(`${k('primary')} Удерживай — заброс`, '<kbd class="g">N</kbd> Радио: следующая станция', `${k('tackle')} Снасти`, `${k('run')} Бег`);
        if (this.donka.ringing) return row('Звенит донка!', pad || this.input.touch.on ? `${k('use')} у донки — подсечь` : '<kbd class="g">H</kbd> у донки — подсечь');
        return row(`${k('primary')} Удерживай — заброс`, `${k('tackle')} Снасти`, pad ? '' : '<kbd class="g">Q</kbd> Сменить наживку', pad || this.input.touch.on ? '' : `<kbd class="g">H</kbd> ${this.donka.on ? 'Донка' : 'Поставить донку'}`, `${k('run')} Бег`, pad || this.input.touch.on ? '' : '<kbd class="g">F</kbd> Фото');
      case 'charge': return row('Отпусти — заброс', 'До белой риски — точно в метку');
      case 'cast': return row('Летит…');
      case 'wait':
        if (f.troll) {
          const v = f.trollSpd || 0;
          const ok = v >= 2 && v <= 6;
          return row(`Троллинг: ${v.toFixed(1)} м/с — ${ok ? 'в самый раз' : v < 2 ? 'прибавьте ход' : 'сбавьте ход'}`, this.boat.active ? '<kbd class="g">W</kbd><kbd class="g">S</kbd> Ход' : '', `${k('back')} или <kbd class="g">L</kbd> Смотать`);
        }
        return f.lure ? row(`${k('primary')} Держи — веди приманку`, `${k('back')} Смотать`) : row('Ждём поклёвку', `${k('back')} Смотать`);
      case 'bite': return row(`${k('primary')} Подсекай!`);
      case 'fight':
        if (this.cheats.has('god')) return row(`${k('primary')} Кликай — тянуть`, 'Рыба не сойдёт');
        if (f.trollFight && this.boat.active) return row(`${k('primary')} Мотать`, 'Отпусти — ослабить', '<kbd class="g">A</kbd><kbd class="g">D</kbd> Вести рыбу и руль', '<kbd class="g">S</kbd> Сбавь ход');
        return row(`${k('primary')} Мотать`, 'Отпусти — ослабить', `${k('left')}${pad ? '' : k('right')} Вести`);
      case 'landed': return ''; // что делать с уловом и какими клавишами — написано на самой карточке улова
      default: return '';
    }
  }

  bindTouch() {
    const t = this.input.touch;
    const stick = $('#stick');
    const knob = stick.firstElementChild;
    // внизу слева живёт джойстик: плашка улова и наживки переезжает наверх, под название места (карта и так наверху справа)
    $('.hud-tl').insertBefore($('.tally'), $('#quests'));
    let sid = null;
    let lid = null;
    let lx = 0;
    let ly = 0;
    const move = (e) => {
      for (const c of e.changedTouches) {
        if (c.identifier === sid) {
          const r = stick.getBoundingClientRect();
          let dx = (c.clientX - r.left - r.width / 2) / (r.width / 2);
          let dy = (c.clientY - r.top - r.height / 2) / (r.height / 2);
          const l = Math.hypot(dx, dy);
          if (l > 1) {
            dx /= l;
            dy /= l;
          }
          t.mx = dx;
          t.mz = -dy;
          knob.style.transform = `translate(${dx * 2.6}em,${dy * 2.6}em)`;
          t.run = l > 0.92; // стик до упора — бежим
          stick.classList.toggle('run', t.run);
        } else if (c.identifier === lid) {
          this.input.lookDX += (c.clientX - lx) * 2.4;
          this.input.lookDY += (c.clientY - ly) * 2.4;
          lx = c.clientX;
          ly = c.clientY;
        }
      }
    };
    const drop = (e) => {
      for (const c of e.changedTouches) {
        if (c.identifier === sid) {
          sid = null;
          t.mx = t.mz = 0;
          t.run = false;
          stick.classList.remove('run');
          knob.style.transform = '';
        } else if (c.identifier === lid) lid = null;
      }
    };
    this.touchReset = () => {
      sid = lid = null;
      t.mx = t.mz = 0;
      t.primary = false;
      t.run = false;
      stick.classList.remove('run');
      knob.style.transform = '';
    };
    stick.addEventListener('touchstart', (e) => {
      sid = e.changedTouches[0].identifier;
      move(e);
      e.preventDefault();
    }, { passive: false });
    this.canvas.addEventListener('touchstart', (e) => {
      const c = e.changedTouches[0];
      lid = c.identifier;
      lx = c.clientX;
      ly = c.clientY;
    }, { passive: true });
    addEventListener('touchmove', move, { passive: true });
    addEventListener('touchend', drop);
    addEventListener('touchcancel', drop);
    const hold = (id, down, up) => {
      const b = $(id);
      b.addEventListener('touchstart', (e) => {
        e.preventDefault();
        this.audio.start();
        down();
      }, { passive: false });
      const end = (e) => {
        e.preventDefault();
        up && up();
      };
      b.addEventListener('touchend', end, { passive: false });
      b.addEventListener('touchcancel', end, { passive: false });
    };
    hold('#tAct', () => {
      t.primary = true;
      this.input.pressed.add('Primary');
    }, () => (t.primary = false));
    hold('#tE', () => this.input.pressed.add('KeyE'));
    hold('#tR', () => this.input.pressed.add('KeyR'));
    hold('#tG', () => this.input.pressed.add('KeyG')); // мелочь — чайкам (этап 56)
    hold('#tP', () => this.input.pressed.add('KeyP'));
    hold('#tRp', () => this.startReplay()); // повтор свежего улова (этап 64: и на телефоне)
    hold('#tMenu', () => this.input.pressed.add('Escape'));
    hold('#tSit', () => this.input.pressed.add('KeyX'));
    // жесты: кнопка открывает четыре на выбор (то же, что клавиши 1–4)
    hold('#tEm', () => $('#tEmMenu').classList.toggle('hidden'));
    for (const b of document.querySelectorAll('#tEmMenu button')) {
      b.addEventListener('touchstart', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.input.pressed.add(b.dataset.k);
        $('#tEmMenu').classList.add('hidden');
      }, { passive: false });
    }
    hold('#tChat', () => this.input.pressed.add('Enter'));
    // чип удочки открывает снасти; наживка в плашке улова листается касанием
    $('#hotbar').addEventListener('touchstart', (e) => {
      e.preventDefault();
      this.input.pressed.add('Tab');
    }, { passive: false });
    $('.tally .bait').addEventListener('touchstart', (e) => {
      e.preventDefault();
      this.input.pressed.add('KeyQ');
    }, { passive: false });
    $('#rotate button').addEventListener('click', () => document.body.classList.add('anyway'));
  }
  /**
   * Этап 64: что в «Кино» размывается по собственному движению (gfx.js, velocityPass): [предмет, радиус, м]. Лодки —
   * своя, друзей, жителей, яхты регаты, суда по расписанию; рыба на крючке — когда она над водой (под водой её видно
   * сквозь воду, и размазалась бы вода); в повторе — удилище (взмах заброса) и лодка; пеликан-воришка.
   */
  moverList() {
    const out = (this._movers ||= []);
    out.length = 0;
    const add = (o, r) => {
      if (o && o.parent) out.push([o, r]);
    };
    add(this.boat && this.boat.vis && this.boat.vis.group, 6);
    for (const p of this.players.values()) if (p.remote && p.remote.boat) add(p.remote.boat.group, 6);
    if (this.regatta && this.regatta.boats) for (const d of this.regatta.boats) add(d.group, 6);
    if (this.locals) for (const f of this.locals.fishers || []) if (f.r && f.r.boat) add(f.r.boat.group, 6);
    const cr = this.world.scenery && this.world.scenery.critters;
    if (cr && cr.movers) for (const o of cr.movers()) add(o, 16);
    const f = this.fishing;
    if (f.fish && f.state === 'fight' && f.fish.position.y > 0.05) add(f.fish, 2.5);
    const c = this.cut;
    if (c && c.puppet) {
      const ch = c.puppet.char;
      add(ch && ch.rod && ch.rod.group, 3);
      add(c.puppet.boat && c.puppet.boat.group, 6);
    }
    const bird = this.meets && this.meets.bird;
    if (bird && bird.mesh) add(bird.mesh, 2);
    return out;
  }
  /** Сенсорные кнопки: только в бухте и только те, что сейчас нужны. */
  touchUi() {
    const f = this.fishing;
    const ui = this.ui;
    const show = this.state === 'world' && !ui.panel && !ui.chatOpen && !this.cut && !this.photo;
    const st = show ? f.state : 'off';
    const act = show && this.useAct ? this.useAct.short : '';
    const inBoat = this.boat.active || !!this.ride;
    const gull = st === 'landed' && this.gullsOk(f.catch); // этап 56: мелочь можно бросить чайкам
    const key = `${st}|${f.lure ? 1 : 0}|${act}|${this.solo ? 1 : 0}|${this.player.sit ? 1 : 0}|${inBoat ? 1 : 0}|${gull ? 1 : 0}`;
    if (key === this.touchKey) return;
    this.touchKey = key;
    $('#touch').classList.toggle('hidden', !show);
    if (!show) return this.touchReset();
    $('#tAct').textContent = { idle: 'ЗАБРОС', charge: 'ОТПУСТИ', cast: '…', wait: f.lure ? 'ВЕДИ' : 'ЖДЁМ', bite: 'ПОДСЕКАЙ', fight: 'МОТАЙ', landed: 'В САДОК' }[st] || 'ЗАБРОС';
    $('#tAct').classList.toggle('dim', st === 'cast' || (st === 'wait' && !f.lure));
    $('#tAct').classList.toggle('go', st === 'bite');
    $('#tR').textContent = st === 'landed' ? 'ОТПУСТИТЬ' : 'СМОТАТЬ';
    $('#tR').classList.toggle('hidden', st !== 'landed' && st !== 'wait');
    $('#tP').classList.toggle('hidden', st !== 'landed');
    $('#tRp').classList.toggle('hidden', st !== 'landed');
    $('#tG').classList.toggle('hidden', !gull);
    $('#tE').classList.toggle('hidden', !(act && st === 'idle'));
    if (act) $('#tE').textContent = act;
    $('#tSit').classList.toggle('hidden', st !== 'idle' || !!act || inBoat);
    $('#tEm').classList.toggle('hidden', st !== 'idle' || !!act || inBoat);
    $('#tEmMenu').classList.add('hidden');
    $('#tSit').textContent = this.player.sit ? 'ВСТАТЬ' : 'СЕСТЬ';
    $('#tChat').classList.toggle('hidden', this.solo || st === 'fight' || st === 'landed');
    $('#hotbar').classList.toggle('hidden', st === 'fight' || st === 'charge');
    $('#stick').classList.toggle('steer', st === 'fight');
  }

  // ───── главный цикл ─────
  frame(now) {
    if (!this.manual) requestAnimationFrame((t) => this.frame(t)); // при замерах кадры идут по команде, а не по часам экрана
    // «Кино» — 30 кадров в секунду: лишние кадры экрана пропускаем (kinoSkip в util.js)
    if (this.gfx.cinema && !this.manual && kinoSkip(this.kinoClock, now)) return;
    const frameT0 = performance.now();
    const rawMs = now - this.last;
    // «стоп-кадр»: на подсечке время на миг замирает, а когда рыба выходит из воды — течёт медленнее
    let slow = 1;
    if (this.hitT > 0) {
      this.hitT -= Math.min(0.1, rawMs / 1000);
      slow = this.hitK;
    }
    const dt = Math.max(0, Math.min(0.1, rawMs / 1000)) * this.timeScale * slow;
    this.last = now;
    this.lightTick(now); // карта света базы, если её ещё нет (lightmap.js)
    // стеклянные панели размывают картинку под собой только там, где на это есть запас: на «высоком» качестве и не на телефоне
    const blur = this.gfx.quality === 'high' && !this.input.touch.on;
    if (blur !== this.blurOn) document.body.classList.toggle('blur', (this.blurOn = blur));
    // под открытым меню игра размыта — надписи и панели читаются на любом фоне; на «низком» качестве размытия нет, фон там просто темнее
    const veil = this.gfx.quality !== 'low';
    if (veil !== this.veilOn) document.body.classList.toggle('veil', (this.veilOn = veil));
    if (this.scaleNext) {
      // Разрешение меняем здесь, до отрисовки. Смена размера стирает холст: если менять после отрисовки (так делал
      // автоподбор — в конце кадра), на экран уходит пустой кадр — чёрная вспышка.
      const k = this.scaleNext;
      this.scaleNext = 0;
      if (this.gfx.setScale(k)) this.saveAuto();
    }
    if (this.gfx.resize()) {
      this.camera.aspect = this.gfx.w / this.gfx.h;
      this.camera.updateProjectionMatrix();
      this.fishing.line.resize(this.gfx.w, this.gfx.h);
      this.donka.resize(this.gfx.w, this.gfx.h);
      this.vm.hangLine.resize(this.gfx.w, this.gfx.h);
      for (const p of this.players.values()) p.remote.line.resize(this.gfx.w, this.gfx.h);
      this.locals.resize(this.gfx.w, this.gfx.h);
    }
    const i = this.input;
    i.poll();
    this.frameNo++;
    const pnow = performance.now() / 1000;
    const T = this.nowSec();
    // Заставка и лобби — всегда в золотой час, как на макетах меню: низкое тёплое солнце, длинные тени. Часы самой
    // рыбалки идут своим чередом; смену света при входе в бухту прикрывает короткое затемнение (ui.dip).
    this.hours = this.fixedHour != null ? this.fixedHour : this.state === 'world' ? clockHours(T, LOC.start ?? 8, LOC.dayShare) : MENU_HOUR + 0.12 * Math.sin(now * 0.00002);
    // погода: на заставке всегда ясно; при входе в бухту ставится сразу, дальше меняется плавно
    const wx = (this.weather = this.state === 'title' ? weatherAt('title', 0) : weatherAt(this.seed, Math.max(0, T), this.forceWx));
    this.world.setWeather(wx, this.wxSeed === this.seed ? dt : 0);
    this.wxSeed = this.seed;
    this.audio.rain(wx.rain, wx.wind, wx.storm);
    // гроза: молнии — по общему расписанию комнаты (у всех в один миг и в одной стороне), гром — позже, по расстоянию
    if (this.state === 'world' && wx.storm > 0.5 && !this.world.flashHold) {
      const n = Math.floor(Math.max(0, T) / BOLT_SLOT);
      if (n !== this.boltN) {
        this.boltN = n;
        this.boltNext = boltAt(this.seed, n);
      }
      if (this.boltNext && T >= this.boltNext.t) {
        this.strike(this.boltNext);
        this.boltNext = null;
      }
    } else this.boltNext = null;
    this.audio.wet = wx.rain;
    this.world.setClock(this.hours);
    heroRim.uRimCol.value.copy(this.world.rim);
    heroRim.uRimDir.value.copy(this.world.lightDir).transformDirection(this.camera.matrixWorldInverse);
    this.fx.setLight(1 - this.world.night); // ночью брызги и пена не светятся белым
    // вспышка молнии на миг высвечивает и отражения: лак лодки, катушку, мокрую рыбу
    setEnvLight((0.22 + 0.78 * (1 - this.world.night)) * (1 + 2.2 * (this.world.flash ? this.world.flash.k : 0)));
    this.gfx.adaptHold = !!this.world.flash && this.world.flash.k > 0.03; // вспышка не переучивает глаз (gfx.js, ADAPT)
    this.gfx.adaptK = this.world.adaptK || 0.4;
    {
      // этап 45: одежда героев мокнет в дождь (за полминуты), под навесом — нет; без дождя сохнет — на солнце
      // за пару минут, в пасмурно и ночью дольше (hero.js, HERO_WET)
      const W = this.world.wx;
      const pl = this.player;
      const dry = roofAt(pl.x, pl.y + 1.2, pl.z) > 0.5;
      const dtw = Math.min(0.1, rawMs / 1000);
      const v = HERO_WET.value;
      if (this.wetDemo != null) HERO_WET.value = this.wetDemo; // для проверок и снимков
      else if (W.rain > 0.1 && !dry) HERO_WET.value = Math.min(1, v + dtw * 0.035 * W.rain);
      else HERO_WET.value = Math.max(0, v - dtw * (0.004 + 0.01 * (this.world.atmo ? this.world.atmo.sunK || 0 : 0)));
    }
    {
      // этап 64: ветер в одежде (hero.js, HERO_WIND) — та же сила и сторона, что у флагов и белья на верёвке; в комнатах,
      // в лавке, в домике и в хижине — тихо (под навесами базы ветер гасит сам шейдер — по карте света)
      const c = this.camera.position;
      const inside = this.state === 'world' && (this.roomAt(c.x, c.z) > 0 || !!this.player.room || (HUT && hutInside(c.x, c.z)));
      HERO_WIND.value.set(Math.cos(flagWind.dir), -Math.sin(flagWind.dir), inside || this.windOff ? 0 : this.windDemo != null ? this.windDemo : flagWind.k, T % 3600);
    }
    this.audio.night = this.world.night;
    this.audio.hours = this.hours;
    this.cheats.sync(); // покупки платятся сперва монетами «Богатейшего»
    // заставка играет на главном экране и пока команда собирается; в мире — музыка локации (и боя, см. ниже)
    if (this.state !== 'world') this.audio.musicScene({ menu: true, fight: false });
    else this.audio.musicScene({ menu: false });
    const tw = this.state === 'title' ? now / 1000 : T;
    const cam = this.camera;
    const ui = this.ui;

    const boat = this.boat;
    if (this.state === 'world') {
      // ── кино и фоторежим (этап 39) ──
      const dt0 = Math.max(0, Math.min(0.1, rawMs / 1000)); // время кадра без ускорения и «стоп-кадра»
      if (ui.panel) {
        // открылось меню — кадр «кино» и фоторежим кончаются
        if (this.cut) this.cutEnd();
        if (this.photo) this.photoEnd();
      }
      // трофей уже в руках — кадр со стороны (если «кино» включено)
      if (this.shotIn) {
        this.shotIn = Math.max(0.001, this.shotIn - dt0);
        if (this.fishing.state !== 'landed') this.shotIn = 0;
        else if (this.shotIn <= 0.001 && !this.fishing.fly) {
          this.shotIn = 0;
          if (this.cine) this.startShot();
        }
      }
      if (this.cutQuiet > 0) this.cutQuiet -= dt0;
      const inPhoto = this.photoFrame(dt0); // фоторежим забирает управление себе
      // идёт облёт (или его только что пропустили нажатием): нажатия до игры не доходят
      const mute = (!!this.cut && this.cut.kind === 'intro') || this.cutQuiet > 0;
      if (mute) {
        i.pressed.clear();
        i.primary = false;
      }
      if (this.cut || mute) i.lookDX = i.lookDY = 0; // пока камера ведёт сама, взгляд игрока стоит
      if (!inPhoto && !mute) this.worldKeys();
      const f = this.fishing;
      // на троллинге и в бою с рыбой, взятой на троллинге, лодку можно вести (этап 54): рулевой подворачивает за рыбой
      const helm = f.troll || (f.trollFight && f.state === 'fight');
      const free = (!f.lineOut || helm) && !ui.panel && !inPhoto && !this.cut && !mute;
      // лодка: сначала ход и качка, потом камера садится на банку
      if (boat.active) {
        boat.drive(dt, free ? i.moveZ * (f.troll ? TROLL_THROTTLE : 1) : 0, free ? i.moveX : 0, f.lineOut && !helm);
        if (!boat.away && Math.hypot(boat.x - MOORINGS[0].x, boat.z - MOORINGS[0].z) > 14) boat.away = true;
      }
      boat.update(dt, tw);
      if (this.ride) this.rideStep(dt, pnow, tw);
      // мотор слышно и пассажиру — пока хозяин в лодке
      // у вёсельной лодки, каяка, пироги и каноэ мотора нет: слышны только гребки
      const goK = boat.active ? Math.abs(boat.k) : this.ride && this.ride.moored < 0 ? Math.abs(this.ride.k) : -1;
      this.audio.motor(QUIET ? -1 : goK);
      if (QUIET) this.strokes(dt, goK);
      this.hearBoats();
      // в лодке время от времени поскрипывает дерево
      if (boat.active || this.ride) {
        this.creakT = (this.creakT || 4) - dt;
        if (this.creakT <= 0) {
          this.creakT = 5 + Math.random() * 10;
          this.audio.creak();
        }
      }
      // звуки мест: водопады на острове с маяком и костёр на Пальмовом — слышны вблизи, с той стороны, где они есть
      {
        const pl = this.player;
        const hear = (name, x, z, far, vol) => {
          const dx = x - pl.x, dz = z - pl.z;
          const d = Math.hypot(dx, dz);
          // взгляд игрока — вдоль (−sin yaw, −cos yaw); справа от него — (cos yaw, −sin yaw)
          this.audio.place(name, d, far, vol, d > 0.01 ? (dx * Math.cos(pl.yaw) - dz * Math.sin(pl.yaw)) / d : 0);
        };
        // (водопады есть не на каждой локации)
        if (FALLS.length) {
          const fall = FALLS.reduce((a, b) => (Math.hypot(a.bx - pl.x, a.bz - pl.z) < Math.hypot(b.bx - pl.x, b.bz - pl.z) ? a : b));
          hear('waterfall', fall.bx, fall.bz, 60, 0.55);
        }
        // огонь: костёр или кухня базы (пока на ней готовится) — что ближе
        const kf = this.kitchen.firePos();
        const fire = kf && Math.hypot(kf.x - pl.x, kf.z - pl.z) < Math.hypot(CAMPFIRE.x - pl.x, CAMPFIRE.z - pl.z) ? kf : CAMPFIRE;
        hear('fire', fire.x, fire.z, 16, fire === kf ? 0.42 : 0.5);
        // чайки над морским косяком: чем ближе стая, тем чаще и громче крики — и с той стороны, где она кружит
        this.flockT = (this.flockT || 2) - dt;
        if (this.flockT <= 0) {
          let best = null, bd = FLOCK_FAR;
          for (const c of this.world.scenery.schools.sea) {
            const d = Math.hypot(c.x - pl.x, c.z - pl.z);
            if (c.on > 0.5 && d < bd) {
              bd = d;
              best = c;
            }
          }
          const k = best ? 1 - bd / FLOCK_FAR : 0;
          this.flockT = best ? 0.9 + Math.random() * 3.2 * (1.25 - k) : 1.5;
          if (best) this.audio.gullAt((0.05 + 0.2 * k * k) * (1 - 0.7 * this.world.night), bd > 0.01 ? (((best.x - pl.x) * Math.cos(pl.yaw) - (best.z - pl.z) * Math.sin(pl.yaw)) / bd) * 0.8 : 0);
          // дельфины рядом: скажем об этом один раз за игру
          if (!this.dolphinsSeen && this.fauna.dolphins.state(Math.max(0, T)).pods.some((q) => Math.hypot(q.x - pl.x, q.z - pl.z) < 75)) {
            this.dolphinsSeen = true;
            ui.toast('Рядом дельфины: стаи ходят по открытому морю своей дорогой', 'gold', 5200);
          }
        }
      }
      if (!ui.panel || !this.editing) {
        const noLook = !!ui.panel;
        if (noLook) i.lookDX = i.lookDY = 0;
        {
          // взгляд собирается на рыбе: при вываживании поле зрения чуть уже, в рывке — ещё; при замахе — тоже немного
          const ft = f.state === 'fight' ? f.fight : null;
          const want = ft ? 5 + (ft.phase === 'run' ? 3 : 0) + (ft.T > 0.78 ? 2 : 0) : f.state === 'charge' ? 3 * f.power : f.state === 'bite' ? 2 : 0;
          this.player.zoom = damp(this.player.zoom || 0, want, f.state === 'fight' ? 4 : 7, dt);
          // …и сам держится на ней, пока игрок не ведёт мышью: рыба — левее середины кадра, удилище с катушкой её не закрывают
          if (ft && settings.follow !== false && !noLook) {
            if (Math.abs(i.lookDX) + Math.abs(i.lookDY) > 0.6) this.followT = 1.3;
            else this.followT = Math.max(0, (this.followT || 0) - dt);
            if (!this.followT) {
              const pl = this.player;
              const dx = f.bx - pl.x;
              const dz = f.bz - pl.z;
              const k = 1 - Math.exp(-(ft.phase === 'run' ? 2.6 : 1.8) * dt);
              pl.yaw += angDiff(pl.yaw, Math.atan2(-dx, -dz) - 0.22) * k;
              pl.pitch += (clamp(-Math.atan2(cam.position.y, Math.hypot(dx, dz)), -0.85, 0.1) - pl.pitch) * k;
            }
          } else this.followT = 0.4; // после подсечки — короткая пауза, потом взгляд идёт к рыбе
          if (this.lookUp > 0) {
            // улов показываем на фоне моря и неба, а не досок под ногами; повёл мышью — дальше игрок смотрит сам
            this.lookUp = f.state !== 'landed' || Math.abs(i.lookDX) + Math.abs(i.lookDY) > 0.6 ? 0 : this.lookUp - dt;
            const pl = this.player;
            if (pl.pitch < -0.08) pl.pitch += (-0.05 - pl.pitch) * (1 - Math.exp(-5 * dt));
          }
        }
        this.player.update(dt, i, free);
        // кадр «кино» и фоторежим ставят камеру сами — сразу после камеры игрока: всё, что дальше считается
        // от камеры (имена друзей над головами, вода, небо), сойдётся с картинкой
        // геймпад: клавиш нет — кадр «кино» (облёт, трофей, повтор) пропускает любая кнопка (этап 64)
        if (this.cut && this.input.pad.any && this.cut.t >= 0.4) this.cutEnd(true);
        if (this.cut) this.cutFrame(dt0, tw);
        else if (this.photo) this.photoCam();
        FLOAT_VIEW.set(this.player.x, 0, this.player.z); // поплавки вдали — не мельче точки (gear3d.js: floatScale)
        // открытка открыта — улов ждёт в руках (иначе через девять секунд ушёл бы в садок сам, пока игрок её разглядывает)
        if (f.state === 'landed' && this.ui.panel === 'card') f.landT = Math.min(f.landT, 1.5);
        f.update(dt, tw, i, this.player);
        // донка: после боя рыбы с донки удилище возвращается на рогульку
        if (this.donka.inHand && f.state === 'idle') this.donka.hold(false);
        this.donka.update(dt, tw, this.camera.position);
        if (this.player.room) this.player.room.keepHidden(ENV); // в комнате: оболочку дома не видно (этап 62)
        // кухня базы: огонь и рыба на решётке; раз в секунду — что готово, силы от еды, заказы нового дня
        const kj = this.profile.kitchen;
        this.kitchen.update(dt, tw, kj, kj && kj.grill ? kj.grill.sp : null);
        this.lifeT = (this.lifeT || 0) - dt0;
        if (this.lifeT <= 0) {
          this.lifeT = 1;
          this.lifeTick();
          this.houseTick();
          this.placeTick();
          this.story.tick();
        }
        this.sonarStep(dt0);
        this.beasts.update(dt, tw);
        const v = f.view();
        v.speed = this.player.speed;
        v.steer = i.steer;
        v.lookDX = i.lookDX;
        v.lookDY = i.lookDY;
        v.stow = f.state === 'idle' && !this.boat.active && !this.ride && (this.roomAt(this.player.x, this.player.z) || this.dartsOn || this.guitarOn || this.player.crouch > 0) ? 1 : 0; // в лавке, в домике, в дартс, с гитарой и пока гладим собаку удочка опущена
        this.vm.update(dt, v);
      }
      // Свои руки и удочка нарисованы в том же кадре, что и мир: луч отражения в воде (gfx.js, water.js) их пропускает —
      // всё, что ближе дальнего конца удочки (с запасом; висящая на леске рыба — в двух метрах).
      this.gfx.vmNear = this.vm.root.visible && this.vm.rod ? Math.max(2.6, -this.vm.tipWorld(_vmTip).applyMatrix4(this.camera.matrixWorldInverse).z + 0.35) : 0;
      // HUD
      ui.setHints(this.hints());
      ui.clock(this.hours);
      ui.compass(this.player.yaw);
      const kit = f.kit;
      {
        // вышли за край карты бухты — показываем всё море; обратно переключаемся с запасом, чтобы карта не мигала на границе
        const pl = this.player;
        const mg = this.mapSea ? 8 : 0;
        this.mapSea = pl.x < MAP_VIEW.x0 + mg || pl.x > MAP_VIEW.x1 - mg || pl.z < MAP_VIEW.z0 + mg || pl.z > MAP_VIEW.z1 - mg;
        ui.minimap(pl, [...this.players.values()].filter((p) => p.mode === 'world' && p.st).map((p) => ({ x: p.st[S.X], z: p.st[S.Z], slot: p.slot })), kit.sonar ? this.world.scenery.schools.centers : null, this.mapSea ? SEA_VIEW : MAP_VIEW, boat.rented && !boat.active ? boat : null, this.navStep(dt), this.mapMarks());
      }
      const aim = f.aim;
      // в лавке, в домике, в дартс и с гитарой метки заброса нет; в избушке, трюме и хижине Ирмы — тоже (этап 62)
      const shopHall = (!this.boat.active && !this.ride && (this.roomAt(this.player.x, this.player.z) > 0 || this.player.room || (HUT && hutInside(this.player.x, this.player.z)))) || this.dartsOn || this.guitarOn;
      if (!ui.panel && !shopHall && ((f.state === 'idle' && i.enabled && (i.grab || i.touch.on)) || f.state === 'charge')) {
        v3.set(aim.x, 0.05, aim.z).project(cam);
        ui.castMark({ x: (v3.x * 0.5 + 0.5) * this.gfx.w, y: (-v3.y * 0.5 + 0.5) * this.gfx.h, ok: aim.ok, hot: aim.spot && aim.spot.hot, clamped: aim.clamped, dist: aim.dist, zone: aim.spot ? zoneInfo(aim.spot.zone, LOC_ID).name : '', depth: aim.spot ? aim.spot.depth : 0, act: aim.act, who: aim.who });
      } else ui.castMark(null);
      ui.power(f.state === 'charge' ? f.power : null, aim.dist / kit.cast);
      $('#cross').className = this.cut || (!i.grab && !i.touch.on) ? 'off' : f.state === 'idle' && !aim.ok ? 'bad' : '';
      // друг рядом с пустыми руками: на полосе пути — отметка «подсак с 70 %», и один раз за бой — подсказка
      if (f.state === 'fight' && !this.solo) {
        this.helpT = (this.helpT || 0) - dt;
        if (this.helpT <= 0) {
          this.helpT = 0.4;
          const me = this.player;
          let near = null;
          for (const p of this.players.values()) {
            const st = p.st;
            if (p.mode === 'world' && st && (st[S.FS] | 0) === 0 && (st[S.BOAT] | 0) !== 1 && Math.hypot(st[S.X] - me.x, st[S.Z] - me.z) < ASSIST_REACH) near = p;
          }
          this.helperNear = near;
          if (near && this.helpFight !== f.fight && !f.fight.junk) {
            this.helpFight = f.fight;
            ui.toast(f.fight.giant ? `${near.card.name} рядом — с ${Math.round(ASSIST_GIANT * 100)} % пути возьмёт гиганта багром` : `${near.card.name} рядом — с ${Math.round(ASSIST_AT * 100)} % пути возьмёт рыбу подсаком`, '', 3200);
          }
        }
      } else this.helperNear = null;
      ui.fight(f.state === 'fight' ? f.fight : f.state === 'beast' ? Object.assign(this.beastFight || (this.beastFight = {}), f.fight, { p: this.beasts.b ? this.beasts.b.P : 0 }) : null, i.steer);
      // музыка слушает игру: вываживание — пульс, тугая леска — тревога, легенда — минор, ночь и дождь — тише и реже
      this.audio.mood({ fight: f.state === 'fight' ? 1 : 0, tension: f.fight ? f.fight.T : 0, run: f.fight && f.fight.phase === 'run' ? 1 : 0, boss: f.fight ? f.fight.bossMax : 0, night: this.world.night, rain: wx.rain });
      // записанная музыка боя: свой бой с гигантом или легендой, общий бой с чудищем — и у тех, кто рядом смотрит
      if (f.state === 'beast') this.audio.bigFight = true;
      else if (f.state !== 'fight') this.audio.bigFight = false;
      this.audio.musicScene({ fight: f.state === 'beast' || (f.state === 'fight' && !!this.bigFight) || this.beasts.fightNear(this.player.x, this.player.z) });
      // фрикцион трещит, когда рыба в рывке стягивает леску
      this.audio.drag(f.state === 'fight' && f.fight.phase === 'run' ? (i.hold ? 0.45 : 1) : 0);
      if (f.state === 'fight') {
        this.audio.strain(f.fight.T);
        if (f.fight.T > 0.78) this.player.shake = Math.max(this.player.shake, 0.5);
        if (i.hold) {
          this.tickT = (this.tickT || 0) - dt;
          if (this.tickT <= 0) {
            this.tickT = 0.07;
            this.audio.tick();
          }
        }
      } else if (f.state === 'wait' && f.reeling) {
        this.tickT = (this.tickT || 0) - dt;
        if (this.tickT <= 0) {
          this.tickT = 0.11;
          this.audio.tick();
        }
      }
      if (this.emoteT > 0) this.emoteT -= dt;
      // рассылка своего состояния
      this.sendT -= dt;
      if (this.sendT <= 0 && !this.solo && this.net.open) {
        this.sendT = 1 / 12;
        this.net.send({ t: 'st', s: this.myState() });
      }
      // запись для повтора улова: двадцать раз в секунду, пока сам повтор не идёт
      if (pnow - this.replayRec.lastT >= 0.05 && !(this.cut && this.cut.kind === 'replay')) this.replayRec.state(pnow, this.myState());
    } else {
      boat.update(dt, tw);
      if (this.state === 'title' || !this.editing) this.lobbyCamera(dt, now / 1000);
    }
    if (this.editing) this.editCamera(dt);

    // друзья: сначала те, кто сам по себе, потом пассажиры — их сажают в уже поставленную лодку хозяина
    const tags = [];
    const plates = [];
    const showPlates = this.state === 'lobby' && !ui.panel;
    const rideOf = (p) => (p.mode === 'world' && p.st ? p.st[S.RIDE] | 0 : 0);
    const camHall = this.roomAt(cam.position.x, cam.position.z); // камера в лавке или домике: метки тех, кто снаружи, за стенами
    const crew = [...this.players.values()];
    if (crew.some(rideOf)) crew.sort((a, b) => (rideOf(a) ? 1 : 0) - (rideOf(b) ? 1 : 0));
    for (const p of crew) {
      const r = p.remote;
      const vid = this.voice.vidOf(p.id);
      r.talk = vid != null ? this.voice.level(vid) : 0;
      if (p.mode === 'world') {
        const rid = rideOf(p);
        // на что герой друга оборачивается: недавний всплеск, чей-то улов или жест (кроме своего собственного)
        r.look = this.attn && this.attn.until > pnow && this.attn.by !== p.id ? this.attn : null;
        if (r.stamp !== this.frameNo) r.update(dt, pnow, tw, this.fx, !!p.st, rid ? this.rideBoat(rid) : null);
      } else r.lobbyPose(dt, lineX(p.slot), DECK_Y, LINE_Z, (p.slot % 3) + 1);
      if (this.state === 'world' && r.char.group.visible) {
        r.head(v3);
        const d = v3.distanceTo(cam.position);
        v3.project(cam);
        // фигурку друга видно издалека (по ней его и находят), имя — только вблизи; из лавки сквозь стены — не видно
        const gp = r.char.group.position;
        const vis = (cam.reversedDepth ? v3.z > 0 : v3.z < 1) && d < 170 && Math.abs(v3.x) < 1.1 && Math.abs(v3.y) < 1.1 && (!camHall || this.roomAt(gp.x, gp.z) === camHall);
        tags.push({ id: p.id, x: (v3.x * 0.5 + 0.5) * this.gfx.w, y: (-v3.y * 0.5 + 0.5) * this.gfx.h, name: p.card.name, slot: p.slot, talk: r.talk > 0.08, say: r.sayT > 0 ? r.say : '', raw: !!r.sayRaw, vis, far: d > 42, scale: clamp(1.25 - d / 40, 0.62, 1.1) });
      } else if (showPlates && p.mode !== 'world') {
        v3.set(lineX(p.slot), DECK_Y - 0.04, LINE_Z).project(cam);
        plates.push({ id: p.id, x: (v3.x * 0.5 + 0.5) * this.gfx.w, y: (-v3.y * 0.5 + 0.5) * this.gfx.h, name: p.card.name, slot: p.slot, host: p.id === this.hostId, mode: p.mode, talk: r.talk > 0.08 });
      }
    }
    if (this.state === 'world') {
      // дед Матвей и рыбаки в лодках (этап 56): имя вблизи, реплика — над головой; сердечко над собакой, которую гладят
      for (const nt of this.locals.tags(cam, this.gfx.w, this.gfx.h, this.nowSec())) {
        if (camHall) nt.vis = false; // в лавку жители не заходят
        tags.push(nt);
      }
      const vt = this.vendorAI.tag(cam, this.gfx.w, this.gfx.h, camHall, v3); // продавец в зале: имя и что говорит
      if (vt && ui.panel !== 'inspect') tags.push(vt); // в «витрине в 3D» облачко не ложится на вещь
      const rt = this.radioTag(cam, camHall);
      if (rt) tags.push(rt);
      ui.setTags(tags);
    }
    if (i.touch.on) this.touchUi();
    // свой персонаж: в лобби и в редакторе
    if (this.state !== 'world' && (this.cut || this.photo)) {
      // ушли в лобби или на заставку посреди кадра «кино» или фоторежима
      this.cutEnd();
      this.photoEnd();
    }
    const third = this.state === 'world' && this.selfOn && !this.editing; // вид со стороны: кино, фоторежим
    // этап 45: от первого лица, глядя вниз, видно своё тело (у героя сжаты шея с головой и руки — руки от первого лица свои)
    // сидя (в лодке, на краю пирса) плечи тела оказываются прямо под глазами — сжатые в точку руки торчат зубцами:
    // тогда своё тело не рисуем (этап 46)
    // на WebGPU (этап 65) своё тело не рисуем: голову, руки и всё у самых глаз прячет правка шейдера героя (hero.js),
    // а её новый рендерер пока не знает — у края кадра торчали бы плечо и рукав
    const fpBody = FP_BODY && !this.gfx.isGPU && this.state === 'world' && !third && !this.editing && !!this.meChar.hero && !this.player.boat && !this.player.sit;
    const showMe = this.state === 'lobby' || !!this.editing || third;
    this.meChar.setBodyOnly(fpBody);
    if (fpBody !== this.fpBodyOn) {
      // своё тело — только для своей камеры (слой 1): в отражении воды и на открытке безголового тела нет
      this.fpBodyOn = fpBody;
      // тень от тела без головы выглядела бы странно — от первого лица своё тело тени не отбрасывает (как и раньше)
      this.meChar.group.traverse((o) => {
        o.layers.set(fpBody ? 1 : 0);
        if (o.isMesh) o.castShadow = !fpBody;
      });
    }
    if (fpBody) {
      const pl = this.player;
      // своё тело видно, только когда смотришь себе под ноги (круче ~50°), и не на бегу (его жалобы 3 декабря).
      // Глядя вперёд и чуть вниз, от тела в кадр попадали только куски у нижней кромки — рваные края ворота, плеч,
      // бороды, ремни (при широком угле обзора и на бегу — прыгая): там тела нет совсем. Порог с запасом — у
      // границы не мигает
      // строго true/false: three.js прячет объект только при visible === false (undefined — рисует)
      const steep = pl.pitch < -0.9 || (!!this.fpSteep && pl.pitch < -0.85);
      this.fpSteep = steep;
      this.meChar.group.visible = steep && (pl.speed || 0) < 5.4;
      // глядя вниз, тело отходит чуть назад: иначе весь кадр — грудь вплотную к глазам
      // а глядя совсем вниз — ещё дальше: иначе грудь в толстом свитере закрывает кулак рук от первого лица
      const back = (this.fpBack ?? 0.24) * sstep(-0.2, -1.0, pl.pitch) + 0.16 * sstep(-1.0, -1.35, pl.pitch);
      this.meChar.group.position.set(pl.x + Math.sin(pl.yaw) * back, pl.y, pl.z + Math.cos(pl.yaw) * back);
      this.meChar.group.rotation.y = pl.yaw + Math.PI;
      this.meChar.update(dt, { speed: pl.speed || 0, mode: 'idle', sit: !!pl.sit, dangle: !!pl.dangle, pitch: 0, noClips: true, armsDown: sstep(0.6, 2.6, pl.speed || 0) });
      // на ходу корпус тела — прямо, руки висят (armsDown): записанный бег клонил корпус и выносил плечи под глаза
      // удочка в руке тела не нужна: от первого лица своя, в руках у камеры. Раньше её прятала сжатая в точку рука;
      // кости больше не сжимаются — прячем саму (после update: он сам решает, видна ли удочка)
      if (this.meChar.rod) this.meChar.rod.group.visible = false;
      this.selfFish(null); // и улов в кулаке тела (с кадра «со стороны») — тоже
    }
    if (this.meChar.hero) this.meChar.hero.setFP(fpBody ? this.camera.position : null);
    this.fillK = damp(this.fillK, showMe && !third ? (this.world.night > 0.5 ? 0.55 : 1.0) : 0, 6, dt); // в кадре со стороны свет — как есть
    this.world.scenery.lights.update(this.camera.position, dt, this.fillK);
    if (!fpBody) this.meChar.group.visible = showMe;
    if (showMe) {
      if (this.state === 'lobby') this.meChar.group.position.set(lineX(this.me.slot), DECK_Y, LINE_Z);
      this.meChar.group.rotation.y = this.editing ? this.editYaw + (this.state === 'world' ? this.editBase + Math.PI : 0) : third ? this.player.yaw + Math.PI : 0;
      // в редакторе удочку убираем, чтобы не закрывала лицо
      if (this.meChar.rod) this.meChar.rod.group.visible = !this.editing;
      if (third) {
        // герой стоит там, где игрок, и в его позе: с удочкой или с уловом в поднятой руке (как видят друзья — remote.js)
        const pl = this.player;
        const fs = this.fishing;
        const landed = fs.state === 'landed' && !fs.fly && !!fs.catch && !!FISH_BY_ID[fs.catch.sp];
        this.meChar.group.position.set(pl.x, pl.y, pl.z);
        this.selfFish(landed ? fs.catch : (this.selfDemo && this.selfDemo.fish) || null);
        if (this.selfHeld) this.selfHeld.rotation.x = Math.sin(now * 0.009) * 0.25; // рыба в руке бьётся
        const stSelf = {
          speed: 0, mode: landed ? 'landed' : 'hold', sit: !!pl.sit, dangle: !!pl.dangle, pitch: pl.pitch, talk: this.voice.state.selfSpeaking ? 0.5 : 0,
          ground: pl.boat ? null : standY, boat: !!pl.boat, // этап 55: стопы по земле, в лодке — на дне
          emote: this.emoteT > 0 ? this.emote : null, emoteAge: this.emoteT > 0 ? emoteDur(this.emote) - this.emoteT : 0, emoteN: this.danceN || 0
        };
        if (this.selfDemo) Object.assign(stSelf, this.selfDemo); // для проверок и снимков: заброс, улов и прочее со стороны
        this.meChar.update(dt, stSelf);
        // снасть без заброса висит под кончиком удочки героя (fishing.js: hangTackle) — со следующего кадра, когда поза уже стоит
        if (!this.selfReady) {
          this.selfReady = true;
          fs.hanger.reset();
        }
        fs.tipFrom = this.meChar.rod ? this.selfTip : null;
        fs.dripFrom = this.selfHeld ? this.selfDrip : null;
      } else this.meChar.update(dt, { mode: this.editing ? 'idle' : 'hold', variant: this.editing ? 0 : 1, talk: this.voice.state.selfSpeaking ? 0.5 : 0 });
      // табличка под ногами нужна, чтобы отличать своих в строю; когда рыбак один, она лишняя
      if (showPlates && !this.solo) {
        v3.set(lineX(this.me.slot), DECK_Y - 0.04, LINE_Z).project(cam);
        plates.push({ id: 0, x: (v3.x * 0.5 + 0.5) * this.gfx.w, y: (-v3.y * 0.5 + 0.5) * this.gfx.h, name: this.profile.name, slot: this.me.slot, host: this.me.id === this.hostId && !this.solo, me: true, mode: 'lobby', talk: this.voice.state.selfSpeaking });
      }
    }
    ui.setPlates(showPlates ? plates : []);
    // турнир: отсчёт, табло, конец заплыва в одиночку
    if (this.tour) {
      const t = this.tour;
      const tn = this.tourNow();
      if (!t.begun && tn >= t.start) {
        t.begun = true;
        if (this.state === 'world') {
          ui.banner('ТУРНИР НАЧАЛСЯ!', 'cy', 1800);
          this.audio.horn();
        }
      }
      if (t.solo && tn >= t.end) this.endTour(null);
      else if (this.state === 'world') {
        const left = Math.ceil((tn < t.start ? t.start - tn : t.end - tn) / 1000);
        const key = `${t.id}|${tn < t.start ? 'pre' : 'on'}|${left}`;
        if (key !== this.tourKey) {
          this.tourKey = key;
          ui.tourHud(t, tn, this.me.id);
        }
      }
    }
    if (this.state === 'world' && (this.crewT = (this.crewT || 0) - dt) <= 0) {
      this.crewT = 0.25;
      ui.setCrew(this.roster());
      this.market();
      // погода в углу экрана и в ленте; новые задания, если наступила полночь
      ui.weather(wx);
      if (wx.kind !== this.wxKind) {
        const add = Math.round((WEATHER[wx.kind].bite - 1) * 100);
        if (this.wxKind) ui.feed({ clear: 'Распогодилось — снова солнце', cloudy: `Небо затянуло. Рыба берёт охотнее: клёв <b class="y">+${add}%</b>`, rain: `Пошёл дождь. В дождь клюёт лучше всего: <b class="y">+${add}%</b>`, storm: `Гроза! Клюёт как в ливень: <b class="y">+${add}%</b>`, fog: `${LOC.say.fog}. Клёв <b class="y">+${add}%</b>` }[wx.kind]);
        this.wxKind = wx.kind;
      }
      if ((this.questT = (this.questT || 0) + 1) % 120 === 0 && this.syncQuests()) ui.toast('Новый день — новые задания (клавиша K)', 'gold', 4000);
      // где мы: подпись в углу и подсказка, чем место интересно (один раз)
      const area = this.areaAt(this.player.x, this.player.z);
      if (area !== this.area) {
        this.area = area;
        $('#locName').textContent = AREAS[area][0];
        this.areaSeen = this.areaSeen || new Set([HOME_AREA]);
        if (!this.areaSeen.has(area)) {
          this.areaSeen.add(area);
          ui.toast(AREAS[area][1], 'gold', 5200);
        }
      }
    }
    {
      // Продавец (этап «Продавец», vendor.js): в зале лавки покупатель — выходит к нему через служебную дверь и
      // показывает товар; пусто — стоит у окна прилавка, как раньше (дальше в этом блоке).
      const v = this.vendor;
      const vp = v.group.position;
      const pl = this.player;
      const sh = this.world.scenery.shop;
      const va = this.vendorAI;
      const mk = this.state === 'world' && (ui.panel === 'sell' || ui.panel === 'shop');
      const plHall = this.state === 'world' && !this.boat.active && !this.ride && inHall(pl.x, pl.z);
      let vs = null;
      if (sh && this.state === 'world' && !this.vendorDemo) {
        const me = (this._vMe ||= { x: 0, z: 0 });
        me.x = pl.x;
        me.z = pl.z;
        me.in = plHall;
        me.fx = -Math.sin(pl.yaw);
        me.fz = -Math.cos(pl.yaw);
        const ppl = (this._vPpl ||= []);
        ppl.length = 0;
        ppl.push(me);
        for (const p of this.players.values()) if (p.mode === 'world') ppl.push(p.remote.char.group.position);
        vs = va.update(dt, { me, people: ppl, look: this.shopLook, market: mk && !plHall, nearMarket: Math.hypot(pl.x - MARKET.x, pl.z - MARKET.z) < MARKET.r + 1, p: this.profile, shop: sh, hi: () => this.locals.voice(`vendor-${LOC_ID}-hi-0`, va.x, va.z) });
      }
      else if (va.mode !== 'win') va.reset(); // ушли из мира — продавец снова за прилавком
      if (sh) sh.vendorAt = vs ? va : null;
      vp.set(va.x, DECK_Y, va.z); // у окна — на своём месте
      v.group.rotation.y = va.yaw;
      if (vs) {
        v.update(dt, vs);
        va.post(dt);
        this.vendorHead = 0;
        this.vendorPanel = mk;
        this.vendorHiT = 0;
      } else {
      // Скупщик замечает игрока: провожает его взглядом, а подошедшему машет рукой (не чаще раза в сорок секунд).
      // Игрок в зале — за перегородкой: его не видно (к нему продавец выходит сам).
      const d = plHall ? 99 : Math.hypot(pl.x - vp.x, pl.z - vp.z);
      // этап 46: дед Матвей у прилавка — скупщик смотрит на него и разговаривает (если игрок не подошёл сам)
      const om = this.state === 'world' && d > 5.5 && this.locals.chatting() ? this.locals.om : null;
      const want = om
        ? clamp(angDiff(v.group.rotation.y - Math.PI, Math.atan2(-(om.x - vp.x), -(om.z - vp.z))), -1.2, 1.2)
        : this.state === 'world' && d < 11 && d > 0.8 ? clamp(angDiff(v.group.rotation.y - Math.PI, Math.atan2(-(pl.x - vp.x), -(pl.z - vp.z))), -1.2, 1.2) : 0;
      this.vendorHead = damp(this.vendorHead || 0, want, 4, dt);
      if (d < 5.5 && !this.vendorNear && this.state === 'world') {
        this.vendorNear = true;
        if (tw - (this.vendorHiAt ?? -99) > 40) {
          this.vendorHiAt = tw;
          this.vendorHiT = emoteDur('wave');
          wantMocap();
          // этап 46: и здоровается голосом (записан у скупщика бухты; на других локациях — молча)
          this.vendorHiN = ((this.vendorHiN ?? -1) + 1) % 2;
          this.locals.voice(`vendor-${LOC_ID}-hi-${this.vendorHiN}`, vp.x, vp.z);
        }
      } else if (d > 8) this.vendorNear = false;
      // открыли рынок — скупщик вслух говорит свою байку (ту, что в окне рынка); одну и ту же дважды подряд не говорит
      if (mk && !this.vendorPanel && d < 12) {
        const i = Math.floor(this.nowSec() / 40) % VENDOR.length;
        if (i !== this.vendorSaid && this.locals.voice(`vendor-${LOC_ID}-${i}`, vp.x, vp.z)) this.vendorSaid = i;
      }
      this.vendorPanel = mk;
      if (this.vendorHiT > 0) this.vendorHiT -= dt;
      const hi = this.vendorHiT > 0;
      const dm = this.vendorDemo; // для проверок и снимков: { k — жест, n — который танец, age — на какой секунде клипа стоять }
      v.update(dt, { mode: 'idle', variant: ui.panel === 'sell' || ui.panel === 'shop' ? 1 : 0, talk: ui.panel === 'sell' || (om && om.sayT <= 0 && Math.sin(tw * 0.9) > 0.2) ? 0.3 : 0, headYaw: this.vendorHead, emote: dm ? dm.k : hi ? 'wave' : null, emoteAge: dm ? dm.age : hi ? emoteDur('wave') - this.vendorHiT : 0, emoteN: dm ? dm.n | 0 : 0 });
      }
    }

    if (this.camOverride) {
      // проверка компьютера: вид задан, игрок и меню не при чём
      cam.position.set(...this.camOverride.p);
      cam.lookAt(...this.camOverride.t);
      cam.fov = 60;
      cam.updateProjectionMatrix();
    }
    const schools = this.world.scenery.schools;
    schools.update(hashStr(this.seed), Math.max(0, T));
    {
      // живность: рыба подходит к наживке за несколько секунд до поклёвки; лодка на ходу распугивает мелочь
      const F = this.fishing, wu = this.world.water.uniforms, bt = this.player.boat;
      this.fauna.bait(this.state === 'world' && !F.troll && (F.state === 'wait' || F.state === 'bite') ? { x: F.bx, z: F.bz, left: F.biteLeft, bite: F.state === 'bite' } : null);
      if (bt && Math.abs(bt.v) > 0.8 && (this.scareT = (this.scareT || 0) - dt) <= 0) {
        this.scareT = 0.3;
        this.fauna.scare(this.player.x, this.player.z, 4.5, 0.9);
      }
      this.fauna.update(dt, tw, Math.max(0, T), hashStr(this.seed), cam, { light: wu.uLight.value, night: this.world.night, rain: this.world.wx.rain, sun: clamp(wu.uGlitter.value, 0, 1), sunCol: wu.uSunCol.value, water: wu.uShallow.value, fx: this.fx, bow: bt && this.state === 'world' ? { x: bt.x, z: bt.z, yaw: bt.yaw, v: Math.abs(bt.v), deep: groundH(bt.x, bt.z) < -6, ground: groundH } : null }, schools.centers);
    }
    this.gfx.atmo = this.world.atmo; // воздух и лучи солнца — в итоговый проход (gfx.js)
    // рыба в руках — фон мягко расплывается, улов резкий (пока она летит из воды — ещё нет)
    this.gfx.dof = this.state === 'world' && this.fishing.state === 'landed' && !this.fishing.fly ? 1 : 0;
    if (this.photo) {
      // фоторежим: резко до расстояния ph.focus, дальше — всё мягче (если размытие включено)
      this.gfx.dof = this.photo.blur;
      this.gfx.dofNear = this.photo.focus * 1.25;
      this.gfx.dofFar = this.photo.focus * 2.4 + 2.5;
    } else if (this.cut && this.cut.kind === 'shot') {
      // кадр с трофеем: герой резкий, берег за ним расплывается
      this.gfx.dofNear = 4.2;
      this.gfx.dofFar = 13;
    } else if (this.cut && this.cut.kind === 'replay' && this.replayFocus > 0) {
      // повтор: резко там, куда смотрит камера (герой, поплавок, рыба), дальше — мягче
      this.gfx.dof = 0.55;
      this.gfx.dofNear = this.replayFocus * 1.6 + 1;
      this.gfx.dofFar = this.replayFocus * 4 + 12;
    } else if (this.inspect.on) {
      // «витрина в 3D»: вещь перед глазами, лавка за ней мягко расплывается
      this.gfx.dof = 1;
      this.gfx.dofNear = 0.25;
      this.gfx.dofFar = 2.2;
    } else if (this.gfx.dofNear !== 1.6) {
      this.gfx.dofNear = 1.6;
      this.gfx.dofFar = 9;
    }
    this.world.postRays = this.gfx.quality === 'high' && this.gfx.canPost && this.gfx.air;
    // трава и кусты раздвигаются под ногами (surface.js, grass.js); в лодке и вне мира — нет
    surfaceU.uFoot.value.set(this.player.x, this.player.y + 0.25, this.player.z, this.state === 'world' && !this.player.boat && !this.noFoot ? 1 : 0); // noFoot — для проверок
    {
      // этап 46: жители базы и лодки по расписанию — по часу игры (в проверках и фоторежиме — по заданному часу)
      // trafficOff, locals.off — для проверок и снимков «как было до этапа»: лодки весь день у причалов, жителей нет
      setTrafficHour(this.state !== 'world' ? null : this.trafficOff ? 2 : this.hours);
      const sc = this.world.scenery;
      if (this.state !== 'world' || this.locals.off) this.locals.hide();
      else
        this.locals.update(dt, Math.max(0, T), this.hours, pnow, tw, this.seed, {
          player: this.player,
          cam: this.camera.position, // рыбаки в лодках (этап 56): дальше 340 м не рисуются
          rain: this.world.wx.rain,
          boatsBack: sc.critters && sc.critters.boatsBack ? sc.critters.boatsBack() : false,
          feed: (html) => this.ui.feed(html),
          tutor: this.tut.tutor(),
          towPos: (id) => this.towPos(id), // этап 63: рыбак со сломанным веслом на тросе — где корма буксира
          w: this.gfx.w,
          h: this.gfx.h
        });
      if (this.state === 'world') this.tut.update(dt);
      this.gullTossStep(dt); // мелочь, брошенная чайкам, — в полёте (этап 56)
      // чайки: над свежим уловом у причала и за кормой траулера; брошенную им мелочь одна хватает у воды (этап 56)
      const ca = this.locals.catchAt;
      sc.extraFlocks = [ca ? { x: ca.x, z: ca.z, on: clamp((ca.until - T) / 2, 0, 1), y0: 0, snatch: ca.snatch != null ? (T - ca.snatch) / 2 : null } : null, sc.critters && sc.critters.gullTarget ? sc.critters.gullTarget() : null];
    }
    this.world.vista.viewH = this.gfx.rh || this.canvas.height; // дальние огни — не мельче своих точек на кадр
    this.world.density.sync(this.profile, performance.now() / 1000); // стена трофеев на базе — по рекордам профиля
    {
      // магазин в лавке (shop.js): дверь открывается перед игроками (своим и чужими), товар грузится, когда подходишь;
      // ценники — по профилю (купил — «ЕСТЬ»)
      const sh = this.world.scenery.shop;
      if (sh) {
        if (!sh.compile) sh.compile = (obj) => this.gfx.shaders(obj, this.camera, this.gfx.quality, this.gfx.glow, this.scene); // шейдеры новых сеток — в фоне
        const ppl = (this._shopPpl ||= []);
        ppl.length = 0;
        if (this.state === 'world') ppl.push(this.player);
        for (const p of this.players.values()) if (p.mode === 'world') ppl.push(p.remote.char.group.position);
        sh.update(dt, cam, ppl, (open, d, sv) => this.shopDoor(open, d, sv));
        if (this.house) this.house.update(dt, tw, cam, ppl, (open, d) => this.shopDoor(open, d, true));
        if (this.evening) this.eveningStep(dt);
        if ((this.shopTagT = (this.shopTagT || 0) - dt) <= 0) {
          this.shopTagT = 2;
          sh.syncTags(this.profile);
        }
      }
      this.inspect.step(dt, this.camera, this.gfx.w || this.canvas.width, this.gfx.h || this.canvas.height);
    }
    this.world.update(dt, tw, cam, Math.max(0, Math.min(0.1, rawMs / 1000)));
    {
      // отражения неба (этап 44, env.js): раз в несколько секунд; сменилась погода — сразу
      const W = this.world.wx;
      const wk = Math.round(W.cover * 4) + 5 * Math.round(W.rain * 4) + 25 * Math.round(W.fog * 4) + 125 * Math.round(W.storm * 4);
      if (this.gfx.quality === 'high') updateSkyEnv(cam.position, wk !== this.envWx); // ниже «Высокого» — последний снимок
      this.envWx = wk;
    }
    this.fx.update(dt, tw);
    this.steps.update(performance.now() / 1000);
    this.happenFrame(dt, T, cam); // этап 63: регата, салют, ночь свечения, встречи на воде
    if (this.fx.trails) this.fx.trails.update(this.fx.time);
    if (this.seaFx && this.state === 'world')
      this.seaFx.update(dt, this.fx.time, cam.position, this.fx, (x, z, pw) => {
        const d = Math.hypot(x - cam.position.x, z - cam.position.z);
        if (d < 55) {
          // слева или справа от взгляда
          const yaw = this.player.yaw;
          const side = clamp(((x - cam.position.x) * Math.cos(yaw) - (z - cam.position.z) * Math.sin(yaw)) / Math.max(d, 1), -1, 1);
          this.audio.slam(pw, clamp(1.15 - d / 55, 0, 1), clamp(d / 55, 0, 1), side * 0.7);
        }
        if (d < 6) this.gfx.wet((0.2 + 0.3 * pw) * (1 - d / 6)); // совсем рядом брызги долетают до «стекла»
      });
    {
      // рябь: поплавок на воде пускает слабые круги, дождь сыплет капли вокруг игрока
      const R = this.ripples, F = this.fishing;
      if (this.state === 'world' && (F.state === 'wait' || F.state === 'bite') && (this.bobRipT = (this.bobRipT || 0) - dt) <= 0) {
        this.bobRipT = F.state === 'bite' ? 0.28 : 1.1 + Math.random() * 0.9;
        // (тропической ночью круги от поплавка сильнее — их видно по свечению воды)
        R.drop(F.bx, F.bz, 0.22, (F.state === 'bite' ? 0.012 : 0.004) * (1 + 2.2 * this.world.water.uniforms.uBio.value));
      }
      const rain = this.world.wx.rain;
      if (rain > 0.05) for (let k = (Math.random() < rain * 0.9 ? 2 : 1) + (this.world.wx.storm > 0.5 ? 1 : 0); k > 0; k--) R.drop(cam.position.x + (Math.random() - 0.5) * 40, cam.position.z + (Math.random() - 0.5) * 40, 0.24, 0.006 + 0.008 * rain);
      // в ливень на «стекле» держится несколько капель
      if (rain > 0.6 && this.state === 'world') this.gfx.wet(0.13 * rain);
      R.update(dt, cam.position.x, cam.position.z);
    }
    this.hearing(cam);
    if (!this.noRender || window.__render) {
      window.__render = false;
      this.cullFriends(cam);
      this.gfx.movers = this.gfx.cinema ? this.moverList() : NO_MOVERS; // этап 64: кого размывать в «Кино» по своему движению
      this.gfx.render(this.scene, cam, this.world.exposure);
      if (this.inspect.on) this.inspect.draw(this.gfx.renderer); // «витрина в 3D» — поверх кадра
      if (this.replayVid && this.replayVid.rec) this.replayVid.grab(); // видео повтора: кадр — сразу, пока он в холсте
      window.__rendered = (window.__rendered || 0) + 1;
      // «ультра» отработала первые кадры и секунды, картинка цела — отметку снимаем (см. ULTRA_TRY)
      const u = this.ultraTry;
      if (u && ++u.n >= 8 && performance.now() - u.t > 3000 && !this.gfx.renderer.getContext().isContextLost()) {
        ultraMark(false);
        this.ultraTry = null;
      }
    }
    i.endFrame();
    window.__frames = (window.__frames || 0) + 1;
    this.frameMs = this.frameMs * 0.95 + rawMs * 0.05;
    const drawn = this.gfx.drawn;
    this.gfx.drawn = false;
    if (!this.manual) {
      this.perf.push(rawMs);
      if (this.tunePlan) {
        // Прежде чем упрощать картинку, проверяем, что кадры долгие из-за неё: ждём видеокарту и смотрим цену кадра.
        // Браузер в режиме экономии сам держит 30 кадров в секунду — тогда упрощать бесполезно, картинка станет хуже даром.
        // Смотрим три кадра подряд и берём дорогой: зеркало мира снимается раз в три кадра, тени — через кадр.
        // Цена кадра — большая из двух: работа процессора (до ожидания) и видеокарты (ожидание после): когда игра идёт,
        // они работают одновременно (см. frameCost).
        const plan = this.tunePlan;
        const gl = this.gfx.renderer.getContext();
        const cpu = performance.now() - frameT0;
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, (this.px1 = this.px1 || new Uint8Array(4)));
        const all = performance.now() - frameT0;
        // workProbe — для проверок: подставить цену кадра (программная отрисовка в проверках рисует секундами)
        plan.work = Math.max(plan.work, this.workProbe ? this.workProbe() : Math.max(cpu, all - cpu));
        if (++plan.n >= 3) {
          this.tunePlan = null;
          this.lastWork = plan.work;
          if (plan.up) {
            // вверх — только при настоящем запасе; нет его — выше нынешнего пока не пробуем, и чем дальше, тем реже
            if (plan.work < UP_WORK_MS) this.applyTune(plan.out);
            else {
              this.tuner.ceil = this.gfx.scale;
              this.tuner.wait = Math.min(240, this.tuner.wait * 2);
              this.tuner.good = 0;
            }
          } else if (dropReal(plan.work, plan.avg)) this.applyTune(plan.out);
          else this.tuner.hold = 20; // десять секунд не трогаем: дело не в отрисовке (или браузер сам даёт кадры реже)
        }
      }
      this.tune(rawMs);
      if (this.perfOn && (this.perfT = (this.perfT || 0) + rawMs) > 500) {
        this.perfT = 0;
        this.ui.perfBox(this.perfLine());
      }
    }
    // Страховка: кадр был нарисован, а после этого холст стёрли (сменили его размер) — рисуем заново, иначе экран мигнёт чёрным
    if (drawn && this.gfx.wiped) {
      this.gfx.render(this.scene, cam, this.world.exposure);
      if (this.inspect.on) this.inspect.draw(this.gfx.renderer);
    }
  }
  /**
   * Героев друзей, которых нет в кадре, не рисуем. Сетку со скелетом three.js сам не отсекает (кости уводят её далеко
   * от исходных границ), и герой за спиной уходил в видеокарту каждый кадр — в сцену и в тени. По замеру на Apple M4
   * дороги именно такие вызовы. Запас: 3 м вокруг героя (удочка, взмах); ближе 14 м не прячем вовсе — его тень на
   * закате длинная и может лежать в кадре. Видимость возвращает сам герой при следующем обновлении (remote.js).
   */
  /**
   * По чему шаг (этап 47): доски (в дождь и после — мокрые), песок, трава, камень или тропа — по раскраске земли
   * в точке (та же, что у травы и следов). На палубе лодки — доски.
   */
  stepKind(p) {
    const W = this.world;
    if (p.room || (HUT && hutInside(p.x, p.z))) return 'wood'; // в избушке, в трюме и в хижине Ирмы — сухие доски (этап 62)
    if (p.track || onGallery(p.x, p.z)) return 'stone'; // винтовая лестница и галерея маяка (этап 57)
    if (p.onDeck || p.boat) return W.wx.rain > 0.3 || W.wet > 0.5 ? 'wet' : 'wood';
    const g = W.groundAt(p.x, p.z);
    const m = Math.max(g.wg, g.wr, g.ws, g.wp);
    if (m < 0.05) return 'sand';
    return m === g.wr ? 'stone' : m === g.wg ? 'grass' : m === g.wp ? 'path' : 'sand';
  }
  /**
   * Радио (этап 47) — каждый кадр: приёмник на прилавке (общий для комнаты), своя лодка, лодки друзей. ear — где уши,
   * hall — в лавке ли они (из лавки приёмник на улице слышно глухо — за стеной).
   */
  radioFrame(ear, room) {
    const R = this.radio;
    if (!R || !this.audio.ctx) return;
    const world = this.state === 'world';
    const rp = (this._rp ||= new THREE.Vector3());
    rp.copy(this.radioMesh.position).y += 0.12;
    R.set('base', { pos: rp, st: world ? this.radioBase : -1, obj: this.radioMesh });
    // своя лодка: приёмник на банке рядом — играет, пока мы в лодке
    const b = this.boat;
    if (b.vis) b.vis.radioPos(rp);
    R.set('boat:me', { pos: rp, st: world && b.active ? this.profile.radioBoat ?? -1 : -1, obj: b.vis ? b.vis.radio : null });
    // лодки друзей: у кого в лодке играет радио — слышно, проплывая мимо
    for (const pl of this.players.values()) {
      const r = pl.remote;
      const on = world && r && r.inBoat && r.boat && pl.card && pl.card.br >= 0;
      if (on) r.boat.radioPos(rp);
      if (on || R.rx.has('boat:' + pl.id)) R.set('boat:' + pl.id, { pos: rp, st: on ? pl.card.br : -1, obj: r && r.boat ? r.boat.radio : null });
    }
    for (const id of R.rx.keys()) if (id.startsWith('boat:') && id !== 'boat:me' && !this.players.has(+id.slice(5))) R.drop(id);
    if (this._rSeed !== this.seed) {
      this._rSeed = this.seed;
      let h = 7;
      for (const ch of String(this.seed)) h = (Math.imul(h, 31) + ch.charCodeAt(0)) >>> 0;
      R.room = h; // у разных комнат разный эфир, у всех в комнате — один
    }
    R.update(1 / 60, Math.max(0, this.nowSec()), ear, (pos) => room !== this.roomAt(pos.x, pos.z));
    // у играющего приёмника музыка локации стихает: два оркестра разом — каша
    this.audio.radioDuck(R.near * 0.85);
    // впервые подошли к приёмнику — подсказка, как его включить
    if (world && !this.profile.radioSeen && this.radioBase < 0 && this.radioNear()) {
      this.profile.radioSeen = true;
      saveProfile(this.profile);
      this.ui.toast('На прилавке — радио: N — включить и переключать станции', '', 4200);
    }
  }
  /** N: рядом с прилавком — следующая станция общего радио; в лодке — своего. */
  radioToggle() {
    const pl = this.player;
    if (this.boat.active) {
      const st = Radio.next(this.profile.radioBoat ?? -1);
      this.profile.radioBoat = st;
      saveProfile(this.profile);
      this.sendCard();
      this.ui.toast(st >= 0 ? `Радио в лодке: «${STATIONS[st].name}»` : 'Радио в лодке выключено', '', 2000);
      return true;
    }
    if (!this.radioNear()) return false;
    const st = Radio.next(this.radioBase);
    this.radioBase = st;
    if (!this.solo && this.net.room) this.net.send({ t: 'radio', st });
    this.ui.toast(st >= 0 ? `Радио: «${STATIONS[st].name}» — ${STATIONS[st].tag}` : 'Радио выключено', '', 2200);
    return true;
  }
  /** Рядом ли приёмник на прилавке (подсказка «N — радио»). */
  radioNear() {
    const pl = this.player;
    return !this.boat.active && this.radioMesh.position.distanceTo((this._rv ||= new THREE.Vector3()).set(pl.x, this.radioMesh.position.y, pl.z)) < 3.2;
  }
  /** О чём рассказать ведущему: часы, погода сейчас и скоро, где берёт (из подсказок мест локации), чей улов. */
  radioNews() {
    const wx = this.weather;
    const name = (k) => (WEATHER[k] ? WEATHER[k].name.toLowerCase() : '');
    const tips = Object.values(AREAS).map((a) => a[1]).filter(Boolean);
    const T = Math.max(0, this.nowSec());
    const c = this.radioCatch && T - this.radioCatch.at < 900 ? this.radioCatch.text : '';
    return {
      time: fmtClock(this.hours),
      wx: wx ? name(wx.from) : '',
      wxSoon: wx ? name(wx.to) : '',
      bite: tips.length ? tips[Math.floor(T / (SONG + BREAK)) % tips.length] : '',
      catch: c,
      ...this.story.radio() // этап 51: косяк рыбы (run) и гроза (storm)
    };
  }
  /** Облачко ведущего над приёмником, пока он говорит (radioSay); из лавки не видно. */
  radioTag(cam, camHall) {
    const b = this.radioBubble;
    const now = performance.now() / 1000;
    if (!b || now > b.until || camHall) return null;
    const line = b.lines.find((l) => now < l.to) || b.lines[b.lines.length - 1];
    const r = this.radio.rx.get(b.id);
    if (!r || r.st < 0) return null;
    const v = (this._rtv ||= new THREE.Vector3()).copy(r.pos);
    v.y += 0.35;
    const d = v.distanceTo(cam.position);
    v.project(cam);
    const vis = (cam.reversedDepth ? v.z > 0 : v.z < 1) && d < 18 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1;
    return { id: 'npc-radio', npc: true, x: (v.x * 0.5 + 0.5) * this.gfx.w, y: (-v.y * 0.5 + 0.5) * this.gfx.h, name: `Радио «${STATIONS[r.st].name}»`, slot: 0, talk: false, say: line.text, vis, far: d > 12, scale: clamp(1.2 - d / 30, 0.6, 1) };
  }
  /** Ведущий говорит — облачком над приёмником, фразу за фразой (видно тем, кто рядом). */
  radioSay(r, lines) {
    if (this.state !== 'world') return;
    const d = this.camera.position.distanceTo(r.pos);
    if (d > 16) return;
    // каждая фраза висит столько, сколько её читать
    const t0 = performance.now() / 1000;
    let t = t0;
    const at = (Array.isArray(lines) ? lines : [lines]).map((text) => ({ text, from: t, to: (t += 2.2 + text.length / 16) }));
    this.radioBubble = { lines: at, until: t, id: r.id };
  }
  /**
   * Уши — там, где камера (этап 47): объёмный звук слышен с той стороны, где источник; в лавке — эхо комнаты и улица
   * глухо, под настилом — гулко (space.js).
   */
  hearing(cam) {
    const sp = this.audio.space;
    if (!sp) return;
    sp.listen(cam);
    const p = cam.position;
    const room = this.state === 'world' && p.y < DECK_Y + 3.2 ? this.roomAt(p.x, p.z) : 0;
    const hall = room > 0;
    // под настилом: глаза над его площадью и ниже его верха с запасом (стоя на досках, глаза на 1,6 м выше)
    const under = this.state === 'world' && !hall && deckAt(p.x, p.z) ? DECK_Y + 0.6 : null;
    sp.setRoom(roomOf({ hall, deckY: under, y: p.y }));
    this.radioFrame(p, room);
    // голос друга — с того места, где он стоит (в лобби и на заставке — просто в уши)
    const V = this.voice;
    if (!V || !V.state.joined) return;
    const hv = this._hv || (this._hv = new THREE.Vector3());
    for (const vid of V.peers()) {
      const pl = this.players.get(V.pidOf(vid));
      if (this.state !== 'world' || !pl || pl.mode !== 'world' || !pl.remote || !pl.remote.char) {
        V.place(vid, null);
        continue;
      }
      const g = pl.remote.char.group; // голос — от его рта (место героя на высоте ~1,6 м)
      hv.set(g.position.x, g.position.y + 1.6 * (pl.remote.char.look.height || 1), g.position.z);
      V.place(vid, { x: hv.x, y: hv.y, z: hv.z }, room !== this.roomAt(hv.x, hv.z));
    }
  }
  cullFriends(cam) {
    if (this.state !== 'world' || !this.players.size) return;
    const F = (this._cull = this._cull || { fr: new THREE.Frustum(), m: new THREE.Matrix4(), s: new THREE.Sphere(new THREE.Vector3(), 3) });
    F.fr.setFromProjectionMatrix(F.m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse), THREE.WebGLCoordinateSystem, cam.reversedDepth);
    let hidden = 0;
    for (const p of this.players.values()) {
      const g = p.remote.char.group;
      if (!g.visible) continue;
      F.s.center.copy(g.position);
      F.s.center.y += 1;
      if (F.s.center.distanceToSquared(cam.position) < 196 || F.fr.intersectsSphere(F.s)) continue;
      g.visible = false;
      hidden++;
    }
    this.culled = hidden; // для проверок
  }
  /**
   * Загрузка за заставкой: модели локации, шейдеры, текстуры и подбор качества. Всё, что иначе случилось бы
   * рывками уже в игре (первая отрисовка предмета — сборка его шейдера и отправка текстур), делается здесь.
   */
  async boot() {
    const el = $('#boot'), fill = $('#bootFill'), txt = $('#bootTxt');
    if (txt) txt.textContent = LOC.say.build; // в странице написано про бухту; у другой локации — своё слово
    const say = (k, text) => {
      if (fill) fill.style.transform = `scaleX(${k.toFixed(3)})`;
      if (txt && text) txt.textContent = text;
    };
    const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
    // проверкам (?norender) ждать нечего; ?boot=full — пройти загрузку целиком и в них
    const quick = (this.noRender || this.offline) && this.params.get('boot') !== 'full';
    this.booting = true;
    try {
      if (!quick) {
        say(0.3, 'Загружаем модели…');
        const sc = this.world.scenery;
        this.meets.ensureBird(); // птица-воришка (этап 63): её модель — тоже за заставкой (этап 64)
        for (let i = 0; i < 120; i++) {
          // не дольше 12 секунд: на медленной сети остальное догрузится уже на заставке
          const e = sc.envState();
          // чего на локации нет (маяка на озере), того и не ждём — иначе заставка стояла бы все двенадцать секунд
          // киты и дельфины: их готовые модели встают на место заготовок — тоже до показа, чтобы шейдеры собрались здесь
          const sea = sc.fauna.dolphins.ready && (!sc.fauna.whales || sc.fauna.whales.ready) && sc.gullsReady();
          // снасти в руках (модели рукояти, катушки, поплавка): их шейдеры тоже собираются за заставкой
          const gear = !(this.vm.rod && this.vm.rod.pending) && !(this.fishing.bob && this.fishing.bob.userData.pending);
          const got = [e.trees, e.palms, e.rocks, e.lighthouse || !HAS.lighthouse, e.kiosk, e.lamps > 0, !sc.propsState().fallback, sea, gear, this.meets.birdDone].filter(Boolean).length;
          say(0.3 + 0.3 * (got / 10));
          this.bootWaits = i; // сколько раз ждали модели (по 0,1 с) — для проверок
          // модель рыбы для сборки «рыбьих» шейдеров ждём не дольше четырёх секунд: не успела — соберутся в фоне
          if (got === 10 && (this.warmDone || i >= 40)) break;
          await wait(100);
        }
        // без видеокарты (программная отрисовка) «высокое» незачем даже собирать
        if (this.auto && !this.params.get('q') && !settings.autoQ && isSoftware(this.perf.gpu)) this.gfx.setQuality('low');
        say(0.6, 'Готовим видеокарту…');
        this.prepared = true;
        await this.gfx.prepare(this.scene, this.camera, (k) => say(0.6 + 0.26 * k), Object.values(surfaceU).map((u) => u.value));
        if (this.auto && !this.params.get('q')) {
          say(0.86, 'Подбираем качество…');
          // Мерить можно только то, что игрок увидит: вкладка в фоне или окно ещё без размера дали бы «всё летает».
          // Ждём до 15 секунд; не дождались — играем с тем, что есть, а замер сделаем при следующем запуске.
          const seen = () => !document.hidden && (this.gfx.resize(), !this.gfx.blank && this.gfx.w >= 200 && this.gfx.h >= 150);
          for (let i = 0; i < 60 && !seen(); i++) await wait(250);
          if (seen()) {
            this.camera.aspect = this.gfx.w / this.gfx.h;
            this.camera.updateProjectionMatrix();
            await this.calibrate();
          } else {
            // мерить нечего — берём запомненное как есть (ступень уже стоит с конструктора)
            const a = settings.autoQ;
            if (a && a.v === CALIB_V && a.gpu === this.perf.gpu) {
              this.gfx.setGlow(!!a.glow);
              this.gfx.setSharp(!!a.sharp);
              this.gfx.setScale(a.scale || 1);
              if (a.refl != null) this.gfx.setRefl(+a.refl);
            }
            this.calib = { from: 'skipped' };
          }
        }
        say(0.94, 'Последние штрихи…');
        updateSkyEnv(this.camera.position, true, true); // небо в отражениях — до первого кадра, целиком
        this.bakeLight(); // карта света базы — по уже вставшим моделям (lightmap.js)
        // Кадры за заставкой: обычный (всё встаёт на места) → «первый показ» всей сцены → снова обычный
        // (шейдеры теней, буферы) → снимок бухты для карточки места (он рисует мир с другой точки) → обычный.
        this.manual = true;
        const one = async () => {
          if (this.noRender) window.__render = true;
          // тени — в каждом из этих кадров: модели, пришедшие за заставкой, собирают здесь и шейдеры теней
          this.gfx.shadowsNext = true;
          this.frame(performance.now());
          await yieldNow();
        };
        await one();
        this.regatta.prewarm(); // яхты регаты — заранее, спрятанными: их шейдеры собираются здесь (этап 64)
        this.warmShown = this.warmDraw();
        await yieldNow();
        await one();
        // ждём видеокарту: всё начатое должно закончиться за заставкой, а не в первых кадрах игры
        const gl = this.gfx.renderer.getContext();
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
      } else if (this.auto && !this.params.get('q') && settings.autoQ && settings.autoQ.gpu === this.perf.gpu) {
        this.gfx.setSharp(!!settings.autoQ.sharp && settings.autoQ.v === CALIB_V);
        this.gfx.setScale(settings.autoQ.scale || 1);
        if (settings.autoQ.refl != null && settings.autoQ.v === CALIB_V) this.gfx.setRefl(+settings.autoQ.refl);
      }
    } catch (e) {
      console.warn('загрузка', e);
    }
    this.booting = false;
    this.prepared = true;
    this.gfx.warmFast = false; // заставка уходит: дальше текстуры новых моделей отдаём видеокарте по одной за кадр
    say(1);
    if (el) {
      el.classList.add('gone');
      setTimeout(() => el.remove(), 700);
    }
    // заставка ушла — теперь сообщение увидят (см. ULTRA_TRY)
    if (this.ultraFell) this.ui.toast('«Ультра» в прошлый раз не запустилась — включена «Высокая»', 'bad', 9000);
    this.manual = false;
    this.last = performance.now();
    requestAnimationFrame((t) => this.frame(t));
    this.resumeGo(); // страницу открыли ради другой локации — продолжаем с того, что просил игрок
  }
  /**
   * Первый показ — за заставкой. Собранный шейдер видеокарта доводит до дела только при первой отрисовке с ним
   * (на Маке собирается «конвейер» Metal, на Windows — окончательный код под формат вершин), и предмет, впервые
   * попавший в кадр, давал рывок. Поэтому один кадр рисуем так, чтобы в него попало всё, что есть в сцене:
   * без отсечения по полю зрения и с показом спрятанного — героя, рук с удочкой, поплавка и лески, брызг и кругов,
   * лодки, дальних копий леса, заготовок рыбы и хлама. Источники света не трогаем: их набор у сцены один.
   * Картинку за заставкой никто не видит; следом идут обычные кадры.
   */
  /**
   * Карта света базы (этап 44, lightmap.js): мир снимается сверху — под навесом и кроной темнее, у песка тёплый отскок,
   * ночью светят гирлянды. Не снимаются люди, вода, небо, трава, частицы и всё, что светится поверх (оно не заслоняет
   * небо). ?lmap=0 — без карты.
   */
  /**
   * След ноги (этап 45): только на песке (та же раскраска земли, что у локации). У самой воды песок мокрый — след виден
   * всегда; в дождь и после него — по всему пляжу. На траве, камне и настиле следов нет. Ноги чередуются.
   */
  footprint(x, z, yaw, who = this) {
    who.stepLeft = !who.stepLeft;
    if (deckAt(x, z) || onLhWood(x, z) || onGallery(x, z)) return; // на настиле, на лестнице и галерее маяка (у друга не знаем, на досках он или под ними, — по месту)
    const g = this.world.groundAt(x, z);
    if (g.y < -0.05 || g.ws < 0.3) return; // под водой или не песок
    const wet = sstep(0.3, 0.7, g.ws) * Math.max(1 - sstep(0.2, 0.9, g.y), this.world.wx.rain, this.world.wet * 0.8);
    this.steps.add(x, g.y, z, yaw, who.stepLeft, wet);
  }
  /** Для замеров: снять небо для отражений сейчас (env.js). */
  forceSkyEnv() {
    return updateSkyEnv(this.camera.position, true, true);
  }
  /** Встали ли модели, которые видно на снимке сверху (деревья, пальмы, камни, маяк, лавка, фонари, мелочь). */
  lightModelsReady() {
    const sc = this.world.scenery;
    const e = sc.envState();
    return !!(e.trees && e.palms && e.rocks && (e.lighthouse || !HAS.lighthouse) && e.kiosk && e.lamps > 0 && !sc.propsState().fallback);
  }
  /**
   * Каждый кадр: карты света ещё нет (проверки без заставки, своя сборка без сети) или её сняли раньше, чем встали
   * все модели, — снять, когда встанут (или через полминуты в любом случае). Проверка — раз в полсекунды.
   */
  lightTick(now) {
    if (this.lmapDone || this.booting || this.params.get('lmap') === '0') return;
    if (now - (this.lmCheck || 0) < 500) return;
    this.lmCheck = now;
    this.lmT0 = this.lmT0 || now;
    if (this.lightModelsReady() || (!this.lmap && now - this.lmT0 > 30000)) this.bakeLight();
  }
  bakeLight() {
    this.lmU = lmU; // для проверок: lmU.uLm.value.w = 0 — карта выключена
    this.envFlora = ENV.flora; // для проверок: где пальмы и деревья
    this.envObjs = ENV.objs; // для проверок: готовые одиночные модели по ключу (комнаты прячут оболочку дома)
    this.envPiles = ENV.piles; // для проверок: верхушки высоких свай (на них чайки и пеликан)
    if (this.params.get('lmap') === '0') return;
    // на программной отрисовке снимок занял бы секунды — без карты (свет как до этапа 44); ?lmap=1 — снять всё равно
    // на WebGPU (этап 65) снимок карты света пока не переведён: он читает буфер способом WebGL — без карты
    if ((isSoftware(this.perf.gpu) && this.params.get('lmap') !== '1') || this.gfx.isGPU) {
      this.lmapDone = true;
      return;
    }
    this.lmapDone = this.lightModelsReady(); // снята до прихода всех моделей — переснимется, когда придут
    const w = this.world;
    const hide = [];
    this.scene.traverse((o) => {
      if (!o.visible || o === this.scene) return;
      if (o.isSkinnedMesh || o.isPoints || o.isLine || o.isSprite) return void hide.push(o);
      if (!o.isMesh) return;
      const m = Array.isArray(o.material) ? o.material[0] : o.material;
      if (!m || m.isShaderMaterial || m.isRawShaderMaterial || (m.transparent && !m.depthWrite) || m.blending === THREE.AdditiveBlending) hide.push(o);
    });
    for (const o of [this.vm.root, w.grass.tufts, w.grass.flowers, w.seabed.kelp, w.rain.mesh, this.boat && this.boat.group, this.fishing && this.fishing.bob]) {
      if (o && o.visible && !hide.includes(o)) hide.push(o);
    }
    try {
      // середина карты — место появления на базе (за заставкой камера облетает бухту и стоит в другом месте)
      const p = SPAWN || this.camera.position;
      this.lmap = {
        at: [Math.round(p.x), Math.round(p.z)],
        ms: bakeLightMap(this.gfx.renderer, this.scene, {
          cx: Math.round(p.x),
          cz: Math.round(p.z),
          hide,
          ground: (o) => {
            const m = Array.isArray(o.material) ? o.material[0] : o.material;
            return !!(m && m.userData.lmGround);
          },
          prep: () => w.lmPrep(),
          restore: () => w.lmRestore(),
          spots: w.scenery.lights ? w.scenery.lights.spots : [],
          dots: w.nightfx ? w.nightfx.dots : []
        }),
        hidden: hide.length
      };
    } catch (e) {
      console.warn('карта света', e);
    }
  }
  warmDraw() {
    const uncull = [];
    const show = [];
    this.scene.traverse((o) => {
      if (o.isLight) return;
      if (!o.visible) {
        o.visible = true;
        show.push(o);
      }
      if (o.frustumCulled) {
        o.frustumCulled = false;
        uncull.push(o);
      }
    });
    try {
      this.gfx.shadowsNext = true; // тени в этом кадре — обязательно: их шейдеры тоже собираются здесь
      this.gfx.render(this.scene, this.camera, this.world.exposure);
    } catch (e) {
      console.warn('первый показ', e);
    } finally {
      for (const o of uncull) o.frustumCulled = true;
      for (const o of show) o.visible = false;
    }
    return show.length;
  }
  /**
   * После смены ступени качества: у неё свои шейдеры и свои буферы, а значит — снова «первый показ» всего спрятанного
   * (иначе рыба, которой сейчас нет в кадре, собирала бы свой шейдер в момент подсечки). Следом сразу рисуем
   * обычный кадр: на экран должен попасть он, а не показ.
   */
  rewarm() {
    if (this.noRender || this.booting) return;
    this.warmDraw();
    this.gfx.render(this.scene, this.camera, this.world.exposure);
  }
  /**
   * Цена кадра, мс — сколько стоит кадр, когда игра идёт сама: кадры рисуются пачками по три подряд, и только после
   * пачки ждём видеокарту. Когда игра идёт, процессор готовит следующий кадр, пока видеокарта рисует этот, — цена кадра
   * не сумма их работы, а большая из двух. Раньше кадр мерили по одному, с ожиданием после каждого, — это сумма: на
   * Apple M4 «высокое» по одному стоило 15–16 мс, пачкой — 11–12, а в настоящей игре шло ровно 60 кадров в секунду.
   * settle — сначала гонять кадры, пока цена не перестанет падать. Видеокарта разгоняется не сразу: по замерам на
   * Apple M4 первые десятки кадров после простоя идут в полтора раза дольше установившихся, и подбор качества по
   * «холодным» кадрам уводил машину на ступень, а то и на две ниже, чем она тянет.
   */
  async frameCost(n = 8, warm = 3, settle = false) {
    const gl = this.gfx.renderer.getContext();
    const px = new Uint8Array(4);
    const ms = [];
    const manual = this.manual;
    this.manual = true;
    const K = 3;
    const draw = () => {
      if (this.noRender) window.__render = true;
      this.frame(performance.now());
    };
    const pack = () => {
      const t = performance.now();
      for (let i = 0; i < K; i++) draw();
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      return (performance.now() - t) / K;
    };
    if (settle) {
      // Не меньше 0,8 с отрисовки без передышки, а дальше — пока цена не перестанет падать, но не дольше 2,5 с:
      // за заставкой ещё догружается и собирается разное.
      const t0 = performance.now();
      let best = Infinity;
      for (;;) {
        const b = [pack(), pack(), pack()];
        const m = b.sort((x, y) => x - y)[1];
        const el = performance.now() - t0;
        if (el > 2500 || (el > 800 && m > best * 0.96)) break; // больше не дешевеет
        best = Math.min(best, m);
        await yieldNow();
      }
    }
    for (let i = 0; i < warm; i++) draw();
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const packs = Math.max(6, Math.round(n / 2));
    for (let i = 0; i < packs; i++) {
      ms.push(pack());
      if (i % 2 === 1) await yieldNow(); // заставка и страница должны дышать
    }
    this.manual = manual;
    // Середина пачек. Тяжёлые кадры (тени и зеркало воды рисуются через кадр) уже внутри каждой пачки, а самые долгие
    // пачки — это чаще то, что параллельно делает страница за заставкой (догружает модели, разбирает звук): по ним
    // подбор занижал разрешение.
    return ms.sort((a, b) => a - b)[ms.length >> 1];
  }
  /** Как выглядит кадр на экране: средняя яркость и разброс по сетке из 48 точек (0…255) — для самопроверки (glowLooksOk). */
  frameLook() {
    const gl = this.gfx.renderer.getContext();
    const manual = this.manual;
    this.manual = true;
    if (this.noRender) window.__render = true;
    this.frame(performance.now());
    this.manual = manual;
    const w = gl.drawingBufferWidth;
    const h = gl.drawingBufferHeight;
    const px = new Uint8Array(4);
    let sum = 0;
    let sq = 0;
    let n = 0;
    for (let j = 1; j <= 6; j++)
      for (let i = 1; i <= 8; i++) {
        gl.readPixels(Math.floor((w * i) / 9), Math.floor((h * j) / 7), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        const l = px[0] * 0.3 + px[1] * 0.5 + px[2] * 0.2;
        sum += l;
        sq += l * l;
        n++;
      }
    const mean = sum / n;
    return { mean, dev: Math.sqrt(Math.max(0, sq / n - mean * mean)) };
  }
  /**
   * Подбор качества под машину (на «авто») — при каждой загрузке. Меряем цену тяжёлого вида (CALIB_VIEW), начиная
   * с того, что подобрано в прошлый раз: ступень и её разрешение подбираются замерами (pickQuality в perf.js) —
   * дорого — меньше точек, не помогло — ступень ниже; большой запас — пробуем ступень выше. Итог запоминается
   * для этой видеокарты: с него начнёт следующий запуск. force — забыть запомненное и начать с верхней ступени.
   */
  async calibrate(force = false) {
    const g = this.gfx;
    const gpu = this.perf.gpu;
    const saved = !force && settings.autoQ && settings.autoQ.v === CALIB_V && settings.autoQ.gpu === gpu && QUALITIES.includes(settings.autoQ.tier) ? settings.autoQ : null;
    const top = isSoftware(gpu) ? 'low' : isTouch() ? 'medium' : 'high';
    const refl = this.params.get('refl') === '0' ? 0 : 2; // наибольший разрешённый уровень отражений
    const prev = settings.autoQ && settings.autoQ.gpu === gpu ? settings.autoQ : null;
    const rest = !force && prev && prev.glowNoAt && Date.now() - prev.glowNoAt < GLOW_REST_MS ? prev.glowNoAt : 0; // см. GLOW_REST_MS
    // ступень выше недавно пробовали — не потянула: не тратим на неё заставку каждый раз (см. UP_REST_MS)
    let upFailAt = !force && prev && prev.upFailAt && Date.now() - prev.upFailAt < UP_REST_MS ? prev.upFailAt : 0;
    g.setSharp(false); // меряем при обычном потолке точек; запас — в конце
    g.setGlow(false); // ступени меряем без свечения; оно — отдельным шагом в конце
    const set = async (tier, r, scale) => {
      if (g.quality !== tier) {
        await g.shaders(this.scene, this.camera, tier); // у ступени свои шейдеры — собираем заранее, не подвешивая страницу
        g.setQuality(tier);
      }
      g.setRefl(tier === 'high' ? r : refl);
      g.setScale(scale);
    };
    const view = !this.camOverride;
    if (view) this.camOverride = CALIB_VIEW;
    let res;
    let noAt = rest;
    try {
      const start = saved ? { tier: saved.tier, refl: saved.refl === false ? 0 : saved.refl === true ? 2 : saved.refl, scale: saved.scale || 1 } : { tier: top };
      // Видеокарту разгоняем один раз, перед первым замером (frameCost: settle); дальше она тёплая — после смены
      // ступени или разрешения хватает нескольких кадров. Иначе подбор шёл бы за заставкой десятки секунд.
      let cold = true;
      const cost = async (tier, r, scale) => {
        await set(tier, r, scale);
        const ms = await this.frameCost(12, cold ? 4 : 8, cold);
        cold = false;
        return ms;
      };
      res = await pickQuality({ start, top, refl, tryUp: !upFailAt, cost });
      await set(res.tier, res.refl, res.scale);
      if (res.upFail) upFailAt = Date.now();
      // «Среднее» с запасом (на телефонах выше него не поднимаемся): пробуем лёгкую обработку кадра — мягкое свечение
      // и отражение неба в воде. Сцена при этом рисуется в буфер, у материалов для этого свои шейдеры — собираем их
      // в фоне и меряем кадр заново: уложился в норму — оставляем.
      // И сверяем сам кадр с обычным (glowLooksOk): на незнакомой видеокарте лучше остаться без свечения, чем с испорченной картинкой.
      if (!rest && glowTry(res.tier, res.ms)) {
        const plain = this.frameLook();
        if (g.setGlow(true)) {
          await g.shaders(this.scene, this.camera, 'medium');
          const m2 = await this.frameCost(10, 4);
          const fine = glowLooksOk(plain, this.frameLook());
          res.log.push([fine ? 'medium со свечением' : 'medium со свечением (кадр не сошёлся с обычным — выключено)', +m2.toFixed(1)]);
          if (fine && glowFits(m2)) res.ms = m2;
          else g.setGlow(false);
          if (!fine) noAt = Date.now(); // и в ближайшие дни не пробуем (GLOW_REST_MS)
        }
      }
    } finally {
      if (view) this.camOverride = null;
    }
    // запас большой (тяжёлый кадр при полном разрешении дешевле SHARP_MS) — «высокое» рисует больше точек: на 4K и 5K картинка резче
    g.setSharp(res.tier === 'high' && res.scale >= 0.995 && res.ms < SHARP_MS);
    this.glowNoAt = noAt;
    // top — потолок разрешения на эту загрузку: выше замеренного автоподбор на ходу не поднимает (perf.js, newTuner)
    const aq = {
      gpu, tier: res.tier, scale: g.scale, top: g.scale, refl: g.reflLevel, glow: g.lite, sharp: g.sharp, ms: +res.ms.toFixed(1), v: CALIB_V, t: Date.now(),
      ...(noAt ? { glowNoAt: noAt } : {}), ...(upFailAt ? { upFailAt } : {})
    };
    // на WebGPU (этап 65) замер не запоминаем: он про другую отрисовку, а запомненное при следующей загрузке берёт старая
    if (!g.isGPU) settings.autoQ = aq;
    this.tuner = this.freshTuner();
    if (!g.isGPU) saveSettings();
    return (this.calib = { ...aq, from: 'measured', log: res.log });
  }
  /** Автоподбор с чистого листа. На «авто» потолок разрешения — из замера при загрузке; выбрал качество сам — потолка нет. */
  freshTuner() {
    const a = settings.autoQ;
    return newTuner(this.auto && a && a.v === CALIB_V && this.perf && a.gpu === this.perf.gpu && a.top > 0 ? Math.min(1, a.top) : 1);
  }
  /** Автоподбор на ходу: кадры проседают — уменьшаем разрешение, не помогло — картинка проще; полегчало — возвращаем. */
  tune(ms) {
    const g = this.gfx;
    if (this.params.get('q') || this.noRender || this.booting || document.hidden || ms > 400 || g.cinema) return;
    const A = (this.tuneAcc = this.tuneAcc || { sum: 0, n: 0, v: new Float32Array(160) });
    if (A.n < A.v.length) A.v[A.n] = ms;
    A.sum += ms;
    A.n++;
    if (A.sum < 500) return;
    const avg = A.sum / A.n;
    // средняя длительность не видит рывков: считаем ещё и долю кадров, пропустивших обновление экрана
    const jit = longShare(A.v.subarray(0, Math.min(A.n, A.v.length)));
    A.sum = A.n = 0;
    this.lastJit = jit;
    if (this.tunePlan) return; // прошлый шаг ещё проверяется
    // во время заброса, поклёвки и вываживания картинку вверх не меняем: смена разрешения сама даёт рывок;
    // ступень качества в это время тоже не трогаем — её смена заметна, подождёт до конца вываживания
    const st = this.fishing.state;
    const busy = (st !== 'idle' && st !== 'wait') || !!this.benchOn;
    const out = tuneStep(this.tuner, avg, {
      scale: g.scale, floor: g.quality === 'low' ? 0.5 : 0.62, canDrop: this.auto && g.quality !== 'low' && !this.tierBusy && !busy, drs: settings.drs !== false,
      // «среднее» со свечением: последняя ступенька перед сменой ступени — убрать свечение (как у «высокого» — отражения)
      refl: this.auto && g.quality === 'high' && g.canPost ? g.reflLevel : this.auto && g.lite && !g.glowForced ? 1 : 0,
      // зеркало мира — второй проход сцены: его убавляем первым делом; луч по кадру и небо дёшевы — сначала разрешение
      reflFirst: g.mirrorWorld(), jit, busy
    });
    if (!out) return;
    // Любой шаг — после проверки настоящей цены трёх следующих кадров (см. frame): вниз — если кадры и вправду дорогие,
    // вверх — только если есть настоящий запас.
    this.tunePlan = { out, n: 0, work: 0, up: !!(out.scale && out.scale > g.scale), avg };
  }
  applyTune(out) {
    const g = this.gfx;
    if (out.refl != null) {
      if (g.quality === 'high') g.setRefl(out.refl); // отражения дешевле или совсем без них: меняется один небольшой буфер
      else if (g.lite && !this.tierBusy) {
        // «Среднее»: убираем свечение с отражением неба — кадр снова рисуется прямо на экран. У материалов для этого
        // свои шейдеры: сначала собираем их в фоне и только потом переключаем — без рывка, как при смене ступени.
        this.tierBusy = true;
        g.shaders(this.scene, this.camera, 'medium', false).then(() => {
          this.tierBusy = false;
          if (!this.auto || g.quality !== 'medium') return; // пока собирали, качество сменили
          g.setGlow(false);
          this.glowNoAt = Date.now(); // при ближайших загрузках снова не пробуем (GLOW_REST_MS)
          this.rewarm();
          this.tuner = this.freshTuner();
          this.saveAuto();
        });
        return;
      }
    } else if (out.scale) {
      this.scaleNext = out.scale; // холст трогаем только до отрисовки — в начале следующего кадра (см. frame)
      return;
    } else if (!this.tierBusy) {
      // Ступень ниже. Её шейдеры сначала собираются в фоне, и только потом картинка переключается — без рывка.
      const next = g.quality === 'high' ? 'medium' : 'low';
      this.tierBusy = true;
      g.shaders(this.scene, this.camera, next).then(() => {
        this.tierBusy = false;
        if (!this.auto || this.params.get('q')) return;
        g.setQuality(next);
        g.setSharp(false);
        g.setScale(0.85);
        this.rewarm();
        if (settings.autoQ) settings.autoQ.top = 1; // потолок разрешения мерили для прежней ступени — на этой его нет
        this.tuner = newTuner();
        this.saveAuto();
      });
      return;
    }
    this.saveAuto();
  }
  saveAuto() {
    if (!this.auto || this.gfx.isGPU) return; // на WebGPU (этап 65) не запоминаем — см. calibrate
    const g = this.gfx;
    settings.autoQ = { ...(settings.autoQ || {}), gpu: this.perf.gpu, tier: g.quality, scale: g.scale, refl: g.reflLevel, glow: g.lite, sharp: g.sharp, v: CALIB_V, t: (settings.autoQ && settings.autoQ.t) || Date.now(), ...(this.glowNoAt ? { glowNoAt: this.glowNoAt } : {}) };
    saveSettings();
  }
  /** Подбор качества заново (кнопка в «Проверке компьютера»): кадры на время замера идут по команде. */
  async recalibrate() {
    if (this.benchOn || !this.auto) return this.calib;
    this.benchOn = true;
    this.manual = true;
    await new Promise((ok) => setTimeout(ok, 60));
    const keep = [this.fixedHour, this.forceWx];
    this.fixedHour = 14.5;
    this.forceWx = 'clear';
    this.camOverride = CALIB_VIEW;
    try {
      await this.calibrate(true);
      this.rewarm();
    } finally {
      this.camOverride = null;
      [this.fixedHour, this.forceWx] = keep;
      this.manual = false;
      this.benchOn = false;
      this.last = performance.now();
      requestAnimationFrame((t) => this.frame(t));
    }
    return this.calib;
  }
  /** Строка для окошка F3. */
  perfLine() {
    const s = this.perf.stats(), g = this.gfx, r = g.renderer, i = r.info.render;
    const qn = g.cinema && g.quality === 'high' ? 'кино' : g.ultra && g.quality === 'high' ? 'ультра' : { low: 'низкое', medium: 'среднее', high: 'высокое' }[g.quality] + (g.lite ? ' со свечением' : '');
    const rf = g.quality === 'high' && g.canPost ? [' · без отражений', ' · в воде только небо', g.mirrorWorld() ? ' · зеркало' : ''][g.reflLevel] : '';
    // способ сглаживания кромок: во времени (TAA, этап 58 — и на «Высокой»), пробами буфера или итоговым проходом (FXAA)
    const aa = g.post ? (g.taaOn() && !g.lite ? ' · TAA' + (g.cloudsOn() ? ' · облака' : '') : g.post.scene.samples ? ` · MSAA×${g.post.scene.samples}` : ' · FXAA') : '';
    return `${s.fps.toFixed(0)} к/с · ${s.avg.toFixed(1)} мс · худшие ${s.p99.toFixed(0)} мс · неровных ${Math.round(s.long * 100)}%<br>${qn}${this.auto ? ' (авто)' : ''}${rf} · ${g.rw || r.domElement.width}×${g.rh || r.domElement.height}${g.upK > 1.01 ? ` → ${r.domElement.width}×${r.domElement.height}` : ''}${g.scale < 0.99 ? ` · ${Math.round(g.scale * 100)}%` : ''}${aa}<br>вызовов ${i.calls} · треугольников ${(i.triangles / 1000).toFixed(0)} тыс.`;
  }
  togglePerf(on = !this.perfOn) {
    this.perfOn = on;
    settings.fps = on;
    saveSettings();
    this.perf.reset();
    this.ui.perfBox(on ? this.perfLine() : null);
  }
  /**
   * «Проверка компьютера»: четыре вида бухты, на каждом — цена кадра (с ожиданием видеокарты) и обычный ход по часам экрана.
   * Итог — текст, который можно скопировать и прислать: по нему видно, что на этой машине тормозит.
   */
  async bench(onStep = () => {}, { frames = 14, warm = 4, pace = 70 } = {}) {
    if (this.benchOn) return null;
    this.benchOn = true;
    const VIEWS = [['пирс', [0.5, 3, -26], [-6, 2.5, 30]], ['берег', [-22, 2.9, 13], [40, 3, 6]], ['заводь', [-28, 2.9, 4], [-44, 0.5, 15]], ['море', [-70, 2.3, -150], [10, 12, 30]]];
    const g = this.gfx, r = g.renderer;
    const keepHour = this.fixedHour, keepWx = this.forceWx;
    this.fixedHour = 14.5;
    this.forceWx = 'clear';
    this.manual = true;
    await new Promise((ok) => setTimeout(ok, 60)); // очередной кадр по часам экрана пройдёт и больше не назначится
    const rows = [];
    const deltas = [];
    let hitches = 0;
    for (let v = 0; v < VIEWS.length; v++) {
      const [name, p, t] = VIEWS[v];
      onStep(v / VIEWS.length, name);
      this.camOverride = { p, t };
      const cost = await this.frameCost(frames, warm);
      const info = { calls: r.info.render.calls, tris: r.info.render.triangles };
      // обычный ход: кадры по часам экрана, как в игре
      let last = 0;
      for (let i = 0; i < pace; i++) {
        const now = await new Promise((ok) => requestAnimationFrame(ok));
        if (this.noRender) window.__render = true;
        this.frame(now);
        if (i > Math.min(5, pace >> 1) && last) {
          deltas.push(now - last);
          if (now - last > 50) hitches++;
        }
        last = now;
      }
      rows.push({ name, cost, ...info });
    }
    this.camOverride = null;
    this.fixedHour = keepHour;
    this.forceWx = keepWx;
    this.manual = false;
    this.benchOn = false;
    this.last = performance.now();
    requestAnimationFrame((t) => this.frame(t));
    deltas.sort((a, b) => a - b);
    const avg = deltas.reduce((s, x) => s + x, 0) / Math.max(1, deltas.length);
    const res = {
      gpu: this.perf.gpu, quality: g.quality, ultra: g.ultra && g.quality === 'high', glow: g.lite, auto: this.auto, scale: g.scale, buf: [g.rw || r.domElement.width, g.rh || r.domElement.height], out: [r.domElement.width, r.domElement.height], screen: [g.w, g.h], dpr: window.devicePixelRatio || 1,
      rows, fps: 1000 / Math.max(avg, 0.1), p99: deltas[Math.floor(deltas.length * 0.99)] || 0, max: deltas[deltas.length - 1] || 0, hitches,
      med: deltas[deltas.length >> 1] || 0, long: longShare(deltas), refl: g.quality === 'high' && g.canPost ? g.reflLevel : -1,
      cores: navigator.hardwareConcurrency || 0, mem: navigator.deviceMemory || 0, ua: navigator.userAgent
    };
    const qn = (res.ultra ? 'ультра' : { low: 'низкое', medium: 'среднее', high: 'высокое' }[res.quality] + (res.glow ? ' со свечением' : '')) + (['', ', без отражений в воде', ', в воде только небо', ''][res.refl + 1] || '');
    // чем кончился подбор при загрузке: по этой строчке видно, с чего игра начала и что намерила
    const cb = this.calib;
    const ru = (n) => n.replace(/^(low|medium|high)/, (t) => ({ low: 'низкое', medium: 'среднее', high: 'высокое' })[t]);
    const cbLine = !cb ? '' : cb.from === 'measured' ? `Подбор при загрузке: ${(cb.log || []).map(([n, ms]) => `${ru(n)} ${ms} мс`).join(' → ')}` : 'Подбор при загрузке: не делался (окно было в фоне)';
    const worst = Math.max(...rows.map((x) => x.cost));
    res.verdict = res.fps >= 55 && worst < 14 ? 'Игра идёт плавно, запас есть.' : res.fps >= 50 ? 'Игра идёт плавно, но без запаса.' : res.fps >= 38 ? 'Тяжеловато: кадров меньше, чем хотелось бы.' : 'Этой машине тяжело.';
    res.text = [
      'РЫБАК — проверка компьютера',
      `Видеокарта: ${res.gpu || 'браузер не сообщил'}`,
      `Окно ${res.screen[0]}×${res.screen[1]} (×${res.dpr}), рисуется ${res.buf[0]}×${res.buf[1]}${res.scale < 0.99 ? `, разрешение ${Math.round(res.scale * 100)}%` : ''}`,
      `Качество: ${qn}${res.auto ? ' (авто)' : ''}`,
      `Цена кадра, мс: ${rows.map((x) => `${x.name} ${x.cost.toFixed(1)}`).join(', ')}`,
      `В игре: ${res.fps.toFixed(0)} к/с, обычный кадр ${res.med.toFixed(1)} мс, худшие кадры ${res.p99.toFixed(0)} мс, самый долгий ${res.max.toFixed(0)} мс, неровных кадров ${Math.round(res.long * 100)}%, рывков дольше 50 мс: ${hitches}`,
      ...(cbLine ? [cbLine] : []),
      `Вызовов отрисовки ${Math.min(...rows.map((x) => x.calls))}–${Math.max(...rows.map((x) => x.calls))}, треугольников ${(Math.min(...rows.map((x) => x.tris)) / 1e6).toFixed(2)}–${(Math.max(...rows.map((x) => x.tris)) / 1e6).toFixed(2)} млн`,
      `Процессор: потоков ${res.cores || '?'}, память ${res.mem ? res.mem + ' ГБ' : '?'}`,
      res.ua,
      res.verdict
    ].join('\n');
    return (this.lastBench = res);
  }
  lobbyCamera(dt, t) {
    const cam = this.camera;
    if (this.state === 'title') {
      // медленный облёт бухты
      const a = t * 0.035;
      cam.position.set(-10 + Math.sin(a) * 9, 4.2 + Math.sin(a * 0.7) * 0.8, 3 + Math.cos(a) * 5);
      cam.lookAt(14 + Math.sin(a) * 6, 6, -70);
      cam.fov = 52;
    } else {
      const xs = [lineX(this.me.slot), ...[...this.players.values()].filter((p) => p.mode !== 'world').map((p) => lineX(p.slot))];
      const mid = (Math.min(...xs) + Math.max(...xs)) / 2;
      const wide = Math.max(...xs) - Math.min(...xs);
      const aspect = this.gfx.w / this.gfx.h;
      const dist = clamp(5.2 + wide * 0.62, 5.2, 11) * (aspect < 1.3 ? 1.5 : 1);
      this.lobX = damp(this.lobX ?? mid, mid, 3, dt);
      cam.position.set(this.lobX + dist * 0.2, DECK_Y + 1.32, LINE_Z + dist);
      cam.lookAt(this.lobX + dist * 0.2, DECK_Y + 1.0, LINE_Z);
      cam.fov = 40;
    }
    cam.updateProjectionMatrix();
  }
  editCamera(dt = 0.016) {
    const cam = this.camera;
    const g = this.meChar.group.position;
    // по росту героя, которого сейчас примеряют: высокого снимаем с большего расстояния, чтобы он помещался с головы до пят
    const h = this.meChar.look.height;
    this.editH = damp(this.editH ?? h, h, 8, dt);
    const k = this.editH;
    // экран стоймя (планшет): список героев занимает низ экрана — героя ставим в верхнюю его часть и снимаем издалека
    const tall = cam.aspect < 1;
    const d = k * (tall ? 2 : 1.04);
    const look = (tall ? 0.26 : 0.9) * k; // чуть ниже пояса: ноги героя встают над нижней строкой с кнопками
    if (this.state === 'world') {
      const fx = -Math.sin(this.editBase);
      const fz = -Math.cos(this.editBase);
      cam.position.set(g.x + fx * 3.1 * d, g.y + 1.15 * k, g.z + fz * 3.1 * d);
      cam.lookAt(g.x, g.y + look, g.z);
    } else {
      cam.position.set(g.x, g.y + 1.15 * k, g.z + 3.2 * d);
      cam.lookAt(g.x, g.y + look, g.z);
    }
    cam.fov = 38;
    cam.updateProjectionMatrix();
  }
}

// Мир строится одним куском и занимает страницу на несколько секунд: сначала даём браузеру нарисовать заставку.
let started = false;
// Этап 65: пробная отрисовка на WebGPU — только по ?gpu=webgpu; старая (gfx.js) остаётся основной. Её файл
// (public/gpu.js) грузится до игры: рендереру WebGPU нужна видеокарта (асинхронно). Не вышло — игра идёт по-старому
// (тогда холст заменяется чистым: контекст WebGPU, если его уже взяли, WebGL не отдаст)
const GPU_Q = new URLSearchParams(location.search).get('gpu') === 'webgpu';
const loadGpu = () =>
  new Promise((done) => {
    if (!navigator.gpu) return done(false);
    shareThree();
    const s = document.createElement('script');
    s.src = '/gpu.js';
    s.onerror = () => done(false);
    s.onload = () =>
      window.RYBAK_GPU.init(document.querySelector('#view')).then(
        () => done(true),
        (e) => {
          console.warn('WebGPU: не вышло, рисую по-старому —', e && e.message);
          window.RYBAK_GPU.ok = false;
          const old = document.querySelector('#view');
          const c = old.cloneNode(false);
          old.replaceWith(c);
          done(false);
        }
      );
    document.head.appendChild(s);
  });
const start = () => {
  if (started) return;
  started = true;
  if (GPU_Q) loadGpu().then(() => (window.RYBAK = new Game()));
  else window.RYBAK = new Game();
};
if (new URLSearchParams(location.search).has('norender')) start();
else {
  requestAnimationFrame(() => setTimeout(start, 30));
  setTimeout(start, 500); // вкладка открыта в фоне: кадра не будет, строим мир и так
}
