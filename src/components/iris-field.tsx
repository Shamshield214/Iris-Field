import { useEffect, useRef, useState, type PointerEvent } from "react"
import { Download, Eraser, RotateCcw } from "lucide-react"
import { FieldEngine } from "@/field/engine"
import { entriesFor } from "@/field/register"
import { ATLAS_SECTIONS } from "@/field/atlas"
import type { PicKind } from "@/field/pic"
import type { EmKind } from "@/field/em-pic"
import {
  BACKGROUNDS,
  DEFAULT_SETTINGS,
  FIELDS,
  POINTERS,
  STORAGE_KEY,
  backgroundMeta,
  fieldMeta,
  linkRadius,
  parseSettings,
  type BackgroundId,
  type FieldId,
  type PointerMode,
  type Readout,
  type Settings,
} from "@/field/types"

const EMPTY: Readout = {
  speed: 0,
  circ: 0,
  scalar: 0,
  links: 0,
  n: DEFAULT_SETTINGS.count,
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
const MODE_KEY = "iris-field-mode"
const MODES = [
  { id: "explore", label: "Explore" },
  { id: "laboratory", label: "Laboratory" },
  { id: "atlas", label: "Atlas" },
] as const

type Mode = (typeof MODES)[number]["id"]

function isMode(value: unknown): value is Mode {
  return value === "explore" || value === "laboratory" || value === "atlas"
}

function signed(n: number) {
  const v = n.toFixed(2)
  return n > 0 ? `+${v}` : v
}

export function IrisField() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const simRef = useRef<FieldEngine | null>(null)
  const reducedRef = useRef(false)
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS)
  const [hydrated, setHydrated] = useState(false)
  const [reduced, setReduced] = useState(false)
  const [readout, setReadout] = useState<Readout>(EMPTY)
  const [mode, setMode] = useState<Mode>("explore")
  const [paused, setPaused] = useState(false)
  const [seed, setSeed] = useState(214)
  const [lambda, setLambda] = useState(3.3)
  const [picCase, setPicCase] = useState<PicKind>("oscillation")
  const [emCase, setEmCase] = useState<EmKind>("packet")
  const [em2Case, setEm2Case] = useState<"wave" | "gyro" | "filament">("filament")
  const [layers, setLayers] = useState({
    swarm: true,
    ideal: true,
    relax: true,
    wave: false,
    charges: false,
    pic: false,
    em: false,
    em2: false,
  })
  const settingsRef = useRef(settings)
  const modeRef = useRef(mode)
  const layersRef = useRef(layers)
  settingsRef.current = settings
  modeRef.current = mode
  layersRef.current = layers

  function push(next: Settings) {
    settingsRef.current = next
    simRef.current?.setParams({ ...next, reduced: reducedRef.current })
    setSettings(next)
  }

  function applyLayers() {
    const show = modeRef.current === "laboratory"
    simRef.current?.setLayers({
      swarm: layersRef.current.swarm,
      ideal: show && layersRef.current.ideal,
      relax: show && layersRef.current.relax,
      wave: show && layersRef.current.wave,
      charges: show && layersRef.current.charges,
      pic: show && layersRef.current.pic,
      em: show && layersRef.current.em,
      em2: show && layersRef.current.em2,
    })
  }

  function patch(partial: Partial<Settings>) {
    push({ ...settingsRef.current, ...partial })
  }

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      if (raw) push(parseSettings(JSON.parse(raw)))
      const savedMode = localStorage.getItem(MODE_KEY)
      if (isMode(savedMode)) setMode(savedMode)
    } catch {
      /* keep defaults */
    }
    setHydrated(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!hydrated) return
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
  }, [settings, hydrated])

  useEffect(() => {
    if (!hydrated) return
    localStorage.setItem(MODE_KEY, mode)
  }, [mode, hydrated])

  useEffect(() => {
    applyLayers()
    // Layers are applied through refs so the canvas loop can be created once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, layers])

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)")
    const apply = () => {
      reducedRef.current = mq.matches
      setReduced(mq.matches)
      simRef.current?.setParams({ ...settingsRef.current, reduced: mq.matches })
    }
    apply()
    mq.addEventListener("change", apply)
    return () => mq.removeEventListener("change", apply)
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const sim = new FieldEngine(canvas)
    simRef.current = sim
    sim.setParams({ ...settingsRef.current, reduced: reducedRef.current })
    sim.setSeed(214)
    applyLayers()
    let frame = 0
    let stamp = 0
    const loop = (now: number) => {
      const next = sim.frame(now)
      if (now - stamp > 180) {
        stamp = now
        setReadout(next)
      }
      frame = requestAnimationFrame(loop)
    }
    frame = requestAnimationFrame(loop)
    const stage = canvas.parentElement
    const ro = new ResizeObserver(() => sim.resize())
    if (stage) ro.observe(stage)
    return () => {
      cancelAnimationFrame(frame)
      ro.disconnect()
      simRef.current = null
    }
  }, [])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target
      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return
      const key = event.key.toLowerCase()
      if (key === "c") simRef.current?.clearTrails()
      if (key === "r") simRef.current?.reset()
      if (key === "1") patch({ field: "flux" })
      if (key === "2") patch({ field: "lorentz" })
      if (key === "3") patch({ field: "shear" })
      if (key === "4") patch({ field: "memory" })
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  function rel(event: PointerEvent<HTMLCanvasElement>) {
    const rect = event.currentTarget.getBoundingClientRect()
    return { x: event.clientX - rect.left, y: event.clientY - rect.top }
  }

  async function saveImage() {
    const blob = await simRef.current?.screenshot()
    if (!blob) return
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `iris-field-${settingsRef.current.field}.png`
    a.click()
    URL.revokeObjectURL(url)
  }

  const meta = fieldMeta(settings.field)
  const bg = backgroundMeta(settings.background)
  const light = bg.light

  return (
    <main
      className="iris-app"
      data-theme={light ? "light" : "dark"}
      data-reduced={reduced ? "true" : "false"}
      data-mode={mode}
    >
      <canvas
        ref={canvasRef}
        className="iris-canvas"
        aria-label="Interactive particle field. Drag to apply force. Particles follow the selected equation, and lines show linkage."
        onPointerDown={(event) => {
          const p = rel(event)
          simRef.current?.pointerMove(p.x, p.y, true, performance.now())
        }}
        onPointerMove={(event) => {
          const p = rel(event)
          simRef.current?.pointerMove(p.x, p.y, event.buttons > 0, performance.now())
        }}
        onPointerUp={(event) => simRef.current?.pointerUp(event.pointerType)}
        onPointerCancel={(event) => simRef.current?.pointerUp(event.pointerType)}
        onPointerLeave={() => simRef.current?.pointerLeave()}
      />

      <div className="iris-column">
        <header className="iris-brand">
          <p className="kicker">Project Michael</p>
          <h1 className="wordmark">Iris Field</h1>
          <p className="equation">{meta.eq}</p>
          <div className="choice-row mode-row" role="radiogroup" aria-label="Mode">
            {MODES.map((item) => (
              <button
                key={item.id}
                type="button"
                role="radio"
                aria-checked={mode === item.id}
                data-active={mode === item.id}
                className="choice"
                onClick={() => setMode(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
          <dl className="iris-stats">
            <div>
              <dt>N</dt>
              <dd>{readout.n.toLocaleString("en-US")}</dd>
            </div>
            <div>
              <dt>Speed</dt>
              <dd>{readout.speed.toFixed(2)}</dd>
            </div>
            <div>
              <dt>Circ</dt>
              <dd>{signed(readout.circ)}</dd>
            </div>
            <div>
              <dt>{meta.scalar}</dt>
              <dd>{readout.scalar.toFixed(2)}</dd>
            </div>
            <div>
              <dt>Links</dt>
              <dd>{readout.links.toLocaleString("en-US")}</dd>
            </div>
          </dl>
        </header>

        <aside className="iris-dock" aria-label="Field controls">
        <div className="dock-scroll">
          <p className="dock-label">Field</p>
          <div className="choice-grid" role="radiogroup" aria-label="Established field">
            {FIELDS.map((field) => (
              <button
                key={field.id}
                type="button"
                role="radio"
                aria-checked={settings.field === field.id}
                data-active={settings.field === field.id}
                className="choice"
                onClick={() => {
                  if (field.id === "flux" || field.id === "shear") {
                    const rate = field.id === "shear" ? 2.5 : 3.3
                    setLambda(rate)
                    simRef.current?.clearRelax()
                  }
                  patch({ field: field.id as FieldId })
                }}
              >
                {field.label}
              </button>
            ))}
          </div>
          <p className="blurb">{meta.blurb}</p>

          {mode === "explore" ? (
            <p className="footnote">
              Drag the field. Trails are history. Links are not a force. Laboratory holds the controls. Atlas names what is calculated.
            </p>
          ) : null}

          {mode === "laboratory" ? (
            <>
              <p className="footnote">
                Rings follow dx/dt = u. Dots follow dv/dt = λ(u − v). Separation is the minimum image on the field period. The pair steps at 1/128, not at the screen rate. The wave, the charges, the electrostatic PIC, the 1D electromagnetic PIC, and the 2D electromagnetic PIC each have their own clock. None of them pushes the swarm.
              </p>
              <div className="choice-row" role="group" aria-label="Comparison layers">
                {(
                  [
                    ["swarm", "Swarm"],
                    ["ideal", "Ideal"],
                    ["relax", "Relax"],
                    ["wave", "Wave"],
                    ["charges", "Charges"],
                    ["pic", "PIC"],
                    ["em", "EM"],
                    ["em2", "EM2"],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    className="choice"
                    aria-pressed={layers[id]}
                    data-active={layers[id]}
                    onClick={() => setLayers((current) => ({ ...current, [id]: !current[id] }))}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {layers.wave ? (
                <p className="footnote">
                  Wave L2 against cos(x) cos(t) is {readout.waveErr.toExponential(2)}. The string is not coupled to the particles.
                </p>
              ) : null}
              {layers.charges ? (
                <p className="footnote">
                  Prescribed plane wave, a0 = 0.02. Boris push. v is the half-step. K {readout.chargeK.toExponential(2)}, electric work{" "}
                  {readout.chargeW.toExponential(2)}, residual {readout.chargeGap.toExponential(2)}, alignment{" "}
                  {readout.chargeAlign.toFixed(2)}. Copper curve is Ey/E0. Ticks are velocity. The vertical scale is a view. The particles do not source the field.
                </p>
              ) : null}
              {layers.pic ? (
                <>
                  <div className="choice-row" role="group" aria-label="Electrostatic PIC case">
                    {(
                      [
                        ["equilibrium", "Equilibrium"],
                        ["oscillation", "Oscillation"],
                        ["twostream", "Two-stream"],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        className="choice"
                        aria-pressed={picCase === id}
                        data-active={picCase === id}
                        onClick={() => {
                          setPicCase(id)
                          simRef.current?.setPicCase(id)
                        }}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <p className="footnote">
                    1D electrostatic PIC. ωp = 1. Fixed ions, mobile electrons. CIC, periodic Poisson, leapfrog Δt = 0.05. Dots
                    feel their own charge. Rings keep the initial field. Copper is E, teal is ρ. K {readout.picK.toExponential(2)},
                    field {readout.picW.toExponential(2)}, |ΔU| {readout.picErr.toExponential(2)}, neutrality{" "}
                    {readout.picNeut.toExponential(2)}, Gauss {readout.picGauss.toExponential(2)}, separation{" "}
                    {readout.picSep.toExponential(2)}. The drawn oscillation amplitude is 0.05. The linear check uses 0.01. The
                    drawn two-stream seed is 0.01. The growth-rate check uses 10⁻⁴. At α = 0.01 the relative energy error over T = 100 stays under 2.3×10⁻³. At the drawn α = 0.05, same grid and Δt, it reaches 0.170 with 16 particles per cell and 0.178 in the live load. Gauss stays at roundoff. That growth is the momentum-conserving deposit, not a second conservation law. Vertical gain is a view. Not Maxwell and not
                    the vacuum wave.
                  </p>
                  <Spark values={readout.picSeries} label="Electrostatic field energy" />
                </>
              ) : null}
              {layers.em ? (
                <>
                  <div className="choice-row" role="group" aria-label="Electromagnetic PIC case">
                    {(
                      [
                        ["packet", "Packet"],
                        ["plasma", "Plasma"],
                        ["cutoff", "Cutoff"],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        className="choice"
                        aria-pressed={emCase === id}
                        data-active={emCase === id}
                        onClick={() => {
                          setEmCase(id)
                          simRef.current?.setEmCase(id)
                        }}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <p className="footnote">
                    1D3V electromagnetic PIC. c = 1, ωp = 1. Yee grid, Boris push, charge-conserving current. Δt = 0.02. A production step keeps c
                    Δt/Δx ≤ 0.95. Copper is Ey. Teal is Bz. Dots are vy. K {readout.emK.toExponential(2)}, field{" "}
                    {readout.emW.toExponential(2)}, |ΔU| {readout.emErr.toExponential(2)}, Gauss {readout.emGauss.toExponential(2)},
                    continuity {readout.emCont.toExponential(2)}, Poynting {readout.emS.toExponential(2)}, injected{" "}
                    {readout.emIn.toExponential(2)}, outgoing {readout.emOut.toExponential(2)}, closed residual{" "}
                    {readout.emAccount.toExponential(2)}. The packet is a vacuum wave. The plasma check uses amplitude 10⁻⁴; the drawing uses 0.02. Cutoff is the prepared ω = 0.5 wall profile. On that wall |ΔU| is not the closed residual: the boundary replaces Ey, and the ledger is the injected Poynting flux. Vertical gain is a view. Not the electrostatic PIC and not the 2D layer. One spatial dimension: no reconnection, no jet, no spiral.
                  </p>
                  <Spark values={readout.emSeries} label="Electromagnetic field energy" />
                </>
              ) : null}
              {layers.em2 ? (
                <>
                  <div className="choice-row" role="group" aria-label="Two-dimensional electromagnetic PIC case">
                    {(
                      [
                        ["wave", "Wave"],
                        ["gyro", "Gyro"],
                        ["filament", "Filament"],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        className="choice"
                        aria-pressed={em2Case === id}
                        data-active={em2Case === id}
                        onClick={() => {
                          setEm2Case(id)
                          simRef.current?.setEm2Case(id)
                        }}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <p className="footnote">
                    2D3V electromagnetic PIC. c = 1, ωp = 1. Yee grid, Boris, charge-conserving current. Live grid 32×16, Δt = 0.04, at most 2 steps a frame.{" "}
                    {em2Case === "filament"
                      ? "Upper band is By. Stripes along y are the k = 1 mode of the two cold beams. They are not drawn in."
                      : em2Case === "gyro"
                        ? "Upper band is Bz. It is uniform. Dots are test electrons. Deposit is off, so they do not source the field."
                        : "Upper band is Bz of an oblique vacuum wave. There is no current."}{" "}
                    Lower band is Jz. Dots are colored by {em2Case === "filament" ? "vz" : "vy"}. Each color scale is that frame’s own maximum, not a unit. K{" "}
                    {readout.em2K.toExponential(2)}, field {readout.em2W.toExponential(2)}, stored magnetic {readout.em2B.toExponential(2)}, |ΔU|{" "}
                    {readout.em2Err.toExponential(2)}, Gauss {readout.em2Gauss.toExponential(2)}, continuity {readout.em2Cont.toExponential(2)}, div B{" "}
                    {readout.em2Div.toExponential(2)}, t {readout.em2Time.toFixed(2)}. The filament drawing uses seed 0.02. The growth-rate check uses 10⁻⁵. This grid does not resolve a three-dimensional magnetic topology.
                  </p>
                  <Spark values={readout.em2Series} label="Stored magnetic energy" />
                </>
              ) : null}
              <p className="footnote">
                Clock backlog {readout.backlog.toFixed(4)}. That is time still waiting after a frame hit the step cap. It is not discarded.
              </p>
              {readout.pair ? (
                <>
                  <dl className="iris-stats">
                    <div>
                      <dt>Sep</dt>
                      <dd>{readout.sep.toFixed(3)}</dd>
                    </div>
                    <div>
                      <dt>Max</dt>
                      <dd>{readout.sepMax.toFixed(3)}</dd>
                    </div>
                    <div>
                      <dt>Align</dt>
                      <dd>{readout.alignRelax.toFixed(3)}</dd>
                    </div>
                    <div>
                      <dt>Slip</dt>
                      <dd>{readout.slip.toFixed(3)}</dd>
                    </div>
                  </dl>
                  <Spark values={readout.series} />
                </>
              ) : (
                <p className="footnote">
                  This pair needs a prescribed velocity. Lorentz and memory are force laws, so it stays off.
                </p>
              )}
              <Slider
                label="Lambda"
                min={0.5}
                max={48}
                step={0.1}
                value={lambda}
                display={lambda.toFixed(1)}
                onChange={(next) => {
                  setLambda(next)
                  simRef.current?.setRelax(next)
                  simRef.current?.setSeed(seed)
                }}
              />
              <Slider
                label="Seed"
                min={1}
                max={9999}
                step={1}
                value={seed}
                display={String(seed)}
                onChange={(next) => {
                  setSeed(next)
                  simRef.current?.setSeed(next)
                  simRef.current?.reset()
                }}
              />
              <div className="choice-row pause-row">
                <button
                  type="button"
                  className="choice"
                  data-active={paused}
                  onClick={() => {
                    const next = !paused
                    setPaused(next)
                    simRef.current?.setPaused(next)
                  }}
                >
                  {paused ? "Resume" : "Pause"}
                </button>
                <button
                  type="button"
                  className="choice"
                  onClick={() => simRef.current?.step()}
                >
                  Step
                </button>
              </div>
              <Slider
                label="Particles"
                min={80}
                max={2200}
                step={20}
                value={settings.count}
                display={settings.count.toLocaleString("en-US")}
                onChange={(count) => patch({ count })}
              />
              <Slider
                label="Force"
                min={0.15}
                max={2.4}
                step={0.01}
                value={settings.force}
                display={`${settings.force.toFixed(2)}×`}
                onChange={(force) => patch({ force })}
              />
              <Slider
                label="Trails"
                min={0}
                max={1}
                step={0.01}
                value={settings.trail}
                display={settings.trail < 0.04 ? "off" : `${Math.round(settings.trail * 100)}`}
                onChange={(trail) => patch({ trail })}
              />
              <Slider
                label="Color shift"
                min={0}
                max={1}
                step={0.01}
                value={settings.shift}
                display={settings.shift < 0.02 ? "still" : `${Math.round(settings.shift * 100)}`}
                onChange={(shift) => patch({ shift })}
              />
              <Slider
                label="Links"
                min={0}
                max={1}
                step={0.01}
                value={settings.link}
                display={settings.link <= 0.015 ? "off" : `${Math.round(linkRadius(settings.link))} px`}
                onChange={(link) => patch({ link })}
              />

              <p className="dock-label">Pointer</p>
              <div className="choice-row" role="radiogroup" aria-label="Pointer force">
                {POINTERS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="radio"
                    aria-checked={settings.pointer === item.id}
                    data-active={settings.pointer === item.id}
                    className="choice"
                    onClick={() => patch({ pointer: item.id as PointerMode })}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <p className="dock-label">Background</p>
              <div className="swatches" role="radiogroup" aria-label="Background color">
                {BACKGROUNDS.map((swatch) => (
                  <button
                    key={swatch.id}
                    type="button"
                    role="radio"
                    aria-checked={settings.background === swatch.id}
                    aria-label={swatch.label}
                    title={swatch.label}
                    data-active={settings.background === swatch.id}
                    className="swatch"
                    style={{ backgroundColor: swatch.hex }}
                    onClick={() => patch({ background: swatch.id as BackgroundId })}
                  />
                ))}
              </div>

              <p className="legend">
                <i className="swatch-key co" aria-hidden />
                co-rotating
                <i className="swatch-key counter" aria-hidden />
                counter
              </p>
            </>
          ) : null}

          {mode === "atlas" ? (
            <div className="atlas">
              <p className="footnote">
                Iris is the name of the reference, not a force. Classes are not promoted. A new module stays in its own class and does not rewrite the canvas. The sections below are the Atlas passages this register cites.
              </p>
              {ATLAS_SECTIONS.map((section) => (
                <article key={section.id} id={`atlas-${section.id}`} className="atlas-entry">
                  <header className="atlas-head">
                    <h2>{section.title}</h2>
                  </header>
                  <p>{section.text}</p>
                </article>
              ))}
              {entriesFor(settings.field).map((entry) => (
                <article key={entry.id} className="atlas-entry">
                  <header className="atlas-head">
                    <h2>{entry.title}</h2>
                    <span className="klass" data-class={entry.klass}>
                      {entry.klass}
                    </span>
                  </header>
                  <p className="equation">{entry.equation}</p>
                  <p>
                    <span>Units. </span>
                    {entry.units}
                  </p>
                  <p>
                    <span>Assumptions. </span>
                    {entry.assumptions}
                  </p>
                  <p>
                    <span>Validity. </span>
                    {entry.validity}
                  </p>
                  <p>
                    <span>Source. </span>
                    {entry.source}
                    {entry.atlas ? (
                      <>
                        {" "}
                        <a href={`#atlas-${entry.atlas}`}>Atlas §{entry.atlas}</a>
                      </>
                    ) : null}
                  </p>
                  <p>
                    <span>Not claimed. </span>
                    {entry.notClaimed}
                  </p>
                </article>
              ))}
            </div>
          ) : null}

          {mode !== "atlas" ? (
            <p className="footnote">
              Lines take the sign of Δr × v — linkage, not a measured helicity. Illustration, not a certified run.
            </p>
          ) : null}
        </div>

        <div className="dock-actions">
          <button type="button" className="action" onClick={() => simRef.current?.clearTrails()}>
            <Eraser aria-hidden />
            Clear
          </button>
          <button type="button" className="action" onClick={() => simRef.current?.reset()}>
            <RotateCcw aria-hidden />
            Reset
          </button>
          <button
            type="button"
            className="action primary"
            onClick={() => {
              void saveImage()
            }}
          >
            <Download aria-hidden />
            Screenshot
          </button>
        </div>
      </aside>
      </div>
    </main>
  )
}

function Spark({ values, label = "Mean separation over the pair clock" }: { values: number[]; label?: string }) {
  if (values.length < 2) return null
  const max = Math.max(...values, 1e-6)
  const points = values
    .map((value, index) => `${(index / (values.length - 1)) * 100},${26 - (value / max) * 24}`)
    .join(" ")
  return (
    <svg className="spark" viewBox="0 0 100 28" role="img" aria-label={label}>
      <polyline points={points} />
    </svg>
  )
}

function Slider({
  label,
  min,
  max,
  step,
  value,
  display,
  onChange,
}: {
  label: string
  min: number
  max: number
  step: number
  value: number
  display: string
  onChange: (value: number) => void
}) {
  return (
    <label className="slider">
      <span className="slider-name">{label}</span>
      <span className="slider-value">{display}</span>
      <input
        className="iris-range"
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={display}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </label>
  )
}
