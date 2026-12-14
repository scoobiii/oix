# OIX ↔ turbine instrumentation interoperability

OIX remains the optical/photonics domain owner. This integration is an optional
instrumentation interface for the ParametrIX industrial gas-turbine digital
thread; it does not move gas-turbine design ownership into OIX.

## Candidate optical measurement domains

- Fiber Bragg grating (FBG) temperature/strain sensing.
- Fiber-optic vibration/acoustic sensing.
- Optical encoders and timing references.
- Photonic interrogator telemetry with calibration metadata.

No sensor is presumed suitable for hot-section installation. Temperature,
pressure, vibration, radiation, packaging, bonding, calibration drift and
hazardous-area requirements need a qualified sensor and installation review.

## Interface contract

OIX publishes measurement metadata and calibration/provenance. ParametrIX
associates channels with CAD coordinates and component identifiers. HIX
orchestrates acquisition jobs. VUC independently verifies hashes, calibration
records, timestamps, uncertainty and completeness.

Raw measurements must remain distinguishable from simulated, estimated and
synthetic values. An optical measurement is not a turbine performance
certificate; it is one evidence source in a wider test campaign.

## Status

This repository contributes only a versioned interface fixture and CI schema
check. It does not claim a working sensor driver, hardware integration, or
validated measurement chain.
