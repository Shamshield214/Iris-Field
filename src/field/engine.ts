import { lorentzPush, memoryStep } from "@/field/dynamics"
import {
  FIELD_PERIOD,
  PAIR_DT,
  RELAX_RATE,
  diagnose,
  fluxField,
  pushClock,
  seededPair,
  shearField,
  startClock,
  stepClock,
  scienceFrameDt,
  takeSteps,
  visualFrameDt,
  type FieldFn,
  type PairClock,
  type Phase,
} from "@/field/compare"
import { createStandingWave, stepWave, waveDt, waveError, type WaveState } from "@/field/wave"
import {
  PIC_DT,
  cloneFrozen,
  createPic,
  energyError,
  meanSeparation,
  stepPic,
  type PicKind,
  type PicState,
} from "@/field/pic"
import {
  EM_DT,
  createEmpic,
  emCflAllows,
  energyError as emEnergyError,
  fieldPlotFraction,
  stepEmpic,
  type EmKind,
  type EmState,
} from "@/field/em-pic"
import {
  EM2_DT,
  createEm2,
  energyError as em2EnergyError,
  stepEm2,
  type Em2State,
} from "@/field/em-pic-2d"
import {
  CHARGE_DT,
  CHARGE_E0,
  boris,
  electricWork,
  kinetic,
  planeWave,
  type Charge,
} from "@/field/plane-wave"
import { fluxFlow, lorentzField, shearFlow, type Sample } from "@/field/flows"
import {
  backgroundMeta,
  fieldMeta,
  linkRadius,
  type FieldId,
  type Readout,
  type Runtime,
  DEFAULT_SETTINGS,
} from "@/field/types"

const CAP = 2200
const HUES = 48
const SPARKS = 72
const MAX_EDDIES = 16
const MAX_RINGS = 6

type Em2View = "wave" | "gyro" | "filament"

type Eddy = { x: number; y: number; strength: number; R: number; age: number; ttl: number }
type Ring = { x: number; y: number; age: number; ttl: number }
type Spark = { x: number; y: number; vx: number; vy: number; life: number; hue: number }

const EMPTY_READOUT: Readout = {
  speed: 0,
  circ: 0,
  scalar: 0,
  links: 0,
  n: 0,
  sep: 0,
  sepMax: 0,
  alignIdeal: 1,
  alignRelax: 1,
  slip: 0,
  series: [],
  wave: false,
  waveErr: 0,
  pair: false,
  backlog: 0,
  chargeK: 0,
  chargeW: 0,
  chargeGap: 0,
  chargeAlign: 0,
  pic: false,
  picK: 0,
  picW: 0,
  picErr: 0,
  picGauss: 0,
  picNeut: 0,
  picSep: 0,
  picSeries: [],
  em: false,
  emK: 0,
  emW: 0,
  emErr: 0,
  emGauss: 0,
  emCont: 0,
  emS: 0,
  emSeries: [],
  emAccount: 0,
  emIn: 0,
  emOut: 0,
  em2: false,
  em2K: 0,
  em2W: 0,
  em2B: 0,
  em2Err: 0,
  em2Gauss: 0,
  em2Cont: 0,
  em2Div: 0,
  em2Time: 0,
  em2Series: [],
}

export class FieldEngine {
  private canvas: HTMLCanvasElement
  private ctx: CanvasRenderingContext2D
  private params: Runtime = { ...DEFAULT_SETTINGS, reduced: false }
  private dpr = 1
  private w = 1
  private h = 1
  private short = 1
  private time = 0
  private last = 0
  private paused = false
  private once = false
  private count = 0
  private rgb = { r: 7, g: 8, b: 12 }
  private light = false
  private colorKey: boolean | null = null
  private cores: string[] = []
  private halos: string[] = []
  private vignette: CanvasGradient | null = null
  private segs: number[][] = Array.from({ length: HUES }, () => [])
  private linkCo: number[] = []
  private linkCounter: number[] = []
  private buckets = new Map<number, number[]>()
  private pool: number[][] = []
  private used: number[][] = []
  private sample: Sample = { x: 0, y: 0, scalar: 0 }
  private kick = { x: 0, y: 0 }
  private pointer = { x: 0, y: 0, vx: 0, vy: 0, inside: false, down: false, t: 0, stamp: 0 }
  private eddies: Eddy[] = []
  private rings: Ring[] = []
  private sparks: Spark[] = Array.from({ length: SPARKS }, () => ({
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    life: 0,
    hue: 28,
  }))
  private sparkCursor = 0
  private seen = new Set<number>()
  private x = new Float32Array(CAP)
  private y = new Float32Array(CAP)
  private vx = new Float32Array(CAP)
  private vy = new Float32Array(CAP)
  private mx = new Float32Array(CAP)
  private my = new Float32Array(CAP)
  private hue = new Float32Array(CAP)
  private q = new Float32Array(CAP)
  private pairIdeal: Phase[] = []
  private pairRelax: Phase[] = []
  private pairField: FieldFn | null = null
  private pairBox = 1
  private pairLambda = 1
  private pairLambdaCustom: number | null = null
  private pairClock: PairClock | null = null
  private pairSeed = 214
  private pairCount = 36
  private showSwarm = true
  private showIdeal = false
  private showRelax = false
  private showWave = false
  private pairSep = 0
  private pairSepMax = 0
  private pairAlignI = 1
  private pairAlignR = 1
  private pairSlip = 0
  private pairSeries: number[] = []
  private seriesNext = 0.0625
  private wave: WaveState = createStandingWave()
  private waveAcc = 0
  private waveErr = 0
  private showCharges = false
  private charges: Charge[] = []
  private chargeAcc = 0
  private chargeTime = 0
  private chargeWork = 0
  private chargeK0 = 0
  private chargeK = 0
  private chargeGap = 0
  private chargeAlign = 0
  private backlog = 0
  private showPic = false
  private picCase: PicKind = "oscillation"
  private pic: PicState | null = null
  private picTwin: PicState | null = null
  private picAcc = 0
  private picSep = 0
  private picSeries: number[] = []
  private picSeriesNext = 0.25
  private showEm = false
  private emCase: EmKind = "packet"
  private em: EmState | null = null
  private emAcc = 0
  private emSeries: number[] = []
  private emSeriesNext = 0.25
  private showEm2 = false
  private em2Case: Em2View = "filament"
  private em2: Em2State | null = null
  private em2Acc = 0
  private em2Mag = 0
  private em2Series: number[] = []
  private em2SeriesNext = 0.4
  private em2Palette: string[] = []
  private em2PaletteLight: boolean | null = null
  private pairOn = false
  private speedSum = 0
  private circSum = 0
  private scalarSum = 0
  private linkCount = 0
  readout: Readout = { ...EMPTY_READOUT }

  constructor(canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext("2d", { alpha: false })
    if (!ctx) throw new Error("Canvas 2D is not available")
    this.canvas = canvas
    this.ctx = ctx
    this.applyBackground()
    this.resize()
    this.setCount(this.params.count)
    this.initPair()
    this.initCharges()
    this.initPic()
    this.initEm()
    this.initEm2()
  }

  setParams(next: Runtime) {
    const prev = this.params.background
    const prevCount = this.params.count
    const prevField = this.params.field
    this.params = { ...next }
    if (next.background !== prev) {
      this.applyBackground()
      this.vignette = null
      this.colorKey = null
    }
    if (next.count !== prevCount) this.setCount(next.count)
    if (next.field !== prevField) this.initPair()
  }

  setLayers(layers: {
    swarm: boolean
    ideal: boolean
    relax: boolean
    wave: boolean
    charges: boolean
    pic: boolean
    em: boolean
    em2: boolean
  }) {
    this.showSwarm = layers.swarm
    this.showIdeal = layers.ideal
    this.showRelax = layers.relax
    this.showWave = layers.wave
    this.showCharges = layers.charges
    this.showPic = layers.pic
    this.showEm = layers.em
    this.showEm2 = layers.em2
  }

  setRelax(lambda: number) {
    this.pairLambdaCustom = lambda
    this.pairLambda = lambda
  }

  clearRelax() {
    this.pairLambdaCustom = null
  }

  setSeed(seed: number) {
    this.pairSeed = Math.max(1, Math.round(seed))
    this.initPair()
  }

  setPicCase(kind: PicKind) {
    if (kind !== "equilibrium" && kind !== "oscillation" && kind !== "twostream") return
    this.picCase = kind
    this.initPic()
  }

  setEmCase(kind: EmKind) {
    if (kind !== "packet" && kind !== "plasma" && kind !== "cutoff") return
    this.emCase = kind
    this.initEm()
  }

  setEm2Case(kind: Em2View) {
    if (kind !== "wave" && kind !== "gyro" && kind !== "filament") return
    this.em2Case = kind
    this.initEm2()
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect()
    const w = Math.max(1, rect.width)
    const h = Math.max(1, rect.height)
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const oldW = this.w
    const oldH = this.h
    this.w = w
    this.h = h
    this.short = Math.max(1, Math.min(w, h))
    this.dpr = dpr
    this.canvas.width = Math.round(w * dpr)
    this.canvas.height = Math.round(h * dpr)
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    if (oldW > 2 && oldH > 2 && this.count > 0) {
      const sx = w / oldW
      const sy = h / oldH
      for (let i = 0; i < this.count; i++) {
        this.x[i] *= sx
        this.y[i] *= sy
      }
    }
    this.vignette = null
    this.paintClear(1)
  }

  pointerMove(x: number, y: number, down: boolean, now: number) {
    const p = this.pointer
    const dt = p.t > 0 ? Math.max(0.008, (now - p.t) / 1000) : 0.016
    if (p.t > 0) {
      let vx = (x - p.x) / dt
      let vy = (y - p.y) / dt
      const m = Math.hypot(vx, vy)
      const cap = this.short * 5
      if (m > cap) {
        vx *= cap / m
        vy *= cap / m
      }
      p.vx = vx
      p.vy = vy
    }
    const moved = Math.hypot(x - p.x, y - p.y)
    const wasDown = p.down
    p.x = x
    p.y = y
    p.inside = true
    p.down = down
    p.t = now
    if (down && (!wasDown || moved > 26)) {
      this.stampEddy(x, y)
      this.stampRing(x, y)
      if (!wasDown || Math.hypot(p.vx, p.vy) > 280) this.emitSparks(x, y, 6)
    }
  }

  pointerUp(kind: string) {
    this.pointer.down = false
    if (kind === "touch") this.pointer.inside = false
  }

  pointerLeave() {
    this.pointer.inside = false
    this.pointer.down = false
  }

  clearTrails() {
    this.paintClear(1)
  }

  reset() {
    this.time = 0
    this.eddies.length = 0
    this.rings.length = 0
    for (const s of this.sparks) s.life = 0
    for (let i = 0; i < this.count; i++) this.spawn(i)
    this.wave = createStandingWave()
    this.waveAcc = 0
    this.waveErr = 0
    this.initPair()
    this.initCharges()
    this.initPic()
    this.initEm()
    this.initEm2()
    this.paintClear(1)
  }

  setPaused(paused: boolean) {
    this.paused = paused
    if (paused) this.last = 0
  }

  step() {
    this.once = true
  }

  frame(now: number): Readout {
    if (this.w < 2 || this.h < 2) return this.readout
    if (this.paused && !this.once) {
      this.last = now
      return this.readout
    }
    const manual = this.once
    this.once = false
    const dt = manual
      ? PAIR_DT
      : this.last === 0
        ? 0.016
        : Math.min(0.033, (now - this.last) / 1000)
    this.last = now
    if (manual) {
      const visual = visualFrameDt(PAIR_DT, this.params.reduced)
      this.time += visual
      this.decayPointer(visual)
      this.decayEddies(visual)
      this.integrate(visual)
      this.stepPairFixed()
      this.stepSelectedOnce()
    } else {
      const visual = visualFrameDt(dt, this.params.reduced)
      const clock = scienceFrameDt(dt)
      this.time += visual
      this.decayPointer(visual)
      this.decayEddies(visual)
      this.integrate(visual)
      this.accumulatePair(clock)
      this.accumulateWave(clock)
      this.accumulateCharges(clock)
      this.accumulatePic(clock)
      this.accumulateEm(clock)
      this.accumulateEm2(clock)
    }
    this.buildLinks()
    this.draw(dt)
    this.readout = {
      n: this.count,
      speed: this.count ? this.speedSum / this.count / this.short : 0,
      circ: this.count ? this.circSum / (this.count * this.short * this.short * 0.08) : 0,
      scalar: this.count ? this.scalarSum / this.count : 0,
      links: this.linkCount,
      sep: this.pairSep,
      sepMax: this.pairSepMax,
      alignIdeal: this.pairAlignI,
      alignRelax: this.pairAlignR,
      slip: this.pairSlip,
      series: this.pairSeries,
      wave: this.showWave,
      waveErr: this.waveErr,
      pair: this.pairOn,
      backlog: this.backlogSeconds(),
      chargeK: this.chargeK,
      chargeW: this.chargeWork,
      chargeGap: this.chargeGap,
      chargeAlign: this.chargeAlign,
      pic: this.showPic,
      picK: this.pic?.kinetic ?? 0,
      picW: this.pic?.field ?? 0,
      picErr: this.pic ? energyError(this.pic) : 0,
      picGauss: this.pic?.gauss ?? 0,
      picNeut: this.pic?.neutrality ?? 0,
      picSep: this.picSep,
      picSeries: this.picSeries,
      em: this.showEm,
      emK: this.em?.kinetic ?? 0,
      emW: this.em?.field ?? 0,
      emErr: this.em ? emEnergyError(this.em) : 0,
      emGauss: this.em?.gauss ?? 0,
      emCont: this.em?.continuity ?? 0,
      emS: this.em?.poynting ?? 0,
      emSeries: this.emSeries,
      emAccount: this.em?.account ?? 0,
      emIn: this.em?.injected ?? 0,
      emOut: this.em?.outgoing ?? 0,
      em2: this.showEm2,
      em2K: this.em2?.kinetic ?? 0,
      em2W: this.em2?.field ?? 0,
      em2B: this.em2Mag,
      em2Err: this.em2 ? em2EnergyError(this.em2) : 0,
      em2Gauss: this.em2?.gauss ?? 0,
      em2Cont: this.em2?.continuity ?? 0,
      em2Div: this.em2?.divB ?? 0,
      em2Time: this.em2?.time ?? 0,
      em2Series: this.em2Series,
    }
    return this.readout
  }

  screenshot(): Promise<Blob> {
    const out = document.createElement("canvas")
    out.width = this.canvas.width
    out.height = this.canvas.height
    const o = out.getContext("2d")
    if (!o) return Promise.reject(new Error("Could not copy the field"))
    o.drawImage(this.canvas, 0, 0)
    const dpr = this.dpr
    const bar = Math.round(44 * dpr)
    o.fillStyle = "rgba(7, 8, 12, 0.58)"
    o.fillRect(0, out.height - bar, out.width, bar)
    o.fillStyle = "#ebe2d4"
    o.font = `500 ${Math.round(12 * dpr)}px ui-monospace, monospace`
    o.textBaseline = "middle"
    const meta = fieldMeta(this.params.field)
    o.fillText(
      `IRIS FIELD   ${meta.label}   ${meta.eq}   illustrative`,
      Math.round(16 * dpr),
      out.height - bar / 2,
    )
    return new Promise((resolve, reject) => {
      out.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Empty image"))), "image/png")
    })
  }

  private applyBackground() {
    const bg = backgroundMeta(this.params.background)
    this.light = bg.light
    const n = parseInt(bg.hex.slice(1), 16)
    this.rgb = { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 }
  }

  private speedPx() {
    return this.short * 0.2 * this.params.force
  }

  private setCount(n: number) {
    const next = Math.max(0, Math.min(CAP, Math.round(n)))
    if (this.w > 2) {
      for (let i = this.count; i < next; i++) this.spawn(i)
    }
    this.count = next
  }

  private initPair() {
    const field = this.params.field
    this.pairSeries = []
    this.seriesNext = 0.0625
    if (field !== "flux" && field !== "shear") {
      this.pairOn = false
      this.pairField = null
      this.pairClock = null
      this.pairIdeal = []
      this.pairRelax = []
      this.pairSep = 0
      this.pairSepMax = 0
      this.pairAlignI = 1
      this.pairAlignR = 1
      this.pairSlip = 0
      return
    }
    this.pairOn = true
    this.pairField = field === "flux" ? fluxField : shearField
    this.pairBox = FIELD_PERIOD[field]
    this.pairLambda = this.pairLambdaCustom ?? RELAX_RATE[field]
    const start = seededPair(this.pairCount, this.pairSeed, this.pairBox, this.pairField, 0)
    this.pairClock = startClock(start)
    this.pairIdeal = this.pairClock.ideal
    this.pairRelax = this.pairClock.relax
    this.pairSep = 0
    this.pairSepMax = 0
    this.pairAlignI = 1
    this.pairAlignR = 1
    this.pairSlip = 0
  }

  private notePair() {
    if (!this.pairClock || !this.pairField) return
    const diag = diagnose(
      this.pairClock.ideal,
      this.pairClock.relax,
      this.pairField,
      this.pairClock.time,
      this.pairBox,
    )
    this.pairSep = diag.sepMean
    this.pairSepMax = diag.sepMax
    this.pairAlignI = diag.alignIdeal
    this.pairAlignR = diag.alignRelax
    this.pairSlip = diag.slip
    this.pairIdeal = this.pairClock.ideal
    this.pairRelax = this.pairClock.relax
    if (this.pairClock.time + 1e-12 >= this.seriesNext) {
      this.pairSeries.push(diag.sepMean)
      if (this.pairSeries.length > 64) this.pairSeries.shift()
      this.seriesNext += 0.0625
    }
  }

  private stepSelectedOnce() {
    if (this.showWave) {
      const dt = waveDt(this.wave.phi.length)
      stepWave(this.wave, dt)
      this.waveErr = waveError(this.wave)
      this.waveAcc = 0
    }
    if (this.showCharges) {
      this.stepCharges()
      this.chargeAcc = 0
    }
    if (this.showPic && this.pic && this.picTwin) {
      stepPic(this.pic, PIC_DT)
      stepPic(this.picTwin, PIC_DT)
      this.picAcc = 0
      this.notePic()
    }
    if (this.showEm && this.em && emCflAllows(this.em.dx, EM_DT)) {
      stepEmpic(this.em, EM_DT)
      this.emAcc = 0
      this.noteEm()
    }
    if (this.showEm2 && this.em2) {
      stepEm2(this.em2)
      this.em2Acc = 0
      this.noteEm2()
    }
  }

  private accumulatePair(frameDt: number) {
    if (!this.pairClock || !this.pairField || !this.pairOn) return
    const steps = pushClock(
      this.pairClock,
      frameDt,
      this.pairField,
      this.pairLambda,
      this.pairBox,
      PAIR_DT,
      4,
    )
    if (steps > 0) this.notePair()
  }

  private stepPairFixed() {
    if (!this.pairClock || !this.pairField || !this.pairOn) return
    stepClock(this.pairClock, this.pairField, this.pairLambda, this.pairBox, PAIR_DT)
    this.notePair()
  }

  private accumulateWave(frameDt: number) {
    const dt = waveDt(this.wave.phi.length)
    const taken = takeSteps(this.waveAcc, frameDt, dt, 6)
    this.waveAcc = taken.acc
    for (let n = 0; n < taken.steps; n++) stepWave(this.wave, dt)
    if (taken.steps > 0) this.waveErr = waveError(this.wave)
  }

  private initCharges() {
    const count = 5
    const span = Math.PI * 2
    this.charges = []
    this.chargeTime = 0
    this.chargeAcc = 0
    this.chargeWork = 0
    let initial = 0
    for (let i = 0; i < count; i++) {
      const x = ((i + 0.5) * span) / count
      const wave = planeWave(x, 0, CHARGE_E0)
      this.charges.push({
        x,
        y: 0,
        z: 0,
        vx: -wave.e.x * CHARGE_DT * 0.5,
        vy: -wave.e.y * CHARGE_DT * 0.5,
        vz: -wave.e.z * CHARGE_DT * 0.5,
        q: 1,
        m: 1,
      })
      initial += kinetic(this.charges[i])
    }
    this.chargeK0 = initial
    this.noteCharges()
  }

  private noteCharges() {
    let energy = 0
    let align = 0
    let aligned = 0
    for (const particle of this.charges) {
      energy += kinetic(particle)
      const wave = planeWave(particle.x, this.chargeTime, CHARGE_E0)
      const v = Math.hypot(particle.vx, particle.vy, particle.vz)
      const e = Math.hypot(wave.e.x, wave.e.y, wave.e.z)
      if (v > 1e-8 && e > 1e-8) {
        align += (particle.vx * wave.e.x + particle.vy * wave.e.y + particle.vz * wave.e.z) / (v * e)
        aligned += 1
      }
    }
    this.chargeK = energy
    this.chargeAlign = aligned ? align / aligned : 0
    this.chargeGap = Math.abs(energy - this.chargeK0 - this.chargeWork)
  }

  private stepCharges() {
    let work = 0
    for (let i = 0; i < this.charges.length; i++) {
      const particle = this.charges[i]
      const wave = planeWave(particle.x, this.chargeTime, CHARGE_E0)
      const next = boris(particle, wave.e, wave.b, CHARGE_DT)
      work += electricWork(particle, next, wave.e, CHARGE_DT)
      this.charges[i] = next
    }
    this.chargeWork += work
    this.chargeTime += CHARGE_DT
    this.noteCharges()
  }

  private accumulateCharges(frameDt: number) {
    const taken = takeSteps(this.chargeAcc, frameDt, CHARGE_DT, 4)
    this.chargeAcc = taken.acc
    for (let n = 0; n < taken.steps; n++) this.stepCharges()
  }

  private initPic() {
    const spec =
      this.picCase === "twostream"
        ? { ng: 64, ppc: 16, dt: PIC_DT, amplitude: 0.01 }
        : this.picCase === "oscillation"
          ? { ng: 64, ppc: 12, dt: PIC_DT, amplitude: 0.05 }
          : { ng: 64, ppc: 8, dt: PIC_DT }
    this.pic = createPic(this.picCase, spec)
    this.picTwin = cloneFrozen(this.pic)
    this.picAcc = 0
    this.picSep = 0
    this.picSeries = [this.pic.field]
    this.picSeriesNext = 0.25
  }

  private notePic() {
    if (!this.pic || !this.picTwin) return
    this.picSep = meanSeparation(this.pic, this.picTwin)
    if (this.pic.time + 1e-12 >= this.picSeriesNext) {
      this.picSeries.push(this.pic.field)
      if (this.picSeries.length > 64) this.picSeries.shift()
      this.picSeriesNext += 0.25
    }
  }

  private accumulatePic(frameDt: number) {
    if (!this.showPic || !this.pic || !this.picTwin) return
    const taken = takeSteps(this.picAcc, frameDt, PIC_DT, 4)
    this.picAcc = taken.acc
    for (let n = 0; n < taken.steps; n++) {
      stepPic(this.pic, PIC_DT)
      stepPic(this.picTwin, PIC_DT)
    }
    if (taken.steps > 0) this.notePic()
  }

  private initEm() {
    const spec =
      this.emCase === "plasma"
        ? { ng: 64, ppc: 8, dt: EM_DT, amplitude: 0.02 }
        : this.emCase === "cutoff"
          ? { L: 4, dx: 0.05, dt: EM_DT, ppc: 4, amplitude: 0.01, omega: 0.5, prepared: true }
          : { ng: 128, dt: EM_DT, amplitude: 0.25, sigma: Math.PI / 4 }
    this.em = createEmpic(this.emCase, spec)
    this.emAcc = 0
    this.emSeries = [this.em.field]
    this.emSeriesNext = 0.25
  }

  private noteEm() {
    if (!this.em) return
    if (this.em.time + 1e-12 >= this.emSeriesNext) {
      this.emSeries.push(this.em.field)
      if (this.emSeries.length > 64) this.emSeries.shift()
      this.emSeriesNext += 0.25
    }
  }

  private accumulateEm(frameDt: number) {
    if (!this.showEm || !this.em) return
    if (!emCflAllows(this.em.dx, EM_DT)) return
    const taken = takeSteps(this.emAcc, frameDt, EM_DT, 4)
    this.emAcc = taken.acc
    for (let n = 0; n < taken.steps; n++) stepEmpic(this.em, EM_DT)
    if (taken.steps > 0) this.noteEm()
  }

  private initEm2() {
    if (this.em2Case === "wave") {
      this.em2 = createEm2("oblique", { nx: 32, ny: 16, dt: EM2_DT, amplitude: 0.08, kx: 1, ky: 1 })
    } else if (this.em2Case === "gyro") {
      this.em2 = createEm2("gyro", {
        nx: 32,
        ny: 16,
        dt: EM2_DT,
        count: 36,
        speed: 0.06,
        omega: 0.8,
        deposit: false,
      })
    } else {
      this.em2 = createEm2("filament", {
        nx: 32,
        ny: 16,
        ppc: 4,
        dt: EM2_DT,
        amplitude: 0.02,
        kx: 1,
        v0: 0.15,
      })
    }
    this.em2Acc = 0
    this.em2Mag = storedMagnetic(this.em2)
    this.em2Series = [this.em2Mag]
    this.em2SeriesNext = 0.4
  }

  private noteEm2() {
    if (!this.em2) return
    this.em2Mag = storedMagnetic(this.em2)
    if (this.em2.time + 1e-12 >= this.em2SeriesNext) {
      this.em2Series.push(this.em2Mag)
      if (this.em2Series.length > 64) this.em2Series.shift()
      this.em2SeriesNext += 0.4
    }
  }

  private accumulateEm2(frameDt: number) {
    if (!this.showEm2 || !this.em2) return
    const taken = takeSteps(this.em2Acc, frameDt, EM2_DT, 2)
    this.em2Acc = taken.acc
    for (let n = 0; n < taken.steps; n++) stepEm2(this.em2)
    if (taken.steps > 0) this.noteEm2()
  }

  private backlogSeconds() {
    let waiting = 0
    if (this.pairClock && this.pairClock.acc + 1e-12 >= PAIR_DT) waiting = Math.max(waiting, this.pairClock.acc)
    const waveStep = waveDt(this.wave.phi.length)
    if (this.waveAcc + 1e-12 >= waveStep) waiting = Math.max(waiting, this.waveAcc)
    if (this.chargeAcc + 1e-12 >= CHARGE_DT) waiting = Math.max(waiting, this.chargeAcc)
    if (this.picAcc + 1e-12 >= PIC_DT) waiting = Math.max(waiting, this.picAcc)
    if (this.emAcc + 1e-12 >= EM_DT) waiting = Math.max(waiting, this.emAcc)
    if (this.em2Acc + 1e-12 >= EM2_DT) waiting = Math.max(waiting, this.em2Acc)
    return waiting
  }

  private sampleInto(px: number, py: number, field: FieldId) {
    const u = px / this.short
    const v = py / this.short
    const t = this.time
    if (field === "lorentz") lorentzField(u, v, t, this.sample)
    else if (field === "shear") shearFlow(u, v, t, this.sample)
    else fluxFlow(u, v, t, this.sample)
  }

  private spawn(i: number) {
    this.x[i] = Math.random() * this.w
    this.y[i] = Math.random() * this.h
    this.q[i] = Math.random() < 0.72 ? 1 : -1
    this.sampleInto(this.x[i], this.y[i], this.params.field)
    const scale = this.speedPx()
    if (this.params.field === "lorentz") {
      const sp = scale * 0.28 * (0.35 + Math.random())
      const a = Math.random() * Math.PI * 2
      this.vx[i] = Math.cos(a) * sp
      this.vy[i] = Math.sin(a) * sp
    } else {
      this.vx[i] = this.sample.x * scale
      this.vy[i] = this.sample.y * scale
    }
    this.mx[i] = this.vx[i]
    this.my[i] = this.vy[i]
    this.hue[i] = Math.random() * 360
  }

  private kickInto(px: number, py: number) {
    let kx = 0
    let ky = 0
    const p = this.pointer
    if (p.inside) {
      const dx = px - p.x
      const dy = py - p.y
      const R = this.short * 0.18
      const wgt = Math.exp(-(dx * dx + dy * dy) / (R * R))
      if (this.params.pointer === "stir") {
        const om = this.params.force * 9.2 * wgt
        kx += -dy * om
        ky += dx * om
      } else {
        const r = Math.hypot(dx, dy) + 14
        const s =
          (this.params.pointer === "pull" ? -1 : 1) * this.params.force * this.short * 1.05 * wgt
        kx += (dx / r) * s
        ky += (dy / r) * s
      }
      kx += p.vx * 0.62 * wgt
      ky += p.vy * 0.62 * wgt
    }
    for (let i = 0; i < this.eddies.length; i++) {
      const e = this.eddies[i]
      const life = 1 - e.age / e.ttl
      if (life <= 0) continue
      const dx = px - e.x
      const dy = py - e.y
      const wgt = Math.exp(-(dx * dx + dy * dy) / (e.R * e.R)) * life
      const om = e.strength * wgt
      kx += -dy * om
      ky += dx * om
    }
    this.kick.x = kx
    this.kick.y = ky
  }

  private integrate(dt: number) {
    const field = this.params.field
    const scale = this.speedPx()
    const maxV = this.short * 0.95
    const cx = this.w * 0.5
    const cy = this.h * 0.5
    let speedSum = 0
    let circSum = 0
    let scalarSum = 0
    const drift = this.params.reduced ? 0 : this.params.shift * this.params.shift * 28
    const offset = this.params.shift * 170
    const hueK = 1 - Math.exp(-dt * 5.5)

    for (let i = 0; i < this.count; i++) {
      this.sampleInto(this.x[i], this.y[i], field)
      this.kickInto(this.x[i], this.y[i])
      const sx = this.sample.x
      const sy = this.sample.y
      const scalar = this.sample.scalar
      scalarSum += Math.abs(scalar)

      if (field === "lorentz") {
        const Ex = sx * scale * 2.4
        const Ey = sy * scale * 2.4
        const omega = this.q[i] * scalar * (2.2 + 5.8 * this.params.force)
        let subVx = this.vx[i]
        let subVy = this.vy[i]
        const pushed = lorentzPush(subVx, subVy, Ex, Ey, omega, dt)
        subVx = pushed.vx
        subVy = pushed.vy
        const kmag = Math.hypot(this.kick.x, this.kick.y)
        if (kmag > 4) {
          const mask = Math.min(1, kmag / (scale * 0.55 + 1))
          const grab = (1 - Math.exp(-7 * dt)) * mask
          subVx += (this.kick.x - subVx) * grab
          subVy += (this.kick.y - subVy) * grab
        }
        this.vx[i] = subVx
        this.vy[i] = subVy
      } else if (field === "memory") {
        const targetX = sx * scale + this.kick.x
        const targetY = sy * scale + this.kick.y
        const stepped = memoryStep(
          this.vx[i],
          this.vy[i],
          this.mx[i],
          this.my[i],
          targetX,
          targetY,
          dt,
        )
        this.mx[i] = stepped.mx
        this.my[i] = stepped.my
        this.vx[i] = stepped.vx
        this.vy[i] = stepped.vy
      } else {
        const rate = field === "shear" ? 2.5 : 3.3
        const a = 1 - Math.exp(-rate * dt)
        this.vx[i] += (sx * scale + this.kick.x - this.vx[i]) * a
        this.vy[i] += (sy * scale + this.kick.y - this.vy[i]) * a
      }

      let vx = this.vx[i]
      let vy = this.vy[i]
      const sp = Math.hypot(vx, vy)
      if (sp > maxV) {
        const s = maxV / sp
        vx *= s
        vy *= s
        this.vx[i] = vx
        this.vy[i] = vy
      }
      let x = this.x[i] + vx * dt
      let y = this.y[i] + vy * dt
      const W = this.w
      const H = this.h
      if (x < 0) x += W
      else if (x >= W) x -= W
      if (y < 0) y += H
      else if (y >= H) y -= H
      this.x[i] = x
      this.y[i] = y

      speedSum += sp
      circSum += (x - cx) * vy - (y - cy) * vx

      const speedN = Math.min(1, sp / (scale * 1.35 + 1))
      const base =
        field === "lorentz" ? (this.q[i] > 0 ? 200 : 18) : scalar >= 0 ? 168 : 24
      const target = base + scalar * 28 + speedN * 40 + offset + this.time * drift
      let d = (target - this.hue[i]) % 360
      if (d > 180) d -= 360
      if (d < -180) d += 360
      this.hue[i] = (this.hue[i] + d * hueK + 360) % 360
    }

    this.speedSum = speedSum
    this.circSum = circSum
    this.scalarSum = scalarSum
  }

  private buildLinks() {
    this.linkCount = 0
    this.linkCo.length = 0
    this.linkCounter.length = 0
    const radius = linkRadius(this.params.link)
    if (radius <= 0 || this.count < 2) return
    for (const arr of this.used) {
      arr.length = 0
      this.pool.push(arr)
    }
    this.used.length = 0
    this.buckets.clear()

    const cell = radius
    const cols = Math.max(1, Math.ceil(this.w / cell))
    const rows = Math.max(1, Math.ceil(this.h / cell))
    const keyOf = (ix: number, iy: number) => iy * (cols + 2) + ix
    const add = (key: number, i: number) => {
      let arr = this.buckets.get(key)
      if (!arr) {
        arr = this.pool.pop() ?? []
        this.buckets.set(key, arr)
        this.used.push(arr)
      }
      arr.push(i)
    }

    for (let i = 0; i < this.count; i++) {
      const ix = Math.floor(this.x[i] / cell)
      const iy = Math.floor(this.y[i] / cell)
      add(keyOf(ix, iy), i)
    }

    const r2 = radius * radius
    const W = this.w
    const H = this.h
    const seen = this.seen
    seen.clear()
    let links = 0
    for (let i = 0; i < this.count; i++) {
      const ix = Math.floor(this.x[i] / cell)
      const iy = Math.floor(this.y[i] / cell)
      const vxi = this.vx[i]
      const vyi = this.vy[i]
      let best = -1
      let bestScore = 0.05
      for (let oy = -1; oy <= 1; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          const nx = (ix + ox + cols) % cols
          const ny = (iy + oy + rows) % rows
          const arr = this.buckets.get(keyOf(nx, ny))
          if (!arr) continue
          for (let k = 0; k < arr.length; k++) {
            const j = arr[k]
            if (j === i) continue
            let dx = this.x[j] - this.x[i]
            let dy = this.y[j] - this.y[i]
            if (dx > W * 0.5) dx -= W
            else if (dx < -W * 0.5) dx += W
            if (dy > H * 0.5) dy -= H
            else if (dy < -H * 0.5) dy += H
            const d2 = dx * dx + dy * dy
            if (d2 > r2 || d2 < 25) continue
            const d = Math.sqrt(d2)
            const cross = dx * (vyi + this.vy[j]) - dy * (vxi + this.vx[j])
            const vmag = Math.hypot(vxi, vyi) + Math.hypot(this.vx[j], this.vy[j]) + 8
            const score = Math.abs(cross) / (d * vmag)
            if (score > bestScore) {
              best = j
              bestScore = score
            }
          }
        }
      }
      if (best < 0) continue
      const a = i < best ? i : best
      const b = i < best ? best : i
      const key = a * CAP + b
      if (seen.has(key)) continue
      seen.add(key)
      this.pushLink(i, best, W, H)
      links++
    }
    this.linkCount = links
  }

  private pushLink(i: number, j: number, W: number, H: number) {
    let dx = this.x[j] - this.x[i]
    let dy = this.y[j] - this.y[i]
    if (dx > W * 0.5) dx -= W
    else if (dx < -W * 0.5) dx += W
    if (dy > H * 0.5) dy -= H
    else if (dy < -H * 0.5) dy += H
    const cross = dx * (this.vy[i] + this.vy[j]) - dy * (this.vx[i] + this.vx[j])
    const bag = cross >= 0 ? this.linkCo : this.linkCounter
    bag.push(this.x[i], this.y[i], this.x[i] + dx, this.y[i] + dy)
  }

  private draw(dt: number) {
    const ctx = this.ctx
    const fade = this.fadeAlpha()
    ctx.globalCompositeOperation = "source-over"
    ctx.fillStyle = `rgba(${this.rgb.r},${this.rgb.g},${this.rgb.b},${fade})`
    ctx.fillRect(0, 0, this.w, this.h)
    this.drawVignette()
    if (this.showSwarm) {
      this.drawLinks()
      this.drawParticles()
    }
    this.drawPair()
    this.drawWave()
    this.drawCharges()
    this.drawPic()
    this.drawEm()
    this.drawEm2()
    this.drawSparks(dt)
    this.drawRings(dt)
    this.drawPointer()
    ctx.globalCompositeOperation = "source-over"
  }

  private drawPair() {
    if (!this.pairOn || (!this.showIdeal && !this.showRelax)) return
    const ctx = this.ctx
    const length = this.pairBox
    const idealStroke = this.light ? "rgba(15, 110, 98, 0.95)" : "rgba(235, 226, 212, 0.95)"
    const relaxFill = this.light ? "rgba(138, 69, 24, 0.95)" : "rgba(224, 163, 106, 0.95)"
    ctx.lineWidth = 1.25
    for (let i = 0; i < this.pairIdeal.length; i++) {
      if (this.showRelax) {
        const p = this.pairRelax[i]
        ctx.fillStyle = relaxFill
        ctx.beginPath()
        ctx.arc((p.x / length) * this.w, (p.y / length) * this.h, 2.5, 0, Math.PI * 2)
        ctx.fill()
      }
      if (this.showIdeal) {
        const p = this.pairIdeal[i]
        ctx.strokeStyle = idealStroke
        ctx.beginPath()
        ctx.arc((p.x / length) * this.w, (p.y / length) * this.h, 4.4, 0, Math.PI * 2)
        ctx.stroke()
      }
    }
  }

  private drawWave() {
    if (!this.showWave) return
    const ctx = this.ctx
    const phi = this.wave.phi
    const n = phi.length
    const base = this.h * 0.9
    const amp = this.short * 0.045
    ctx.beginPath()
    for (let i = 0; i < n; i++) {
      const x = (i / n) * this.w
      const y = base - phi[i] * amp
      if (i === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.strokeStyle = this.light ? "rgba(15, 110, 98, 0.9)" : "rgba(86, 214, 190, 0.85)"
    ctx.lineWidth = 1.5
    ctx.stroke()
  }

  private drawCharges() {
    if (!this.showCharges) return
    const ctx = this.ctx
    const span = Math.PI * 2
    const mid = this.h * 0.62
    const gain = this.short * 6
    ctx.beginPath()
    const samples = 96
    for (let i = 0; i < samples; i++) {
      const x = (i / (samples - 1)) * span
      const wave = planeWave(x, this.chargeTime, CHARGE_E0)
      const sx = (x / span) * this.w
      const sy = mid - (wave.e.y / CHARGE_E0) * this.short * 0.06
      if (i === 0) ctx.moveTo(sx, sy)
      else ctx.lineTo(sx, sy)
    }
    ctx.strokeStyle = this.light ? "rgba(138, 69, 24, 0.85)" : "rgba(224, 163, 106, 0.8)"
    ctx.lineWidth = 1.25
    ctx.stroke()
    for (const particle of this.charges) {
      const wrapped = ((particle.x % span) + span) % span
      const sx = (wrapped / span) * this.w
      const sy = mid - particle.y * gain
      ctx.strokeStyle = this.light ? "rgba(15, 110, 98, 0.9)" : "rgba(235, 226, 212, 0.92)"
      ctx.beginPath()
      ctx.moveTo(sx, sy)
      ctx.lineTo(sx + particle.vx * gain * 0.35, sy - particle.vy * gain * 0.35)
      ctx.stroke()
      ctx.fillStyle = ctx.strokeStyle
      ctx.beginPath()
      ctx.arc(sx, sy, 2.6, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  private drawPic() {
    if (!this.showPic || !this.pic || !this.picTwin) return
    const ctx = this.ctx
    const pic = this.pic
    const mid = this.h * 0.36
    const vGain = pic.kind === "twostream" ? this.short * 0.2 : this.short * 2.2
    const eGain = pic.kind === "twostream" ? this.short * 0.7 : this.short * 1.1
    const ng = pic.ng
    const strokeGrid = (value: (index: number) => number) => {
      ctx.beginPath()
      for (let j = 0; j <= ng; j++) {
      const sx = fieldPlotFraction(j, ng, true) * this.w
        const sy = mid - value(j % ng) * eGain
        if (j === 0) ctx.moveTo(sx, sy)
        else ctx.lineTo(sx, sy)
      }
    }
    strokeGrid((j) => pic.eNode[j])
    ctx.strokeStyle = this.light ? "rgba(138, 69, 24, 0.9)" : "rgba(224, 163, 106, 0.88)"
    ctx.lineWidth = 1.25
    ctx.stroke()
    strokeGrid((j) => pic.rho[j])
    ctx.strokeStyle = this.light ? "rgba(15, 110, 98, 0.5)" : "rgba(86, 214, 190, 0.45)"
    ctx.lineWidth = 1
    ctx.stroke()
    const ring = this.light ? "rgba(15, 110, 98, 0.8)" : "rgba(86, 214, 190, 0.75)"
    const dot = this.light ? "rgba(42, 32, 24, 0.92)" : "rgba(235, 226, 212, 0.92)"
    ctx.strokeStyle = ring
    ctx.lineWidth = 1
    for (let p = 0; p < this.picTwin.x.length; p += 2) {
      const sx = (this.picTwin.x[p] / pic.L) * this.w
      const sy = mid - this.picTwin.v[p] * vGain
      ctx.beginPath()
      ctx.arc(sx, sy, 2.5, 0, Math.PI * 2)
      ctx.stroke()
    }
    ctx.fillStyle = dot
    for (let p = 0; p < pic.x.length; p++) {
      const sx = (pic.x[p] / pic.L) * this.w
      const sy = mid - pic.v[p] * vGain
      ctx.beginPath()
      ctx.arc(sx, sy, 1.6, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  private drawEm() {
    if (!this.showEm || !this.em) return
    const ctx = this.ctx
    const em = this.em
    const mid = this.h * 0.22
    const eGain = em.kind === "packet" ? this.short * 0.45 : em.kind === "cutoff" ? this.short * 6 : this.short * 3.2
    const bGain = em.kind === "packet" ? this.short * 0.45 : this.short * 3.2
    const vGain = em.kind === "cutoff" ? this.short * 8 : this.short * 5
    const periodic = em.boundary === "periodic"
    const nodeCount = periodic ? em.nx + 1 : em.nx
    ctx.beginPath()
    for (let j = 0; j < nodeCount; j++) {
      const index = periodic ? j % em.nx : j
      const sx = fieldPlotFraction(j, em.nx, periodic) * this.w
      const sy = mid - em.ey[index] * eGain
      if (j === 0) ctx.moveTo(sx, sy)
      else ctx.lineTo(sx, sy)
    }
    ctx.strokeStyle = this.light ? "rgba(138, 69, 24, 0.9)" : "rgba(224, 163, 106, 0.9)"
    ctx.lineWidth = 1.35
    ctx.stroke()
    ctx.beginPath()
    for (let j = 0; j < em.nFace; j++) {
      const sx = fieldPlotFraction(j, em.nx, periodic, 0.5) * this.w
      const sy = mid - em.bz[j] * bGain
      if (j === 0) ctx.moveTo(sx, sy)
      else ctx.lineTo(sx, sy)
    }
    ctx.strokeStyle = this.light ? "rgba(15, 110, 98, 0.75)" : "rgba(86, 214, 190, 0.75)"
    ctx.lineWidth = 1.1
    ctx.stroke()
    ctx.fillStyle = this.light ? "rgba(42, 32, 24, 0.92)" : "rgba(235, 226, 212, 0.92)"
    const stride = em.x.length > 400 ? 2 : 1
    for (let p = 0; p < em.x.length; p += stride) {
      const sx = (em.x[p] / em.L) * this.w
      const sy = mid - em.vy[p] * vGain
      ctx.beginPath()
      ctx.arc(sx, sy, 1.5, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  private ensureEm2Palette() {
    if (this.em2PaletteLight === this.light && this.em2Palette.length === 25) return
    this.em2PaletteLight = this.light
    const paper = this.light ? [236, 228, 214] : [22, 20, 18]
    const teal = this.light ? [14, 110, 98] : [64, 186, 166]
    const copper = this.light ? [138, 69, 24] : [206, 132, 72]
    const mix = (a: number[], b: number[], u: number) => {
      const r = Math.round(a[0] + (b[0] - a[0]) * u)
      const g = Math.round(a[1] + (b[1] - a[1]) * u)
      const bl = Math.round(a[2] + (b[2] - a[2]) * u)
      return `rgb(${r},${g},${bl})`
    }
    this.em2Palette = []
    for (let i = 0; i < 25; i++) {
      const t = (i / 24) * 2 - 1
      this.em2Palette.push(t < 0 ? mix(paper, teal, -t) : mix(paper, copper, t))
    }
  }

  private paintFieldBand(
    values: Float64Array,
    nx: number,
    ny: number,
    left: number,
    top: number,
    width: number,
    height: number,
    floor: number,
  ) {
    let peak = floor
    for (let i = 0; i < values.length; i++) peak = Math.max(peak, Math.abs(values[i]))
    const ctx = this.ctx
    const cw = width / nx
    const ch = height / ny
    this.ensureEm2Palette()
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        const t = values[i + nx * j] / peak
        const bin = Math.max(0, Math.min(24, Math.round(((t + 1) * 0.5) * 24)))
        ctx.fillStyle = this.em2Palette[bin]
        ctx.fillRect(left + i * cw, top + j * ch, cw + 0.5, ch + 0.5)
      }
    }
  }

  private drawEm2() {
    if (!this.showEm2 || !this.em2) return
    const state = this.em2
    const ctx = this.ctx
    const top = this.h * 0.5
    const bandH = Math.max(72, Math.min(this.h * 0.26, 240))
    const left = this.w * 0.04
    const width = this.w * 0.92
    const magnetic = this.em2Case === "filament" ? state.by : state.bz
    this.paintFieldBand(magnetic, state.nx, state.ny, left, top, width, bandH, 1e-4)
    this.paintFieldBand(state.jz, state.nx, state.ny, left, top + bandH + 6, width, Math.max(18, bandH * 0.22), 1e-4)
    if (state.x.length === 0) return
    const component = this.em2Case === "filament" ? state.vz : state.vy
    let vPeak = 1e-4
    for (let p = 0; p < component.length; p++) vPeak = Math.max(vPeak, Math.abs(component[p]))
    const stride = this.h < 520 || state.x.length > 1600 ? 2 : 1
    const radius = stride === 1 ? 1.7 : 2.1
    this.ensureEm2Palette()
    for (let p = 0; p < state.x.length; p += stride) {
      const t = component[p] / vPeak
      const bin = Math.max(0, Math.min(24, Math.round(((t + 1) * 0.5) * 24)))
      ctx.fillStyle = this.em2Palette[bin]
      ctx.beginPath()
      ctx.arc((state.x[p] / state.Lx) * width + left, (state.y[p] / state.Ly) * bandH + top, radius, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  private fadeAlpha() {
    const t = this.params.trail
    const fade = Math.exp(Math.log(0.2) * (1 - t) + Math.log(0.014) * t)
    return this.params.reduced ? Math.max(fade, 0.09) : fade
  }

  private drawVignette() {
    const ctx = this.ctx
    if (!this.vignette) {
      const { r, g, b } = this.rgb
      const gdt = ctx.createRadialGradient(
        this.w * 0.5,
        this.h * 0.5,
        this.short * 0.28,
        this.w * 0.5,
        this.h * 0.5,
        Math.max(this.w, this.h) * 0.72,
      )
      gdt.addColorStop(0, `rgba(${r},${g},${b},0)`)
      gdt.addColorStop(1, `rgba(${r},${g},${b},0.28)`)
      this.vignette = gdt
    }
    ctx.fillStyle = this.vignette
    ctx.fillRect(0, 0, this.w, this.h)
  }

  private drawLinks() {
    const ctx = this.ctx
    ctx.lineWidth = 1
    ctx.lineCap = "round"
    const co = this.light ? "rgba(122, 58, 18, 0.55)" : "rgba(232, 164, 96, 0.42)"
    const counter = this.light ? "rgba(12, 92, 84, 0.55)" : "rgba(86, 214, 190, 0.4)"
    this.strokeBag(this.linkCo, co)
    this.strokeBag(this.linkCounter, counter)
  }

  private strokeBag(bag: number[], color: string) {
    if (bag.length < 4) return
    const ctx = this.ctx
    ctx.beginPath()
    for (let i = 0; i < bag.length; i += 4) {
      ctx.moveTo(bag[i], bag[i + 1])
      ctx.lineTo(bag[i + 2], bag[i + 3])
    }
    ctx.strokeStyle = color
    ctx.stroke()
  }

  private ensureColors() {
    if (this.colorKey === this.light) return
    this.colorKey = this.light
    const coreL = this.light ? 32 : 66
    const haloL = this.light ? 38 : 70
    const haloA = this.light ? 0.14 : 0.16
    for (let i = 0; i < HUES; i++) {
      const hue = (i + 0.5) * (360 / HUES)
      this.cores[i] = `hsla(${hue}, 82%, ${coreL}%, 0.95)`
      this.halos[i] = `hsla(${hue}, 90%, ${haloL}%, ${haloA})`
    }
  }

  private drawParticles() {
    this.ensureColors()
    for (let i = 0; i < HUES; i++) this.segs[i].length = 0
    for (let i = 0; i < this.count; i++) {
      const bucket = Math.floor(this.hue[i] / (360 / HUES)) % HUES
      const seg = this.segs[bucket]
      const vx = this.vx[i]
      const vy = this.vy[i]
      let x2 = this.x[i] - vx * 0.02
      let y2 = this.y[i] - vy * 0.02
      const dx = x2 - this.x[i]
      const dy = y2 - this.y[i]
      const mag = Math.hypot(dx, dy)
      if (mag > 16) {
        x2 = this.x[i] + (dx / mag) * 16
        y2 = this.y[i] + (dy / mag) * 16
      }
      seg.push(this.x[i], this.y[i], x2, y2)
    }
    const ctx = this.ctx
    ctx.lineCap = "round"
    ctx.globalCompositeOperation = this.light ? "source-over" : "lighter"
    for (let pass = 0; pass < 2; pass++) {
      ctx.lineWidth = pass === 0 ? 2.6 : 1.35
      for (let b = 0; b < HUES; b++) {
        const seg = this.segs[b]
        if (seg.length < 4) continue
        ctx.beginPath()
        for (let i = 0; i < seg.length; i += 4) {
          ctx.moveTo(seg[i], seg[i + 1])
          ctx.lineTo(seg[i + 2], seg[i + 3])
        }
        ctx.strokeStyle = pass === 0 ? this.halos[b] : this.cores[b]
        ctx.stroke()
      }
    }
    ctx.globalCompositeOperation = "source-over"
  }

  private drawSparks(dt: number) {
    const ctx = this.ctx
    ctx.lineCap = "round"
    ctx.lineWidth = 1.25
    ctx.globalCompositeOperation = this.light ? "source-over" : "lighter"
    for (let i = 0; i < SPARKS; i++) {
      const s = this.sparks[i]
      if (s.life <= 0) continue
      s.life -= dt
      s.x += s.vx * dt
      s.y += s.vy * dt
      s.vx *= Math.exp(-3 * dt)
      s.vy *= Math.exp(-3 * dt)
      if (s.life <= 0) continue
      ctx.strokeStyle = this.light
        ? `hsla(${s.hue}, 70%, 28%, ${Math.max(0, s.life)})`
        : `hsla(${s.hue}, 90%, 68%, ${Math.min(1, Math.max(0, s.life))})`
      ctx.beginPath()
      ctx.moveTo(s.x, s.y)
      ctx.lineTo(s.x - s.vx * 0.03, s.y - s.vy * 0.03)
      ctx.stroke()
    }
    ctx.globalCompositeOperation = "source-over"
  }

  private drawRings(dt: number) {
    const ctx = this.ctx
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const ring = this.rings[i]
      ring.age += dt
      const u = ring.age / ring.ttl
      if (u >= 1) {
        this.rings.splice(i, 1)
        continue
      }
      const rad = 10 + u * this.short * 0.16
      ctx.beginPath()
      ctx.arc(ring.x, ring.y, rad, 0, Math.PI * 2)
      ctx.strokeStyle = this.light
        ? `rgba(122, 58, 18, ${0.45 * (1 - u)})`
        : `rgba(224, 163, 106, ${0.55 * (1 - u)})`
      ctx.lineWidth = 1.25
      ctx.stroke()
    }
  }

  private drawPointer() {
    const p = this.pointer
    if (!p.inside) return
    const ctx = this.ctx
    const R = this.short * 0.18
    ctx.beginPath()
    ctx.arc(p.x, p.y, R, 0, Math.PI * 2)
    ctx.strokeStyle = this.light ? "rgba(122, 58, 18, 0.45)" : "rgba(224, 163, 106, 0.55)"
    ctx.lineWidth = 1
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2)
    ctx.fillStyle = this.light ? "rgba(122, 58, 18, 0.9)" : "rgba(235, 226, 212, 0.95)"
    ctx.fill()
  }

  private paintClear(alpha: number) {
    const ctx = this.ctx
    ctx.globalCompositeOperation = "source-over"
    ctx.fillStyle = `rgba(${this.rgb.r},${this.rgb.g},${this.rgb.b},${alpha})`
    ctx.fillRect(0, 0, this.w, this.h)
  }

  private decayPointer(dt: number) {
    if (performance.now() - this.pointer.t > 48) {
      const d = Math.exp(-8 * dt)
      this.pointer.vx *= d
      this.pointer.vy *= d
    }
  }

  private decayEddies(dt: number) {
    for (let i = this.eddies.length - 1; i >= 0; i--) {
      this.eddies[i].age += dt
      if (this.eddies[i].age >= this.eddies[i].ttl) this.eddies.splice(i, 1)
    }
  }

  private stampEddy(x: number, y: number) {
    if (this.eddies.length >= MAX_EDDIES) this.eddies.shift()
    this.eddies.push({
      x,
      y,
      strength: 3.2 + this.params.force * 4.4,
      R: this.short * 0.11,
      age: 0,
      ttl: 7.5,
    })
  }

  private stampRing(x: number, y: number) {
    if (this.params.reduced) return
    if (this.rings.length >= MAX_RINGS) this.rings.shift()
    this.rings.push({ x, y, age: 0, ttl: 0.55 })
  }

  private emitSparks(x: number, y: number, n: number) {
    if (this.params.reduced) return
    for (let k = 0; k < n; k++) {
      const s = this.sparks[this.sparkCursor]
      this.sparkCursor = (this.sparkCursor + 1) % SPARKS
      const a = Math.random() * Math.PI * 2
      const sp = 80 + Math.random() * 220 * this.params.force
      s.x = x
      s.y = y
      s.vx = Math.cos(a) * sp
      s.vy = Math.sin(a) * sp
      s.life = 0.28 + Math.random() * 0.22
      s.hue = this.params.pointer === "push" ? 18 : 32
    }
  }
}

function storedMagnetic(state: Em2State) {
  const area = state.dx * state.dy
  let sum = 0
  const n = state.bx.length
  for (let i = 0; i < n; i++) {
    sum += state.bx[i] * state.bx[i] + state.by[i] * state.by[i] + state.bz[i] * state.bz[i]
  }
  return 0.5 * area * sum
}
