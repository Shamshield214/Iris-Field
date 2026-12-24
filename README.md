# Iris Field

Iris — mapping the connective mechanisms of nature across scales through established science and mathematics.

Interactive 2D particle field. The first canvas is preserved. It illustrates four kinematic models. It is not a certified MHD, plasma, or gravitational solver.

Live deployment: [iris-field.vercel.app](https://iris-field.vercel.app/)

## Modes

- **Explore.** The field, the active equation, and the pointer. Drag to stir.
- **Laboratory.** Particle count, force, trails, color, links, pointer, background, pause, and single-step. Layers for the swarm, the ideal tracer, the relaxation twin, the string, the charge sample, the electrostatic PIC, the 1D electromagnetic PIC, and the 2D electromagnetic PIC. Readouts for the swarm are screen units. The charge readout is the normalized Boris state. The PIC readout is the normalized Vlasov–Poisson state. The EM readout is the normalized 1D3V Maxwell state. The EM2 readout is the normalized 2D3V Maxwell state.
- **Atlas.** Each visible feature is classed ESTABLISHED, DERIVED, SIMULATED, HYPOTHETICAL, or ARTISTIC, with the equation, units, assumptions, and what is not claimed.

Only one of the four canvas fields runs at a time. The string and the charge sample have their own clocks. They are not coupled to that field or to each other.

## Run

```bash
npm install
npm run dev
```

Open the printed local URL. `npm test` includes the field checks. `npm run build` makes the Vercel build.

## What is actually calculated

| Piece | Class | Check |
|---|---|---|
| Flux and shear velocities | DERIVED, divergence-free | `src/field/flows.test.ts` |
| Lorentz electric field | DERIVED, curl-free in the plane | same |
| Magnetic rotation | SIMULATED, speed kept when E = 0 | same |
| Memory kernel | DERIVED linear exponential, v frozen on the step | same |
| Trails, links, color, pointer | ARTISTIC | not in the integrator |
| Vacuum plane wave | ESTABLISHED, prescribed | `src/field/plane-wave.test.ts` |
| Boris charge push | SIMULATED, nonrelativistic | same |
| Electrostatic PIC | SIMULATED, CIC and leapfrog | `src/field/pic.test.ts` |
| Electromagnetic PIC, 1D3V | SIMULATED, Yee, Boris, Esirkepov | `src/field/em-pic.test.ts` |
| Electromagnetic PIC, 2D3V | SIMULATED, separate Yee grid | `src/field/em-pic-2d.test.ts` |
| Cold filamentation | ESTABLISHED dispersion, SIMULATED growth | same |

Measured on this baseline, 9×9 samples at t = 0, 1.7, 4.2: flux \|∇·v\| max 2.4×10⁻⁴ (the ψ stencil), shear \|∇·v\| max 1.2×10⁻¹¹, Lorentz \|∇×E\| max 6.4×10⁻¹².

Scientific reference: Project Michael research package 1.4, Iris Scientific Atlas. Iris is a name, not a force.

## Comparison

The pair now steps at a fixed 1/128. Rendering only fills an accumulator, so the same seed finishes in the same place under different frame rates, up to four steps per frame. Separation is the short periodic distance. Slip is |v − u|. Raising λ pulls the dots toward the rings, and then toward the Euler limit of this split rather than toward Heun. The Wave layer is a separate string: interference of two traveling waves, plus a resonance check that is not drawn on the particles. It does not push them.

## Charges

Laboratory can show a prescribed vacuum plane wave and five charges. c = 1, ω = 1, E0 = 0.02, so a0 = 0.02. E and B satisfy the vacuum relations. The integrator is Boris, nonrelativistic, with velocity on the half-step. Kinetic-energy change is compared with electric work. The magnetic field does no work. The particles do not alter E or B. This is not the screen Lorentz illustration, and it is not a plasma.

The checks are in `src/field/plane-wave.test.ts`. Gyro-orbit error is second order and speed is kept. Uniform E is the leapfrog parabola. E×B drift does not depend on q or m and is already at roundoff for a particle that starts on the drift. The quiver formula is the weak-field limit: the leftover against the full push shrinks when a0 shrinks, not when Δt shrinks.

## Electrostatic PIC

Laboratory can show a periodic 1D electrostatic plasma: mobile electrons and a fixed neutralizing ion background. It is not the vacuum wave and not a Maxwell solver. Deposit and gather use cloud-in-cell. Poisson uses the three-point Laplacian. Particles use leapfrog. Dots feel the updated field. Rings keep the field from t = 0.

Normalization is e = m = ε0 = n0 = 1, so the plasma frequency is 1. The cold equilibrium stays field-free. A small cold displacement oscillates at that frequency once the grid is fine; the grid error is second order, and the leapfrog shift is the separate time error. Random loading noise falls with particle number. Over T = 100 the relative energy error at amplitude 0.01 stays under 2.3×10⁻³. At the drawn amplitude 0.05 the same grid and step reach 0.170 with 16 particles per cell. Gauss stays at roundoff. The scheme conserves momentum, not that energy. The two-stream check uses the cold equal-beam dispersion, including the Doppler term in the velocity perturbation. Its fastest growth is ωp / (2√2). The early and late fits both sit on that rate.

## Electromagnetic PIC

Laboratory can show a separate 1D3V plasma. The electrons have three velocity components. The fields vary only with x. Normalization adds c = 1, so μ0 = 1 and the skin depth is 1. The grid is Yee’s. The push is Boris. The longitudinal current is charge-conserving. The electrostatic PIC module is not modified and is not called by this one.

A periodic vacuum mode stays on the Yee phase. Against c k the phase error is second order in the spacing. The Nyquist eigenmode holds its amplitude through c Δt/Δx = 1 and the update is not defined above that. A production step uses 0.95. A Nyquist field started with B = 0 has no such margin: at the boundary it grows. A cold transverse wave approaches ω² = ω_p² + c² k² as the grid is refined. The remaining gap to the Yee-fluid root is the CIC shape S(k) = [sin(ξ)/ξ]², ξ = k Δx/2, and it does not fall when only Δt is reduced. The principal-zone root is Ω² = κ² + ω_p² S(k)². Aliases are outside that root. Below cutoff a driven wall settles to the evanescent profile; above cutoff the same wall launches a propagating wave. Wall nodes are half-cells, so a quiet plasma is neutral there and the half-cell Gauss residual uses exterior Ex = 0. The wall replaces Ey. The closed energy account is the change in K + W minus the boundary Poynting flux, using the E that Faraday saw and B after the full Faraday. On the shorted end that outgoing flux is zero. The raw |ΔU| on a driven run is not that residual. Half-step kinetic energy matches electric work. The integer-time sum is a diagnostic, not an invariant. Gauss’s law and charge continuity stay at roundoff. Magnetic rotation does no work. The periodic vacuum Poynting flux matches the field energy density. Periodic curves meet at the right edge. The manual step advances whichever scientific module is visible by one of its own steps.

## Electromagnetic PIC, two dimensions

Laboratory can show a separate 2D3V plasma. It does not call the 1D electromagnetic module or the electrostatic module. All three field components and all three velocity components are stored. The stagger is the x–y Yee layout. Jx and Jy are Esirkepov’s charge-conserving deposit. Jz is the cloud at the midpoint. The push is Boris. The live grid is 32 by 16, Δt = 0.04, at most two steps a frame, and only while that layer is visible.

Vacuum waves along x, along y, and on the diagonal stay on the Yee phase. The phase error against c|k| is second order, and two modes with the same |k| do not share the same Yee frequency. A cold transverse wave sits on the one-dimensional CIC root. Uniform Bz rotates a test electron at second order; that run does not deposit current, because a net electron current has no periodic magnetic equilibrium. A longitudinal oscillation exchanges kinetic and field energy. Random loading noise falls about as 1/√N. A random load that starts with E = 0 keeps a Gauss residual equal to ρ. Continuity still holds. That run is not charge-neutral.

The filament case is two cold beams, vz = ±v0, with the wave vector along x. The unstable fields are By and Ez. The growth rate is the cold-fluid root of ω⁴ − (ω_p² + c² k²) ω² − ω_p² k² v0² = 0. The drawing uses a seed of 0.02 so the stripe is visible. The measured check uses 10⁻⁵ and fits the late window, after the oscillating root has fallen behind the growing one. Stripes along y are that mode. They are not painted on. A quiet beam does not grow. The rate is not monotonic in the grid spacing, so no order is claimed for it. Two dimensions do not resolve a three-dimensional magnetic topology. A third index is the extension, and this module does not allocate it.

The benchmark manifest, with the logged numbers and the command that produced them, is [src/field/BENCHMARKS.md](src/field/BENCHMARKS.md).

## Known limits

Screen units for the swarm, not SI. Two dimensions for the swarm. The electrostatic layer and the 1D electromagnetic layer are each one spatial dimension. The 2D electromagnetic layer varies in x and y only. The comparison box is the period of the prescribed velocity, not the pixel screen. The charge layer uses c = 1 and stays at a0 = 0.02. Its vertical gain is a view, as are the PIC, EM, and EM2 gains. The EM2 color scale is the maximum in that frame. No gravity. No plasma feedback in the prescribed vacuum wave. The electromagnetic layers are the ones that let particles source E and B. Ions do not move. No relativistic push. In one dimension Bx is zero, so that grid has no magnetic monopole to measure and no reconnection, turbulence, jet, or spiral. The two-dimensional grid can hold a nonzero ∇×B in the plane. It still does not resolve a general three-dimensional magnetic topology, and it is not a reconnection or turbulence model. The string, the plane wave, the electrostatic PIC, and both electromagnetic PIC layers are not coupled to each other or to the swarm. A frame that exceeds the step cap keeps the unused time as backlog and shows it. That time is not thrown away, and a sustained overrun is not caught up. Pause does not make the integration symplectic. Circulation on screen is not a line integral and not helicity. Neither PIC scheme makes K + field energy an exact invariant, and a coarse grid moves the cold frequency. The 1D wall residual after subtracting the Poynting ledger is a few millionths, not roundoff. The filament fit excludes the early transient.
