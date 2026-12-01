# Photonic Device and Optical Ecosystem Scope

**Status:** domain taxonomy and research requirements; not a fabricated-device inventory.  
**Owner:** OIX — photonics domain knowledge and research catalog.  
**Policy:** ZERO MOCK / ZERO FAKE.

## 1. Scope

OIX owns the photonic-domain taxonomy for a portable heterogeneous computer: isolated photonic integrated circuit (PIC), optical devices, optical logic/compute functions, optical interconnects, external optical modules and test/calibration ecosystem. ParametrIX owns integrated product architecture and physical CAD/CAE/CAM orchestration.

A device listed here is a design/research item, not evidence that it exists in hardware.

## 2. Device taxonomy

### Optical generation and conditioning
Laser/source interface; on-chip or external source must be explicitly selected. Include wavelength stabilization, power control/monitoring, attenuation, polarization control and wavelength selection where required. Optical amplification requires a quantified link-budget justification.

### Passive PIC devices
Single-/multimode waveguides, bends, crossings, tapers, splitters/combiners, directional couplers, MMIs, edge/grating couplers, mode converters, resonators/rings, filters, delay structures, MZIs, optical switches/routing, monitor taps and test structures.

### Active/electro-optic PIC devices
Electro-optic modulators, phase shifters, tunable couplers, photodetectors where supported by the heterogeneous stack, thermal/electrical tuning, monitor structures, RF electrodes, bias pads, driver interfaces and detector readout interfaces.

## 3. Optical logic and compute inventory

Map required operations to physical mechanisms, not just Boolean symbols:
- AND, OR, NOT, NAND, NOR, XOR and XNOR;
- mux/demux, switching, routing and fan-out;
- arithmetic primitives and multiply-accumulate;
- synchronization, clock distribution and signal restoration;
- conversion between optical encodings and electronic interfaces.

For every operation, record input/output encoding, device topology, wavelength, optical power, bandwidth, extinction/contrast, insertion loss, crosstalk, footprint, latency, energy, cascadability, fan-out, restoration/noise margin and external electronics requirements.

Do not claim a universal, cascadable all-optical logic family unless each gate and gate composition have experimental evidence in the declared platform. A truth table, simulated response or paper result from another platform is not product validation.

## 4. External optical ecosystem

External laser/source modules and power/control interfaces; fiber pigtails, patch cords, arrays, connectors, adapters and feedthroughs; optical transceivers and electro-optical conversion modules; coupling/alignment fixtures, stages and reference targets; optical power meters, spectrum analyzers, tunable sources, polarization controllers and optical/electrical probes; cleaning/inspection tools; calibration artifacts, reference devices, test coupons and spare optical assemblies.

The wider product ecosystem (chargers, batteries, docks, host peripherals, network accessories, service fixtures and packaging) is owned at system level by ParametrIX. OIX specifies optical interfaces and optical-domain requirements.

## 5. Platform and materials decision records

TFLN/LNOI, SiN, SOI and heterogeneous stacks are candidates, not blanket selections. Each decision record must state use case/device function; substrate/orientation/film thickness/stack; process flow and process owner; propagation/bend/coupling loss and variability evidence; RF/electrode and thermal constraints; packaging/fiber attach/alignment tolerance; yield/reliability/supply chain/cost assumptions; source paper/DOI, experimental conditions and transferability limits.

Do not infer a fabrication recipe from an abstract or bibliography entry. Do not mirror publisher PDFs without verified redistribution permission.

## 6. Research evidence classes

- PAPER_REPORTED: claim reported by a cited publication under its stated conditions.
- REPRODUCED: independently reproduced with declared method and data.
- SIMULATED: model output with solver, version, mesh/boundary conditions and assumptions.
- MEASURED: physical measurement with sample, instrument, calibration and uncertainty.
- PRODUCT_VERIFIED: product-specific acceptance evidence.
- FOUNDRY_APPROVED: process-specific approval by authorized process owner.

A paper result is not automatically reproduced, measured on our device, product-verified or foundry-approved.

## 7. Interfaces and device records

ParametrIX consumes device geometry, material stack, port definitions, layout constraints and system budgets. HIX consumes capability metadata and runtime adapter contracts; it must not infer hardware capability from a device name. VUC consumes versioned claims, assumptions, evidence references and acceptance criteria, independently of OIX research assertions.

Every device/gate record requires stable ID, function, platform, physical mechanism, ports, units, operating envelope, design files, simulation/measurement evidence, limitations, owner, maturity state and next acceptance gate.

Use NOT_IMPLEMENTED, RESEARCH_REQUIRED, SPECIFIED, DESIGNED, SIMULATED, MEASURED, VERIFIED, QUALIFIED, RELEASED or BLOCKED. A diagram or mock is not evidence of implementation.
