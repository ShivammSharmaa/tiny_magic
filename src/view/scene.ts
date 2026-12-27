import * as THREE from 'three';
import type { GameEvent, World } from '../game/world';
import { BOSS_LIST, type BossId } from '../game/elements';
import { BOSSES } from '../game/bosses';
import { MARK_RADIUS, MARK_WARNING } from '../game/mechanics';
import { GOLEM_BODY, WARNING, breathOf, slamRadius, type Golem, type Rock } from '../game/golem';
import type { BossView } from './bosses/boss';
import { DragonView } from './bosses/dragon';
import { GolemView } from './bosses/golem';
import { KrakenView } from './bosses/kraken';
import { RocView } from './bosses/roc';
import { TitanView } from './bosses/titan';
import { TreeView } from './bosses/tree';
import { COLORS, boulder, flat, makeDummy } from './models';
import { PLACE_VIEWS } from './places';
import { Garden } from './places/garden';
import { Weather } from './places/air';
import { shared, type PlaceView } from './places/kit';
import type { Quality } from './quality';
import { Picture } from './picture';
import { SpellView } from './spell-view';
import { colorOf } from './spell-colors';
import { loadout } from '../game/loadout';
import { heightAt, type PlaceId } from '../game/places';
import type { StrikeKind } from '../game/weapons';
import type { SpellKind } from '../spells';
import { inTheWay } from './camera';
import { Follow } from './follow';
import { Life } from './life';
import { ivory, oneBone, spirit } from './family';
import { part, solid, sway } from './look';
import { Stage, type Showing } from './stage';
import { DANGER, edged, inkRing, warning } from './warnings';
import { magicCircle } from './weapons/circle';
import { makeMoon } from './weapons/moons';
import { StrikeView } from './weapons/strikes';
import { lookOf, WizardView } from './wizard-view';

/** Behind the player and a little to the right, turned so that the middle of the screen is where spells go. */
const FOV = 60, CAMERA_BACK = 5.6, CAMERA_UP = 3.3, CAMERA_RIGHT = 1.1, CAMERA_TURN = Math.atan(CAMERA_RIGHT / 15);
const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);

export const BOSS_VIEWS: Record<BossId, new () => BossView> = { golem: GolemView, dragon: DragonView, titan: TitanView, roc: RocView, tree: TreeView, kraken: KrakenView };
/** Seconds between making one boss and the next while there is no fight. Short, so that all are made before anyone has left the title. */
const SPARE = 0.15;

/** The colour each boss's skin turns toward as it loses health. It is painted already, so this colours its paint: the dragon burns to charcoal, and the dark roc to white. */
const HURT_TONE: Record<BossId, THREE.Color> = {
  golem: new THREE.Color(0xf08a68), dragon: new THREE.Color(0x2e2226), titan: new THREE.Color(0x5c8cf0), roc: new THREE.Color(0xfff4e2),
  tree: new THREE.Color(0x6a4438), kraken: new THREE.Color(0xd8689a),
};

/** Draws the arena, the wizards and the boss from the state of the world. It never changes that state. */
export class SceneView {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 400);
  readonly renderer: THREE.WebGLRenderer;
  readonly spells = new SpellView();
  private readonly picture: Picture;
  /** What answers to the fight: loose things, leaves, grass and the ground. */
  readonly life: Life;
  private readonly follow = new Follow();
  /** How much of what isn't needed to play is drawn. */
  private share = 1;
  private readonly strikes = new StrikeView(this.spells, id => this.wizards.get(id)?.look.band ?? 0xffffff);
  /** One of each kind of surface that spells and attacks are made of. Never seen. */
  private readonly samples = new THREE.Group();
  /** What the samples were last made ready for, and how many of the renderer's programs are being kept. */
  private readyFor = 0;
  private keeping = 0;
  /** How much the screen shakes, from 0 to 1. */
  shake = 1;
  /** What the last picture showed: a place, or the character being chosen. */
  private seen: PlaceId | 'stage' | null = null;
  /** While a character is being chosen, they stand here alone and the fight is out of sight. */
  showing: Showing | null = null;

  private readonly stage = new Stage();
  /** Everything that belongs to the fight. */
  private readonly fight = new THREE.Group();
  private readonly weather: Weather;
  private readonly sun: THREE.DirectionalLight;
  /** Where the fight is, and the places that are kept, the last one seen at the end. */
  private readonly places = new Map<PlaceId, PlaceView>();
  /** The place that will probably be needed next. */
  private next: PlaceId | null = null;
  /** Which lamps of the lantern run burn. */
  lamps: (i: number) => boolean = () => true;
  /** How high each wizard stands. */
  private readonly lifts = new Map<number, number>();
  private readonly wizards = new Map<number, WizardView>();
  private readonly spot = new THREE.Vector3();
  private readonly dummy = makeDummy();
  private readonly bosses = new Map<BossId, BossView>();
  private spare = SPARE;
  /** A coloured light under the boss, in the colour of its element. */
  private readonly hellglow = new THREE.PointLight(0xff4a1a, 0, 26, 1.2);
  /** The light of held spells. It is one for all wizards, and shines on whoever holds the brightest, this player first. */
  private readonly glow = new THREE.PointLight(0xffffff, 0, 7, 1.6);
  private readonly breathMark: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private markBoss: BossId = 'golem';
  private readonly rocks = new THREE.InstancedMesh(boulder(0.55, 0.35, 21), flat(COLORS.rock), 8);
  /** What each boss throws besides rocks: fireballs, shards of ice, crackling feathers, thorny seeds and blobs of ink. */
  private readonly shots: Record<NonNullable<Rock['look']>, THREE.InstancedMesh> = {
    fire: new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.6, 1), new THREE.MeshBasicMaterial({ color: 0xff7a1a }), 12),
    ice: new THREE.InstancedMesh(new THREE.ConeGeometry(0.35, 1.4, 5).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xbfeeff }), 12),
    feather: new THREE.InstancedMesh(new THREE.ConeGeometry(0.16, 1.5, 4).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xfff27a }), 12),
    seed: new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.42).scale(0.75, 0.75, 1.5), new THREE.MeshBasicMaterial({ color: 0xd8ff5a }), 12),
    ink: new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.55, 1), new THREE.MeshBasicMaterial({ color: 0x9a5cff }), 12),
  };
  private readonly slamMark: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly chargeMark: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  /** The roc's thunder marks: a ring that fills in until the bolt falls, and the bolt itself. */
  private readonly markViews = Array.from({ length: 8 }, () => {
    const m = (geo: THREE.BufferGeometry, color: number, opacity: number) => new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));
    const group = new THREE.Group(), ring = warning(inkRing(MARK_RADIUS, 0.34), DANGER.roc, 0.95);
    const fill = m(new THREE.CircleGeometry(MARK_RADIUS, 32).rotateX(-Math.PI / 2), DANGER.roc, 0.42), beam = m(new THREE.CylinderGeometry(0.5, 0.9, 18, 8, 1, true).translate(0, 9, 0), 0xfff7b0, 0.9);
    ring.position.y = fill.position.y = 0.08;
    group.add(ring, fill, beam);
    group.visible = false;
    return { group, fill, beam };
  });
  private readonly place = new THREE.Object3D();
  /** Whether the player's system asks for less motion. */
  private readonly calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  private trauma = 0;
  private flinch = 0;
  /** The colour a boss flashes when hit, which is the element that hit it. */
  private hitColor = 0xffffff;
  private readonly firstColor = new Map<THREE.MeshLambertMaterial, THREE.Color>();
  private wobble = 0;
  /** The boss that is see-through right now, because it hides the wizard, and how solid it is drawn, from 0 to 1. */
  private faded: THREE.Object3D | null = null;
  private solid = 1;
  private clock = 0;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, depth: false, powerPreference: 'high-performance' }); // the picture smooths its own edges
    this.picture = new Picture(this.renderer);
    this.weather = new Weather(this.scene, this.renderer);
    this.sun = this.weather.sun;
    this.life = new Life(this.renderer, this.spells);
    this.fight.add(this.life.root);
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.enabled = this.sun.castShadow = true; // for good, see setQuality
    this.sun.shadow.mapSize.set(1024, 1024);
    Object.assign(this.sun.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17, near: 1, far: 50 });
    this.sun.shadow.bias = -0.002;

    const mark = () => {
      const m = warning(new THREE.BufferGeometry(), DANGER.golem);
      m.visible = false;
      return m;
    };
    this.slamMark = mark();
    this.slamMark.geometry = inkRing(slamRadius('golem'));
    this.breathMark = mark();
    this.breathMark.geometry = this.fan('dragon');
    this.chargeMark = mark();
    this.chargeMark.geometry = edged(new THREE.PlaneGeometry(GOLEM_BODY * 2, 14, 12, 40), 12, 40).rotateX(-Math.PI / 2).translate(0, 0, -7);

    this.rocks.frustumCulled = false;
    for (const m of Object.values(this.shots)) m.frustumCulled = false;
    this.rocks.castShadow = true;
    this.scene.add(this.weather.sky, ...this.weather.lights, this.hellglow, this.stage.root, this.fight);
    this.fight.add(this.glow, this.dummy, this.rocks, ...Object.values(this.shots), ...this.markViews.map(v => v.group),
      this.slamMark, this.chargeMark, this.breathMark, this.spells.root, this.strikes.root);
    const plane = new THREE.PlaneGeometry(), ghostly = solid(plane, 0, 0), curved = solid(plane, 0, 0);
    ghostly.material.transparent = true; // as the Stag spirit is
    curved.material.side = THREE.DoubleSide; // as Bark skin is
    const family = new THREE.Mesh(oneBone(), spirit()), bones = new THREE.Mesh(oneBone(), ivory());
    this.samples.add(family, bones, part(plane, 0), solid(plane, 0, 0), ghostly, curved, magicCircle('star', 0, 1), makeMoon('fire', 0).root, new THREE.LineSegments(new THREE.EdgesGeometry(plane), new THREE.LineBasicMaterial({ transparent: true })));
    this.resize();
  }

  resize(): void {
    const { clientWidth: width, clientHeight: height } = this.canvas;
    if (!width || !height) return;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.picture.resize();
  }

  /** How a boss looks. Each is made when it is first needed, or before that while there is no fight. */
  boss(id: BossId): BossView {
    const made = this.bosses.get(id);
    if (made) return made;
    const view = new BOSS_VIEWS[id]();
    view.root.visible = false;
    this.bosses.set(id, view);
    this.fight.add(view.root);
    this.ready(view);
    return view;
  }

  /** How a place looks. It is made when it is first needed. Only this one and the one before it are kept. */
  placeView(id: PlaceId): PlaceView {
    let view = this.places.get(id);
    if (!view) {
      view = new PLACE_VIEWS[id]();
      this.scene.add(view.root);
    }
    this.places.delete(id);
    this.places.set(id, view);
    view.dense?.(this.share);
    for (const [old, { root }] of [...this.places].slice(0, -2)) {
      this.places.delete(old);
      this.scene.remove(root);
      root.traverse(o => {
        const { geometry, material } = o as THREE.Mesh;
        geometry?.dispose();
        (material as THREE.Material | undefined)?.dispose();
        (o as THREE.InstancedMesh).isInstancedMesh && (o as THREE.InstancedMesh).dispose();
      });
    }
    return view;
  }

  /** Says where the next fight will probably be, so that it can be made while nothing is moving yet. */
  expect(id: PlaceId): void { if (!this.places.has(id)) this.next = id; }
  /** Makes the expected place and draws it once where nobody sees it, which puts all of it on the graphics card. */
  private warm(here: PlaceId) {
    const id = this.next;
    if (!id) return;
    this.next = null;
    if (id === here) return;
    const { root } = this.placeView(id), boss = id in BOSS_VIEWS ? this.boss(id as BossId).root : null, { visible } = this.fight, shown = boss?.visible;
    this.placeView(here); // this one is still the last one seen
    root.visible = this.fight.visible = true;
    if (boss) boss.visible = true;
    this.picture.use();
    this.renderer.render(this.scene, this.camera);
    root.visible = false;
    this.fight.visible = visible;
    if (boss) boss.visible = shown!;
    this.keep();
  }

  /** Prepares a boss for the graphics card, both solid and see-through, which need different programs. */
  private ready({ root, body }: BossView) {
    this.compile(root);
    this.setSolid(body, 0.5);
    this.compile(root);
    this.setSolid(body, body === this.faded ? this.solid : 1);
  }

  setQuality(level: Quality): void {
    this.spells.density = [0.35, 0.6, 1, 1][level];
    this.life.dense = this.share = [0.25, 0.5, 1, 1][level];
    this.renderer.setPixelRatio([0.6, 0.75, 1, Math.min(1.5, window.devicePixelRatio)][level]);
    // Really turning shadows off makes Three.js prepare every surface again, which freezes the picture for over a second.
    // So they stay on, but can't be seen and are not drawn any more.
    const { shadow } = this.sun;
    shadow.autoUpdate = level >= 2;
    shadow.intensity = level >= 2 ? 1 : 0;
    this.picture.setQuality(level);
    this.resize();
  }

  /** Reacts to things that happen in an instant. `me` is the wizard on this computer. */
  react(events: GameEvent[], me: number, w: World): void {
    for (const boss of this.bosses.values()) boss.react?.(events);
    if (!this.showing) this.places.get(w.land.place)?.react?.(events, this.spells);
    this.strikes.react(events, w);
    if (!this.showing) this.life.react(events);
    for (const e of events) {
      if (e.type === 'player-hit' && e.who === me) { this.trauma = 0.85; this.follow.jolt(1, Math.random() < 0.5 ? -1 : 1); }
      if (e.type === 'dodge' && e.who === me) this.follow.dash();
      if (e.type === 'slam' || (e.type === 'blocked' && e.who === me)) this.trauma = Math.max(this.trauma, 0.5);
      if (e.type === 'enrage') this.trauma = 1;
      if (e.type === 'breath' || e.type === 'roots' || e.type === 'breach') this.trauma = Math.max(this.trauma, 0.7);
      if (e.type === 'warn' && e.attack === 'breath') this.trauma = Math.max(this.trauma, 0.4); // the roar shakes the screen
      if (e.type === 'explode') this.trauma = Math.max(this.trauma, e.kind === 'rocks' ? 0.6 : 0.3);
      if (e.type === 'golem-hit' && !e.steady) {
        this.flinch = Math.max(this.flinch, e.weapon ? 0.4 : 1); // weapons hit often, so each hit shows less
        this.wobble = Math.max(this.wobble, e.weapon ? 0.5 : 1);
        this.hitColor = e.kind === 'rock' ? 0xffffff : colorOf(e.kind as SpellKind); // it flashes in the colour of what hit it
      }
      if (e.type === 'release' && e.who === me) this.follow.cast();
      if (e.type === 'release') this.wizards.get(e.who as number)?.swing(colorOf(e.kind as SpellKind));
      if (e.type === 'strike') {
        this.wizards.get(e.who as number)?.strike(e.kind as StrikeKind, e.slot as number);
        if (e.kind === 'pound' && e.who === me) this.trauma = Math.max(this.trauma, 0.3);
      }
    }
  }

  draw(w: World, aim: number, pitch: number, dt: number): void {
    this.clock += dt;
    const { showing } = this, here = showing ? 'stage' : w.land.place;
    this.renderer.info.reset();
    if (this.seen !== here) {
      this.picture.spread(showing ? 0 : w.player.x, showing ? 0 : w.player.z);
      this.seen = here;
    }
    this.warm(w.land.place);
    this.drawPlace(w, dt);
    if (!showing) this.life.enter(w);
    const { grade } = this.placeView(w.land.place).air;
    if (this.stage.root.visible !== !!showing) {
      this.stage.root.visible = !!showing;
      this.fight.visible = !showing;
      this.camera.fov = FOV;
      this.camera.clearViewOffset();
      this.sun.position.z = Math.abs(this.sun.position.z) * (showing ? 1 : -1); // light falls on the face of whoever is being chosen
    }
    if (showing) {
      this.stage.draw(showing, this.camera, { width: this.canvas.clientWidth, height: this.canvas.clientHeight }, dt, this.clock);
      this.look(0, 0);
      this.picture.draw(this.scene, this.camera, grade, dt, !this.shake || this.calm.matches);
      return;
    }
    this.drawWizards(w, dt);
    this.drawBoss(w, dt);
    this.drawRocks(w);
    sway.much = this.calm.matches ? 0 : Math.min(1, this.shake);
    this.spells.draw(w, dt);
    this.strikes.draw(w, dt);
    this.life.draw(w, w.paused ? 0 : dt);
    this.moveCamera(w, aim, pitch, dt);
    this.look(w.player.x, w.player.z);
    this.seeThrough(w, dt);
    this.prepare();
    this.picture.draw(this.scene, this.camera, grade, dt, !this.shake || this.calm.matches);
    this.keep();
  }

  /**
   * Gets the graphics card ready for the surfaces of spells and attacks before there are any. Doing it when the first one
   * appears can hold up a frame for a quarter of a second. Each number of lights needs its own.
   */
  private prepare() {
    let lights = 0;
    this.scene.traverseVisible(o => { if ((o as THREE.Light).isLight) lights++; });
    if (lights === this.readyFor) return;
    this.readyFor = lights;
    this.compile(this.samples);
    for (const view of this.bosses.values()) this.ready(view);
  }
  private compile(things: THREE.Object3D) {
    this.picture.use();
    this.renderer.compile(things, this.camera, this.scene);
    this.keep();
  }
  /** Three.js throws a program away with the last surface that uses it. Spells come and go, so theirs would be made again for each cast. */
  private keep() {
    const programs = this.renderer.info.programs ?? [];
    for (; this.keeping < programs.length; this.keeping++) programs[this.keeping].usedTimes++;
  }

  private drawPlace(w: World, dt: number) {
    const here = this.placeView(w.land.place);
    if (here instanceof Garden) here.lit = i => this.lamps(i);
    for (const { root } of this.places.values()) root.visible = root === here.root;
    this.weather.set(here.air);
    shared.time.value = this.clock;
    here.draw?.({ land: w.land, w, dt: w.paused ? 0 : dt, clock: this.clock, spells: this.spells });
  }
  /** Tells tall things where the wizard is, so that they can be seen through in front of them. */
  private look(x: number, z: number) {
    this.camera.updateMatrixWorld();
    shared.who.value.set(x, 1.15, z).applyMatrix4(this.camera.matrixWorldInverse);
  }

  private moveCamera({ player: p, land }: World, aim: number, pitch: number, dt: number) {
    const { follow } = this;
    follow.step({ x: p.x, z: p.z, up: heightAt(land, p), aim }, dt, this.shake * (this.calm.matches ? 0 : 1));
    this.trauma = Math.max(0, this.trauma - dt * 2.2);
    const jolt = this.trauma ** 2 * 0.25 * this.shake, t = this.clock * 38;
    this.camera.position.set(
      follow.x - Math.sin(aim) * CAMERA_BACK + Math.cos(aim) * CAMERA_RIGHT + Math.sin(t) * jolt,
      follow.up + Math.max(0.6, CAMERA_UP - pitch * 4) + Math.sin(t * 1.3) * jolt,
      follow.z + Math.cos(aim) * CAMERA_BACK + Math.sin(aim) * CAMERA_RIGHT + Math.cos(t * 0.9) * jolt,
    );
    this.camera.rotation.set(pitch - 0.14, -aim + CAMERA_TURN, follow.roll, 'YXZ');
    if (Math.abs(this.camera.fov - FOV - follow.wide) > 0.01) { this.camera.fov = FOV + follow.wide; this.camera.updateProjectionMatrix(); }
  }

  /** Fades a boss that has got between the camera and the wizard, and brings it back once it is out of the way. */
  private seeThrough({ golem: g, player }: World, dt: number) {
    const body = g && !g.dummy ? this.boss(g.boss).body : null, hides = !!body && inTheWay(this.camera.position, player, g!);
    if (this.faded && this.faded !== body) { this.setSolid(this.faded, 1); this.faded = null; } // another fight has begun
    if (!body || (!this.faded && !hides)) return;
    const solid = this.faded ? this.solid : 1, next = solid + ((hides ? 0.16 : 1) - solid) * ease(12, dt);
    this.solid = !hides && next > 0.97 ? 1 : next;
    this.faded = this.solid < 1 ? body : null;
    this.setSolid(body, this.solid);
  }

  private setSolid(body: THREE.Object3D, solid: number) {
    const faded = solid < 1;
    body.traverse(part => {
      const look = (part as THREE.Mesh).material as THREE.Material | undefined;
      if (!look) return;
      if (look.transparent !== faded) Object.assign(look, { transparent: faded, depthWrite: !faded, needsUpdate: true });
      look.opacity = solid;
    });
  }

  /** Where a spot in the arena is on the screen, in pixels. `seen` is false behind the camera. */
  project(x: number, y: number, z: number): { x: number; y: number; seen: boolean } {
    const p = this.spot.set(x, y, z).project(this.camera);
    return { x: ((p.x + 1) / 2) * this.canvas.clientWidth, y: ((1 - p.y) / 2) * this.canvas.clientHeight, seen: p.z < 1 };
  }

  private drawWizards(w: World, dt: number) {
    for (const p of w.players) {
      const wants = lookOf(p, w.players);
      let look = this.wizards.get(p.id);
      if (look && (look.look.who !== wants.who || look.look.accent !== wants.accent || look.look.band !== wants.band)) { this.fight.remove(look.root); look.dispose(); look = undefined; }
      if (!look) {
        look = new WizardView(wants);
        this.wizards.set(p.id, look);
        this.fight.add(look.root);
      }
      look.draw(p, dt, this.clock, {
        team: w.players.length > 1, rival: w.duel !== null && p.side !== w.player.side, shadow: w.duel !== null && !w.online && p !== w.player, motion: this.calm.matches ? 0 : Math.min(1, this.shake), hidden: w.effects.some(e => e.kind === 'runestorm' && e.by === p.id), time: w.time,
        elements: loadout(p.kit)?.build.elements, out: w.strikes.filter(s => s.kind === 'moon' && s.by === p.id && s.age >= 0).map(s => s.slot),
      });
      const was = this.lifts.get(p.id) ?? 0, lift = was + (heightAt(w.land, p) - was) * ease(16, dt);
      this.lifts.set(p.id, lift);
      look.root.position.y = lift;
    }
    for (const [id, look] of this.wizards) {
      if (w.players.some(p => p.id === id)) continue;
      this.fight.remove(look.root);
      look.dispose();
      this.wizards.delete(id);
    }
    let from = this.wizards.get(w.me)?.glow;
    if (!from?.bright) for (const { glow } of this.wizards.values()) if (glow.bright > (from?.bright ?? 0)) from = glow;
    this.glow.intensity = (from?.bright ?? 0) * 9;
    if (!from?.bright) return;
    this.glow.color.copy(from.color);
    from.lamp.getWorldPosition(this.glow.position);
  }

  private drawBoss(w: World, dt: number) {
    const g = w.golem!, real = !g.dummy;
    this.dummy.visible = g.dummy;
    if (w.duel) { // the rival it stands for is drawn as a wizard
      for (const { root } of this.bosses.values()) root.visible = false;
      for (const mark of [this.slamMark, this.chargeMark, this.breathMark]) mark.visible = false;
      this.drawMarks([]);
      this.hellglow.intensity = 0;
      return;
    }
    this.flinch = Math.max(0, this.flinch - dt * 4);
    this.wobble = Math.max(0, this.wobble - dt * 1.1);
    const glow = BOSSES[g.boss].glow;
    this.hellglow.color.setHex(glow);
    this.hellglow.intensity = real && g.boss !== 'golem' ? (g.boss === 'roc' ? 7 + Math.max(0, Math.sin(this.clock * 31)) * 9 : 9 + Math.sin(this.clock * 9) * 2 + Math.sin(this.clock * 23) * 1.5) : 0;
    this.hellglow.position.set(g.x, g.boss === 'roc' ? 2.0 : 1.2, g.z);
    if (this.markBoss !== g.boss) {
      this.markBoss = g.boss;
      this.slamMark.geometry.dispose();
      this.slamMark.geometry = inkRing(slamRadius(g.boss));
      this.breathMark.geometry.dispose();
      this.breathMark.geometry = this.fan(g.boss);
      for (const mark of [this.slamMark, this.chargeMark, this.breathMark]) mark.material.color.setHex(DANGER[g.boss]);
    }
    this.drawMarks(g.marks ?? []);
    const warned = g.attack && g.state === 'warn' ? 1 - Math.max(0, g.timer) / WARNING[g.attack] : 0;
    this.drawWarnings(g, warned);
    for (const [id, { root }] of this.bosses) root.visible = real && id === g.boss;
    if (!real) {
      this.dummy.position.set(g.x, 0, g.z);
      this.dummy.rotation.set(-Math.sin(this.wobble * 22) * this.wobble * 0.28, 0, 0);
      this.makeNext(dt);
      return;
    }
    const look = this.boss(g.boss), { skin } = look;
    look.root.visible = true;
    look.draw({ g, dt, clock: this.clock, warned, flinch: this.flinch, won: w.phase === 'won', paused: w.paused, spells: this.spells });
    this.tone(skin, g);
    // It shines in the colour of what hit it, blue while slowed or wet, and orange while it burns or its stoneskin is cracked open.
    const state = g.slowLeft > 0 ? 0x3f7fd0 : g.burnLeft > 0 ? 0xb04010 : g.soakLeft > 0 ? 0x2a7fc0 : g.boss === 'golem' && g.crackedLeft > 0 ? 0xff7a2a : null;
    skin.emissive.setHex(state ?? (g.enraged ? 0x701808 : this.hitColor));
    skin.emissiveIntensity = Math.max(this.flinch * 0.6, state !== null ? 0.3 : g.enraged ? 0.16 + Math.sin(this.clock * 10) * 0.1 : 0);
  }

  /** Makes the bosses one by one while there is no fight, so that none has to be made when its fight begins. */
  private makeNext(dt: number) {
    this.spare -= dt;
    if (this.spare > 0) return;
    this.spare = SPARE;
    const next = BOSS_LIST.find(id => !this.bosses.has(id));
    if (next) this.boss(next);
  }

  /** Marks on the ground that show where a slam, a charge or a breath will land. The kraken's tide lifts them to the top of the water. */
  private drawWarnings(g: Golem, warned: number) {
    const level = this.bosses.get(g.boss)?.level ?? 0, up = level > 0.02 ? level + 0.08 : 0, rises = { slam: 0.07, charge: 0.06, breath: 0.06 };
    const opacity = { slam: 0.55 + warned * 0.45, charge: 0.45 + warned * 0.5, breath: 0.45 + warned * 0.5 };
    for (const [attack, mark] of [['slam', this.slamMark], ['charge', this.chargeMark], ['breath', this.breathMark]] as const) {
      mark.visible = !g.dummy && g.attack === attack && g.state === 'warn';
      mark.position.set(g.x, up + rises[attack], g.z);
      mark.rotation.y = -g.angle;
      mark.material.opacity = opacity[attack];
    }
  }

  /** The roc's marks. Each ring fills in as the bolt gets near, and the bolt flashes where it lands. */
  private drawMarks(marks: { x: number; z: number; t: number }[]) {
    this.markViews.forEach((v, i) => {
      const m = marks[i];
      v.group.visible = !!m;
      if (!m) return;
      v.group.position.set(m.x, 0, m.z);
      const warned = Math.min(1, Math.max(0, 1 - m.t / MARK_WARNING)), struck = m.t <= 0;
      v.fill.scale.setScalar(Math.max(0.05, warned));
      v.fill.visible = !struck;
      v.beam.visible = struck;
      v.beam.material.opacity = struck ? Math.max(0, 1 + m.t * 3) : 0;
    });
  }

  /** As a boss is hurt its skin shifts from its own colour toward a hotter, angrier one, so how the fight is going shows on it. */
  private tone(skin: THREE.MeshLambertMaterial, g: { boss: BossId; hp: number; maxHp: number }) {
    let first = this.firstColor.get(skin);
    if (!first) this.firstColor.set(skin, (first = skin.color.clone()));
    skin.color.copy(first).lerp(HURT_TONE[g.boss], Math.min(1, Math.max(0, 1 - g.hp / g.maxHp)) * 0.8);
  }

  /** A flat fan on the ground, as wide and long as a boss's breath. */
  private fan(boss: BossId): THREE.BufferGeometry {
    const { range, half } = breathOf(boss);
    return edged(new THREE.RingGeometry(0.01, Math.max(1, range), 36, 30, Math.PI / 2 - Math.max(0.05, half), Math.max(0.1, half * 2)), 36, 30).rotateX(-Math.PI / 2);
  }

  private drawRocks(w: World) {
    const stones = w.rocks.filter(r => !r.look).slice(0, 8);
    this.place.rotation.set(0, 0, 0);
    const put = (mesh: THREE.InstancedMesh, list: Rock[], spin: boolean) => {
      mesh.count = list.length;
      list.forEach((rock, i) => {
        this.place.position.set(rock.x, 1.1, rock.z);
        if (spin) this.place.rotation.set(this.clock * 7, this.clock * 5, 0);
        else this.place.rotation.set(0, Math.atan2(-rock.dx, -rock.dz) + Math.PI, 0); // points the way it flies
        this.place.scale.setScalar(rock.look === 'fire' ? 1 + Math.sin(this.clock * 30 + i) * 0.15 : 1);
        this.place.updateMatrix();
        mesh.setMatrixAt(i, this.place.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    };
    put(this.rocks, stones, true);
    for (const look of Object.keys(this.shots) as (keyof typeof this.shots)[]) {
      const list = w.rocks.filter(r => r.look === look).slice(0, 12);
      put(this.shots[look], list, look === 'fire' || look === 'ink');
      if (look === 'fire') for (const ball of list) this.spells.embers(ball.x, ball.z, 0.03);
    }
    this.place.scale.setScalar(1);
    this.place.rotation.set(0, 0, 0);
  }
}
