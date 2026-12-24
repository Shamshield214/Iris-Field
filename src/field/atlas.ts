/** Sections of the Iris Scientific Atlas that the register actually cites.
 *  Plain text, not a second derivation. Iris is a name, not a force.
 */

export type AtlasSection = {
  id: string
  title: string
  text: string
}

export const ATLAS_SECTIONS: AtlasSection[] = [
  {
    id: "2.4",
    title: "§2.4 Plasma, collapse, stars and enrichment",
    text: "Nonrelativistic single-fluid MHD with constant magnetic diffusivity η_m: mass continuity, momentum with the magnetic tension and pressure, the induction equation, ∇·B = 0, and Poisson’s equation for self-gravity. D_t = ∂_t + v·∇. Close with an equation of state and an energy equation. Ideal MHD energy includes ρ v²/2 + u + B²/(2 μ0). No jet is guaranteed by winding a field. For closed suitable magnetic boundaries, magnetic helicity changes only by resistivity. Open domains need relative helicity and a boundary flux. Approximate helicity preservation does not preserve individual field lines. The screen linkage score is not this helicity.",
  },
  {
    id: "3",
    title: "§3 Exact reduction",
    text: "For constant matrices, ẋ = A x + B y and ẏ = C x + D y. Variation of constants gives y(t) = e^{D t} y0 + ∫ e^{D(t−s)} C x(s) ds, and a memory kernel K(t) = B e^{D t} C in the equation for x. K is a kernel of the chosen reduction, not a new force. For a time-independent projector, the Mori–Zwanzig form has a Markov term, an initial-condition term, and a memory integral. Mori equilibrium identities require the specified stationary inner product. Fast decay of a kernel does not by itself justify a Markov approximation. The screen relaxation ż = −z/τ + v is the scalar case of this reduction, not a plasma closure.",
  },
]

export function atlasSection(id: string) {
  return ATLAS_SECTIONS.find((section) => section.id === id) ?? null
}
