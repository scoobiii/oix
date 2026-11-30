/**
 * Deterministic optical physics regression models derived from MIT OCW 2.71, 6.161, 6.007, and 8.02.
 * Pure TypeScript (Browser + Node safe) for CAE field computation and regression testing.
 */

export interface SnellFresnelResult {
  criticalAngleDeg: number | null;
  brewsterAngleDeg: number;
  totalInternalReflection: boolean;
  thetaTransmittedDeg: number | null;
  reflectanceS: number;
  reflectanceP: number;
  transmittanceMean: number;
}

export function computeSnellFresnel(n1: number, n2: number, thetaIncidentDeg: number): SnellFresnelResult {
  if (n1 <= 0 || n2 <= 0) {
    throw new Error('Índices de refração n1 e n2 devem ser positivos');
  }
  if (thetaIncidentDeg < 0 || thetaIncidentDeg >= 90) {
    throw new Error('Ângulo de incidência deve estar em [0, 90) graus');
  }

  const rad = (thetaIncidentDeg * Math.PI) / 180;
  const sinT = (n1 / n2) * Math.sin(rad);
  const criticalAngleDeg = n1 > n2 ? (Math.asin(n2 / n1) * 180) / Math.PI : null;
  const brewsterAngleDeg = (Math.atan2(n2, n1) * 180) / Math.PI;

  if (sinT >= 1) {
    return {
      criticalAngleDeg,
      brewsterAngleDeg,
      totalInternalReflection: true,
      thetaTransmittedDeg: null,
      reflectanceS: 1,
      reflectanceP: 1,
      transmittanceMean: 0,
    };
  }

  const thetaT = Math.asin(sinT);
  const cosI = Math.cos(rad);
  const cosT = Math.cos(thetaT);

  const rs = (n1 * cosI - n2 * cosT) / (n1 * cosI + n2 * cosT);
  const rp = (n2 * cosI - n1 * cosT) / (n2 * cosI + n1 * cosT);
  const reflectanceS = rs * rs;
  const reflectanceP = rp * rp;

  return {
    criticalAngleDeg,
    brewsterAngleDeg,
    totalInternalReflection: false,
    thetaTransmittedDeg: (thetaT * 180) / Math.PI,
    reflectanceS,
    reflectanceP,
    transmittanceMean: 1 - 0.5 * (reflectanceS + reflectanceP),
  };
}

/**
 * MIT 6.161 / 8.02 Malus's Law through a sequence of linear polarizers (angles in degrees).
 */
export function computeMalusCascade(i0: number, polarizerAnglesDeg: number[]): number {
  if (i0 < 0) throw new Error('Intensidade inicial i0 deve ser >= 0');
  if (polarizerAnglesDeg.length === 0) return i0;

  // Unpolarized input loses 50% at first ideal linear polarizer
  let intensity = 0.5 * i0;
  for (let i = 1; i < polarizerAnglesDeg.length; i++) {
    const deltaRad = ((polarizerAnglesDeg[i] - polarizerAnglesDeg[i - 1]) * Math.PI) / 180;
    intensity *= Math.cos(deltaRad) ** 2;
  }
  return intensity;
}

/**
 * MIT 8.02 Michelson Interferometer intensity & diffraction grating maxima.
 */
export function computeMichelsonIntensity(i0: number, pathDiffNm: number, wavelengthNm: number, visibility = 1.0): number {
  if (wavelengthNm <= 0) throw new Error('Comprimento de onda deve ser positivo');
  const phase = (2 * Math.PI * pathDiffNm) / wavelengthNm;
  return 0.5 * i0 * (1 + visibility * Math.cos(phase));
}

export function computeGratingAngleDeg(slitSpacingNm: number, wavelengthNm: number, order: number): number | null {
  if (slitSpacingNm <= 0 || wavelengthNm <= 0) throw new Error('Parâmetros da rede devem ser positivos');
  const sinTheta = (order * wavelengthNm) / slitSpacingNm;
  if (Math.abs(sinTheta) > 1) return null;
  return (Math.asin(sinTheta) * 180) / Math.PI;
}

export interface CadCaeCamMetrics {
  stockDimensionsMm: [number, number, number];
  massAluminumKg: number;
  thermalLoadLedW: number;
  thermalLoadEsp32W: number;
  estimatedJunctionTempC: number;
  maxDeflectionMm: number;
  toolpathLengthMm: number;
  gcodeLines: string[];
}

/**
 * Deterministic CAD/CAE/CAM engineering metrics for the 240x140x12 mm anodized 6061-T6 optical breadboard.
 */
export function computeBenchCadCaeCam(ledCurrentMa = 20, ambientTempC = 24): CadCaeCamMetrics {
  const lengthMm = 240;
  const widthMm = 140;
  const thicknessMm = 12;
  // Volume in cm^3 minus ~4.2% for 24 M6 bores & pocket reliefs; Al 6061-T6 density = 2.70 g/cm^3
  const volumeCm3 = (lengthMm * widthMm * thicknessMm * 0.958) / 1000;
  const massAluminumKg = Number(((volumeCm3 * 2.7) / 1000).toFixed(4));

  // Classical LED + ESP32 thermal dissipation (W)
  const thermalLoadLedW = Number(((ledCurrentMa / 1000) * 3.1).toFixed(3));
  const thermalLoadEsp32W = 0.48;
  // Approximate natural convection + aluminum baseplate thermal resistance R_th ~ 4.2 C/W
  const estimatedJunctionTempC = Number((ambientTempC + (thermalLoadLedW + thermalLoadEsp32W) * 4.2).toFixed(2));

  // Simply-supported beam bending estimate for 0.85 kg total assembly load over 220 mm span (E_Al = 68.9 GPa)
  const F = 9.81 * (massAluminumKg + 0.25);
  const L = 0.22;
  const I = (0.14 * Math.pow(0.012, 3)) / 12;
  const E = 68.9e9;
  const maxDeflectionMm = Number((((F * Math.pow(L, 3)) / (48 * E * I)) * 1000).toFixed(6));

  // Deterministic 3-axis CNC CAM toolpath (6 mm carbide endmill perimeter + 24 M6 grid holes)
  const gcodeLines: string[] = [
    'G21 G90 G17 (Unidades mm, absoluto, plano XY)',
    'G54 (Origem canto inferior esquerdo da placa 240x140x12 mm)',
    'T01 M06 (Fresa topo metal duro D6.0 mm - Al 6061-T6)',
    'S12000 M03 (12000 RPM horario)',
    'G00 Z15.000',
    'G00 X-3.000 Y-3.000',
    'G01 Z-2.500 F320',
    'G01 X243.000 Y-3.000 F900 (Contorno externo passo 1)',
    'G01 X243.000 Y143.000',
    'G01 X-3.000 Y143.000',
    'G01 X-3.000 Y-3.000',
    'G00 Z15.000',
    'T02 M06 (Broca helicoidal D5.0 mm - pre-furo M6)',
    'S4500 M03',
  ];

  let toolpathLengthMm = 246 * 2 + 146 * 2;
  let prevX = 0;
  let prevY = 0;
  for (let gx = 20; gx <= 220; gx += 40) {
    for (let gy = 20; gy <= 120; gy += 33) {
      toolpathLengthMm += Math.hypot(gx - prevX, gy - prevY);
      prevX = gx;
      prevY = gy;
      gcodeLines.push(`G81 X${gx.toFixed(1)} Y${gy.toFixed(1)} Z-12.5 R2.0 F180`);
    }
  }
  gcodeLines.push('G80', 'G00 Z25.000', 'M05', 'M30');

  return {
    stockDimensionsMm: [lengthMm, widthMm, thicknessMm],
    massAluminumKg,
    thermalLoadLedW,
    thermalLoadEsp32W,
    estimatedJunctionTempC,
    maxDeflectionMm,
    toolpathLengthMm: Number(toolpathLengthMm.toFixed(1)),
    gcodeLines,
  };
}

export type BenchHardwareProfile = 'lab' | 'arduino';

export interface BenchPowerBudget {
  profile: BenchHardwareProfile;
  powerOn: boolean;
  supplyVoltageV: number;
  ledCurrentMa: number;
  electricalPowerW: number;
  opticalTxPowerMw: number;
  opticalRxPowerMw: number;
  opticalPowerDbm: number | null;
  thermalPowerW: number;
  couplingEfficiencyPct: number;
  arduinoPwm8Bit: number;
  arduinoAdc10Bit: number;
}

export function computeBenchPowerBudget(params: {
  profile: BenchHardwareProfile;
  powerOn: boolean;
  ledCurrentMa: number;
  modes: number;
  meanEta: number;
  meanSqueezing: number;
  analyzerDeg: number;
}): BenchPowerBudget {
  const clampedMa = Math.max(0, Math.min(40, params.ledCurrentMa));
  const supplyVoltageV = params.profile === 'arduino' ? 5.0 : 12.0;

  if (!params.powerOn || clampedMa === 0) {
    return {
      profile: params.profile,
      powerOn: false,
      supplyVoltageV,
      ledCurrentMa: 0,
      electricalPowerW: 0,
      opticalTxPowerMw: 0,
      opticalRxPowerMw: 0,
      opticalPowerDbm: null,
      thermalPowerW: 0,
      couplingEfficiencyPct: 0,
      arduinoPwm8Bit: 0,
      arduinoAdc10Bit: 0,
    };
  }

  const controllerIdleW = params.profile === 'arduino' ? 0.22 : 1.45;
  const driverLossFactor = params.profile === 'arduino' ? 0.82 : 0.94;
  const ledForwardV = 3.1;
  const ledElecW = (clampedMa / 1000) * ledForwardV;
  const electricalPowerW = Number((controllerIdleW + ledElecW / driverLossFactor + params.modes * 0.04).toFixed(4));

  // Classical optical conversion efficiency (~18% lab laser diode / ~9% LED)
  const electroOpticalEff = params.profile === 'lab' ? 0.18 : 0.09;
  const opticalTxPowerMw = Number((ledElecW * 1000 * electroOpticalEff).toFixed(4));

  const malusFactor = Math.cos((params.analyzerDeg * Math.PI) / 180) ** 2;
  const squeezingGain = 1 + 0.15 * Math.sinh(params.meanSqueezing) ** 2;
  const rawRxMw = opticalTxPowerMw * Math.max(0.01, params.meanEta) * Math.max(0.02, malusFactor) * squeezingGain;
  const opticalRxPowerMw = Number(rawRxMw.toFixed(4));
  const opticalPowerDbm = Number((10 * Math.log10(Math.max(1e-6, opticalRxPowerMw))).toFixed(2));
  const thermalPowerW = Number(Math.max(0, electricalPowerW - opticalTxPowerMw / 1000).toFixed(4));
  const couplingEfficiencyPct = Number(((opticalRxPowerMw / Math.max(1e-6, opticalTxPowerMw)) * 100).toFixed(2));

  const arduinoPwm8Bit = Math.round((clampedMa / 40) * 255);
  const pdVoltageRatio = Math.min(1, opticalRxPowerMw / (params.profile === 'lab' ? 20 : 12));
  const arduinoAdc10Bit = Math.round(pdVoltageRatio * 1023);

  return {
    profile: params.profile,
    powerOn: true,
    supplyVoltageV,
    ledCurrentMa: clampedMa,
    electricalPowerW,
    opticalTxPowerMw,
    opticalRxPowerMw,
    opticalPowerDbm,
    thermalPowerW,
    couplingEfficiencyPct,
    arduinoPwm8Bit,
    arduinoAdc10Bit,
  };
}

export function generateArduinoOpticsSketch(baudRate = 115200): string {
  return [
    '// ParametrIX GBS-ARM64 — Versao Arduino (Bancada Optica Classica MIT 6.161 / 8.02)',
    '// Hardware: Arduino Uno/Nano/ESP32 + LED Colimado (D9 PWM) + Fotodiodo TIA (A0) + Servo Polarizador (D6)',
    '#include <Servo.h>',
    '',
    'const int PIN_LED_PWM = 9;',
    'const int PIN_PD_ADC = A0;',
    'const int PIN_SERVO = 6;',
    'Servo analyzerServo;',
    'bool benchPowerOn = false;',
    'int pwmValue = 140;',
    'int analyzerDeg = 30;',
    '',
    'void setup() {',
    `  Serial.begin(${baudRate});`,
    '  pinMode(PIN_LED_PWM, OUTPUT);',
    '  analogWrite(PIN_LED_PWM, 0);',
    '  analyzerServo.attach(PIN_SERVO);',
    '  analyzerServo.write(analyzerDeg);',
    '}',
    '',
    'void loop() {',
    '  if (Serial.available()) {',
    "    String cmd = Serial.readStringUntil('\\n');",
    '    cmd.trim();',
    '    if (cmd == "ON") benchPowerOn = true;',
    '    else if (cmd == "OFF") benchPowerOn = false;',
    '    else if (cmd.startsWith("PWM ")) pwmValue = constrain(cmd.substring(4).toInt(), 0, 255);',
    '    else if (cmd.startsWith("ANGLE ")) {',
    '      analyzerDeg = constrain(cmd.substring(6).toInt(), 0, 90);',
    '      analyzerServo.write(analyzerDeg);',
    '    }',
    '  }',
    '  analogWrite(PIN_LED_PWM, benchPowerOn ? pwmValue : 0);',
    '  int adcRaw = analogRead(PIN_PD_ADC);',
    '  float vPd = (adcRaw / 1023.0) * 5.0;',
    '  Serial.print("{\\"power\\":"); Serial.print(benchPowerOn ? "true" : "false");',
    '  Serial.print(",\\"pwm\\":"); Serial.print(benchPowerOn ? pwmValue : 0);',
    '  Serial.print(",\\"adc\\":"); Serial.print(adcRaw);',
    '  Serial.print(",\\"v_pd\\":"); Serial.print(vPd, 4);',
    '  Serial.print(",\\"angle\\":"); Serial.print(analyzerDeg);',
    '  Serial.println("}");',
    '  delay(250);',
    '}',
  ].join('\n');
}

