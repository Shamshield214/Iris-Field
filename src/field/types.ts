export const FIELDS = [
  {
    id: "flux",
    label: "Flux",
    blurb: "Tracers follow a divergence-free flux function — ideal field lines.",
    eq: "B = (∂ψ/∂y, −∂ψ/∂x)    ∇·B = 0",
    scalar: "|ψ|",
  },
  {
    id: "lorentz",
    label: "Lorentz",
    blurb: "Boris push. Out-of-plane B, in-plane electric field.",
    eq: "a = (q/m) (E + v × B)",
    scalar: "|B|",
  },
  {
    id: "shear",
    label: "Shear",
    blurb: "Periodic shear wound through Taylor–Green cells. Still incompressible.",
    eq: "∇·v = 0    v = shear + Taylor–Green",
    scalar: "|ψ|",
  },
  {
    id: "memory",
    label: "Memory",
    blurb: "Flux force plus an exponential kernel — the linear Mori–Zwanzig case.",
    eq: "ż = v − z/τ      v̇ = F − (γ/τ) z",
    scalar: "|ψ|",
  },
] as const

export type FieldId = (typeof FIELDS)[number]["id"]

export const BACKGROUNDS = [
  { id: "void", label: "Void", hex: "#07080c", light: false },
  { id: "graphite", label: "Graphite", hex: "#161920", light: false },
  { id: "tide", label: "Tide", hex: "#071418", light: false },
  { id: "ember", label: "Ember", hex: "#160d0a", light: false },
  { id: "vellum", label: "Vellum", hex: "#efe4d2", light: true },
] as const

export type BackgroundId = (typeof BACKGROUNDS)[number]["id"]

export const POINTERS = [
  { id: "stir", label: "Stir" },
  { id: "pull", label: "Pull" },
  { id: "push", label: "Push" },
] as const

export type PointerMode = (typeof POINTERS)[number]["id"]

export type Settings = {
  field: FieldId
  count: number
  force: number
  trail: number
  shift: number
  link: number
  pointer: PointerMode
  background: BackgroundId
}

export type Runtime = Settings & { reduced: boolean }

export const DEFAULT_SETTINGS: Settings = {
  field: "flux",
  count: 880,
  force: 1,
  trail: 0.64,
  shift: 0.16,
  link: 0.36,
  pointer: "stir",
  background: "void",
}

export type Readout = {
  speed: number
  circ: number
  scalar: number
  links: number
  n: number
  sep: number
  sepMax: number
  alignIdeal: number
  alignRelax: number
  slip: number
  series: number[]
  wave: boolean
  waveErr: number
  pair: boolean
  backlog: number
  chargeK: number
  chargeW: number
  chargeGap: number
  chargeAlign: number
  pic: boolean
  picK: number
  picW: number
  picErr: number
  picGauss: number
  picNeut: number
  picSep: number
  picSeries: number[]
  em: boolean
  emK: number
  emW: number
  emErr: number
  emGauss: number
  emCont: number
  emS: number
  emSeries: number[]
  emAccount: number
  emIn: number
  emOut: number
  em2: boolean
  em2K: number
  em2W: number
  em2B: number
  em2Err: number
  em2Gauss: number
  em2Cont: number
  em2Div: number
  em2Time: number
  em2Series: number[]
}

export const STORAGE_KEY = "iris-field-v1"

export function clamp(n: number, lo: number, hi: number) {
  return Math.min(hi, Math.max(lo, n))
}

export function linkRadius(link: number) {
  if (link <= 0.015) return 0
  return 18 + link * 74
}

export function fieldMeta(id: FieldId) {
  return FIELDS.find((f) => f.id === id) ?? FIELDS[0]
}

export function backgroundMeta(id: BackgroundId) {
  return BACKGROUNDS.find((b) => b.id === id) ?? BACKGROUNDS[0]
}

function isId<T extends string>(ids: readonly T[], value: unknown): value is T {
  return typeof value === "string" && (ids as readonly string[]).includes(value)
}

export function parseSettings(raw: unknown): Settings {
  const o = raw && typeof raw === "object" ? (raw as Partial<Settings>) : {}
  const count = Number(o.count)
  const force = Number(o.force)
  const trail = Number(o.trail)
  const shift = Number(o.shift)
  const link = Number(o.link)
  return {
    field: isId(FIELDS.map((f) => f.id), o.field) ? o.field : DEFAULT_SETTINGS.field,
    count: clamp(Number.isFinite(count) ? Math.round(count) : DEFAULT_SETTINGS.count, 80, 2200),
    force: clamp(Number.isFinite(force) ? force : DEFAULT_SETTINGS.force, 0.15, 2.4),
    trail: clamp(Number.isFinite(trail) ? trail : DEFAULT_SETTINGS.trail, 0, 1),
    shift: clamp(Number.isFinite(shift) ? shift : DEFAULT_SETTINGS.shift, 0, 1),
    link: clamp(Number.isFinite(link) ? link : DEFAULT_SETTINGS.link, 0, 1),
    pointer: isId(POINTERS.map((p) => p.id), o.pointer) ? o.pointer : DEFAULT_SETTINGS.pointer,
    background: isId(BACKGROUNDS.map((b) => b.id), o.background)
      ? o.background
      : DEFAULT_SETTINGS.background,
  }
}
