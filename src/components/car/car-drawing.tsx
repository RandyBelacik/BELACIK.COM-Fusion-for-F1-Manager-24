import { useId, type ReactNode } from "react";

/**
 * A Formula 1 car of the 2022 to 2025 rules in plan and side elevation, drawn for Fusion. Two units are one
 * centimetre and the front axle stands at x = 220. Wheelbase (3600 mm), width (2000 mm), tyre sizes (720 mm high,
 * 305 and 405 mm wide) and floor width (1600 mm) follow the FIA technical regulations; the shapes in between are generic.
 * The save holds no geometry, so the drawing is the same for every constructor and only takes its colour.
 *
 * Every group carries `data-part`: the part names of the game, or an area the save says nothing about.
 */
export const GAME_PARTS = ["front_wing", "suspension", "body", "side_pods", "floor", "rear_wing", "engine", "ers", "gearbox"] as const;
export type GamePart = (typeof GAME_PARTS)[number];
export const OTHER_AREAS = ["tyres", "cockpit"] as const;
export type OtherArea = (typeof OTHER_AREAS)[number];
export type CarArea = GamePart | OtherArea;
export type CarView = "bodywork" | "cutaway" | "exploded";
/** Under the bodywork: visible in the cutaway and exploded views. */
export const INTERNAL: readonly CarArea[] = ["engine", "ers", "gearbox"];

type PartProps = { id: CarArea; children: ReactNode; className?: string };
export type PartWrapper = (p: PartProps) => ReactNode;
const Plain: PartWrapper = ({ id, children, className }) => (
  <g data-part={id} className={`car-part ${className ?? ""}`}>
    {children}
  </g>
);

/** The upper half as drawn, the lower half mirrored on the centre line. */
function Both({ children }: { children: ReactNode }) {
  return (
    <>
      <g className="car-half-a">{children}</g>
      <g className="car-half-b">
        <g transform="scale(1 -1)">{children}</g>
      </g>
    </>
  );
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Tread of a tyre seen from above: shoulder shading and the sidewall marking. */
function TyreTop({ x, y, w }: { x: number; y: number; w: number }) {
  return (
    <g>
      <rect x={x} y={-y - w} width={144} height={w} rx={13} className="car-tyre" />
      <rect x={x + 26} y={-y - w} width={92} height={w} rx={5} className="car-tread" />
      <path d={`M${x + 60} ${-y - w + 2}V${-y - 2}M${x + 84} ${-y - w + 2}V${-y - 2}`} className="car-hair" />
      <path d={`M${x + 14} ${-y - w + 3.5}H${x + 130}M${x + 14} ${-y - 3.5}H${x + 130}`} className="car-tyre-mark" />
    </g>
  );
}

export function CarTop({ Part = Plain }: { Part?: PartWrapper }) {
  const id = useId();
  const u = (n: string) => `url(#${id}${n})`;
  return (
    <g strokeLinejoin="round" strokeLinecap="round">
      <defs>
        <linearGradient id={`${id}body`} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="-62">
          <stop offset="0" stopColor="var(--car-body-hi)" />
          <stop offset=".35" stopColor="var(--car-body)" />
          <stop offset="1" stopColor="var(--car-body-lo)" />
        </linearGradient>
        <linearGradient id={`${id}pod`} gradientUnits="userSpaceOnUse" x1="0" y1="-38" x2="0" y2="-152">
          <stop offset="0" stopColor="var(--car-body-lo)" />
          <stop offset=".45" stopColor="var(--car-body)" />
          <stop offset=".72" stopColor="var(--car-body-hi)" />
          <stop offset="1" stopColor="var(--car-body-lo)" />
        </linearGradient>
        <linearGradient id={`${id}podx`} gradientUnits="userSpaceOnUse" x1="430" y1="0" x2="880" y2="0">
          <stop offset="0" stopColor="#000" stopOpacity="0" />
          <stop offset=".45" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity=".55" />
        </linearGradient>
        <linearGradient id={`${id}wing`} gradientUnits="userSpaceOnUse" x1="10" y1="0" x2="150" y2="0">
          <stop offset="0" stopColor="var(--car-body-hi)" />
          <stop offset="1" stopColor="var(--car-body-lo)" />
        </linearGradient>
        <linearGradient id={`${id}rear`} gradientUnits="userSpaceOnUse" x1="1034" y1="0" x2="1120" y2="0">
          <stop offset="0" stopColor="var(--car-body-lo)" />
          <stop offset=".3" stopColor="var(--car-body-hi)" />
          <stop offset="1" stopColor="var(--car-body-lo)" />
        </linearGradient>
        <pattern id={`${id}weave`} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="6" height="6" fill="var(--car-carbon)" />
          <path d="M0 0H3V3H0ZM3 3H6V6H3Z" fill="var(--car-carbon-hi)" />
        </pattern>
      </defs>

      <Part id="floor">
        <path d="M398 0V-86C402 -104 416 -122 440 -138L470 -156C480 -160 500 -160 520 -160H806C828 -160 842 -150 852 -130L866 -110L1016 -105V105L866 110L852 130C842 150 828 160 806 160H520C500 160 480 160 470 156L440 138C416 122 402 104 398 86Z" className="car-edge" fill={u("weave")} />
        <Both>
          {/* Tunnel fences at the inlet */}
          {[0, 1, 2, 3].map((i) => (
            <path key={i} d={`M${402 + i * 8} ${-92 - i * 12}C${428 + i * 7} ${-98 - i * 11} ${446 + i * 6} ${-104 - i * 10} ${472 + i * 6} ${-106 - i * 11}`} className="car-line-strong" />
          ))}
          {/* Edge wing and its slots */}
          <path d="M520 -160H806C822 -160 834 -154 842 -144L826 -146H540Z" className="car-fin" />
          {[560, 610, 660, 710, 760].map((x) => (
            <path key={x} d={`M${x} -158L${x + 12} -147`} className="car-line-strong" />
          ))}
          {/* Diffuser strakes */}
          {[22, 44, 66, 88].map((y) => (
            <path key={y} d={`M${934 - y / 4} ${-y * 0.82}L1014 ${-y - 4}`} className="car-line-strong" />
          ))}
          <path d="M880 -108L1016 -103V-107L870 -112Z" className="car-fin" />
        </Both>
      </Part>

      <Part id="suspension">
        <Both>
          {/* Front: lower and upper wishbone, track rod, push rod */}
          <path d="M150 -30L218 -138L228 -138L168 -32ZM286 -40L230 -138L220 -138L268 -39Z" className="car-arm" />
          <path d="M176 -32L214 -134L221 -134L188 -33ZM262 -38L226 -134L219 -134L250 -37Z" className="car-arm car-arm-hi" />
          <path d="M196 -34L240 -136L245 -136L203 -35Z" className="car-arm" />
          <rect x="196" y="-140" width="52" height="16" rx="3" className="car-carbon-solid" />
          <path d="M204 -132H240" className="car-hair" />
          {/* Rear */}
          <path d="M838 -40L934 -120L946 -120L856 -36ZM1010 -24L952 -120L940 -120L992 -24Z" className="car-arm" />
          <path d="M876 -32L934 -116L942 -116L888 -30ZM976 -22L946 -116L938 -116L964 -22Z" className="car-arm car-arm-hi" />
          <path d="M928 -22H952L948 -120H934Z" className="car-arm" />
          <rect x="912" y="-122" width="56" height="17" rx="3" className="car-carbon-solid" />
        </Both>
      </Part>

      <Part id="gearbox" className="car-internal">
        <path d="M716 -34L790 -30L900 -21L962 -18L1040 -8V8L962 18L900 21L790 30L716 34Z" className="car-metal" />
        <path d="M744 -32V32M778 -30V30M812 -28V28M848 -25V25M884 -22V22M930 -19V19" className="car-hair" />
        <circle cx="940" cy="0" r="15" className="car-metal" />
        <circle cx="940" cy="0" r="6" className="car-dark" />
        <path d="M940 -15V-118M940 15V118" className="car-shaft" />
      </Part>

      <Part id="ers" className="car-internal">
        <rect x="508" y="-44" width="66" height="88" rx="5" className="car-cell" />
        {[0, 1, 2, 3].map((r) =>
          [0, 1, 2].map((c) => <rect key={`${r}${c}`} x={514 + c * 19.5} y={-38 + r * 19.6} width="15.5" height="15.6" rx="1.5" className="car-cell-in" />),
        )}
        {/* Motor generators: at the turbocharger and on the crankshaft */}
        <rect x="692" y="-9" width="24" height="18" rx="3" className="car-cell" />
        <rect x="586" y="34" width="34" height="16" rx="3" className="car-cell" />
        <path d="M574 -20C580 -56 640 -60 690 -8M574 30H586" className="car-cable" />
      </Part>

      <Part id="engine" className="car-internal">
        <path d="M584 -40H698L712 -30V30L698 40H584L578 30V-30Z" className="car-metal" />
        <Both>
          <rect x="588" y="-40" width="108" height="26" rx="4" className="car-metal-hi" />
          {[606, 642, 678].map((x) => (
            <g key={x}>
              <circle cx={x} cy="-27" r="10.5" className="car-dark" />
              <circle cx={x} cy="-27" r="6" className="car-metal" />
            </g>
          ))}
          {/* Exhaust primaries into the turbine */}
          {[606, 642, 678].map((x, i) => (
            <path key={x} d={`M${x} -41C${x + 4} ${-56 + i * 3} ${700 - i * 4} ${-56 + i * 4} 716 ${-14 + i}`} className="car-pipe" />
          ))}
        </Both>
        <circle cx="724" cy="0" r="16" className="car-metal-hi" />
        <circle cx="724" cy="0" r="8" className="car-dark" />
        <path d="M740 0H1010" className="car-pipe car-pipe-wide" />
        <path d="M596 0H690" className="car-hair" />
      </Part>

      <Part id="front_wing">
        <Both>
          <path d="M20 0C20 -40 24 -90 38 -132C46 -156 58 -174 72 -188L92 -190C80 -168 70 -146 64 -120C56 -86 54 -46 54 0Z" className="car-edge" fill={u("wing")} />
          {[0, 1, 2].map((i) => {
            const a = 57 + i * 21;
            const b = 74 + i * 21;
            const o = 90 + i * 12;
            const p = 100 + i * 12;
            return (
              <path
                key={i}
                d={`M${a} -20C${a} -56 ${a + 2} -92 ${lerp(a, o, 0.36)} -126C${lerp(a, o, 0.6)} -152 ${o - 8} -174 ${o} -190L${p} -190C${p - 8} -172 ${lerp(b, p, 0.6)} -150 ${lerp(b, p, 0.4)} -126C${b + 3} -94 ${b} -58 ${b} -20Z`}
                className="car-edge"
                fill={i === 1 ? "var(--car-accent)" : u("wing")}
              />
            );
          })}
          {/* End plate and its dive plane */}
          <path d="M66 -189C88 -193 116 -194 141 -190L143 -200C116 -202 88 -201 62 -198Z" className="car-fin" />
          <path d="M86 -200C100 -207 118 -207 132 -201" className="car-line-strong" />
          <path d="M62 -72L122 -74M68 -124L128 -128" className="car-line-strong" />
        </Both>
      </Part>

      <Part id="body" className="car-shell">
        {/* Nose, monocoque, engine cover */}
        <path
          d="M10 0C10 -12 16 -18 28 -19C80 -22 130 -27 176 -33C236 -41 300 -46 360 -52C392 -55 420 -56 450 -56C500 -56 540 -54 580 -48C660 -38 760 -28 860 -19C920 -14 970 -9 1000 -5V5C970 9 920 14 860 19C760 28 660 38 580 48C540 54 500 56 450 56C420 56 392 55 360 52C300 46 236 41 176 33C130 27 80 22 28 19C16 18 10 12 10 0Z"
          className="car-edge"
          fill="var(--car-body-lo)"
        />
        <Both>
          <path d="M10 0C10 -12 16 -18 28 -19C80 -22 130 -27 176 -33C236 -41 300 -46 360 -52C392 -55 420 -56 450 -56C500 -56 540 -54 580 -48C660 -38 760 -28 860 -19C920 -14 970 -9 1000 -5V0Z" fill={u("body")} />
          {/* Livery flash along the nose and the cover */}
          <path d="M120 -26C180 -34 260 -42 356 -51L350 -44C262 -34 186 -27 120 -22Z" fill="var(--car-accent)" />
          <path d="M596 -46C680 -35 780 -26 880 -17L880 -12C780 -19 680 -26 612 -33Z" fill="var(--car-accent)" />
          <path d="M186 -34V-6M306 -47V-24" className="car-line" />
          {/* Mirror */}
          <path d="M392 -55L398 -82" className="car-arm" />
          <path d="M386 -82H410C412 -90 410 -98 406 -101H388C384 -96 383 -88 386 -82Z" className="car-edge" fill="var(--car-body)" />
          {/* Cooling louvres */}
          {[0, 1, 2, 3, 4].map((i) => (
            <path key={i} d={`M${640 + i * 15} ${-32 + i}L${650 + i * 15} ${-20 + i * 0.6}`} className="car-line-strong" />
          ))}
        </Both>
        {/* Airbox, spine and fin */}
        <path d="M506 -17C516 -20 530 -20 540 -17L566 -9L1000 -2V2L566 9L540 17C530 20 516 20 506 17Z" fill="var(--car-body-hi)" className="car-edge" />
        <ellipse cx="510" cy="0" rx="6" ry="14" className="car-dark" />
        <path d="M700 0H1012" className="car-spine" />
        <path d="M40 0H350" className="car-crease" />
      </Part>

      <Part id="side_pods" className="car-shell car-pods">
        <Both>
          <path d="M432 -60C430 -84 432 -112 442 -128C450 -140 462 -146 482 -148C540 -152 600 -150 648 -138C708 -122 764 -92 812 -66C840 -50 866 -38 884 -30L880 -18C800 -26 700 -34 600 -46L520 -55Z" className="car-edge" fill={u("pod")} />
          <path d="M432 -60C430 -84 432 -112 442 -128C450 -140 462 -146 482 -148C540 -152 600 -150 648 -138C708 -122 764 -92 812 -66C840 -50 866 -38 884 -30L880 -18C800 -26 700 -34 600 -46L520 -55Z" fill={u("podx")} />
          {/* Inlet */}
          <path d="M431 -64C429 -86 432 -110 441 -126L452 -128C446 -110 443 -88 445 -64Z" className="car-dark" />
          <path d="M470 -138C540 -143 598 -140 640 -128C690 -112 742 -86 790 -61" className="car-crease" />
          <path d="M520 -62C600 -58 700 -46 800 -34" className="car-line" />
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <path key={i} d={`M${560 + i * 17} ${-72 + i * 1.6}L${570 + i * 17} ${-96 + i * 4.4}`} className="car-line-strong" />
          ))}
        </Both>
      </Part>

      <Part id="cockpit">
        <path d="M374 0C374 -18 388 -29 414 -31C446 -33 480 -30 496 -22V22C480 30 446 33 414 31C388 29 374 18 374 0Z" className="car-dark" />
        <path d="M478 -27C492 -24 500 -14 500 0C500 14 492 24 478 27C484 12 484 -12 478 -27Z" fill="var(--car-carbon-hi)" />
        <circle cx="456" cy="0" r="16.5" fill="var(--car-accent)" className="car-edge" />
        <path d="M444 -11C440 -4 440 4 444 11C448 13 452 13 454 12C450 5 450 -5 454 -12C452 -13 448 -13 444 -11Z" className="car-dark" />
        <rect x="396" y="-13" width="9" height="26" rx="3" className="car-carbon-solid" />
        {/* Halo */}
        <path d="M366 0H398" className="car-halo" />
        <path d="M394 0C398 -28 420 -37 450 -37C474 -37 490 -34 504 -31M394 0C398 28 420 37 450 37C474 37 490 34 504 31" className="car-halo" />
        <path d="M394 0C398 -28 420 -37 450 -37C474 -37 490 -34 504 -31M394 0C398 28 420 37 450 37C474 37 490 34 504 31" className="car-halo-hi" />
      </Part>

      <Part id="rear_wing">
        <path d="M1004 -58C1016 -62 1026 -62 1034 -58V58C1026 62 1016 62 1004 58Z" className="car-edge" fill={u("weave")} />
        <path d="M1000 -7L1052 -5V5L1000 7Z" className="car-carbon-solid" />
        <path d="M1040 -88C1041 -40 1041 40 1040 88H1076C1078 40 1078 -40 1076 -88Z" className="car-edge" fill={u("rear")} />
        <path d="M1081 -90C1083 -40 1083 40 1081 90H1108C1111 40 1111 -40 1108 -90Z" className="car-edge" fill="var(--car-accent)" />
        <path d="M1078 -7H1092V7H1078Z" className="car-carbon-solid" />
        <Both>
          <path d="M1030 -88C1030 -98 1038 -102 1050 -102H1104C1112 -102 1116 -98 1116 -90L1108 -90C1096 -92 1064 -92 1044 -88Z" className="car-fin" />
          <path d="M1058 -88V88" className="car-hair" />
        </Both>
      </Part>

      <Part id="tyres">
        <Both>
          <TyreTop x={148} y={139} w={61} />
          <TyreTop x={868} y={119} w={81} />
          {/* Over-wheel winglet of the front wheels */}
          <path d="M176 -134C196 -146 232 -148 262 -138L264 -132C234 -140 200 -138 178 -129Z" className="car-fin" />
        </Both>
      </Part>
    </g>
  );
}

/** Wheel and tyre from the side. */
function TyreSide({ cx }: { cx: number }) {
  return (
    <g>
      <circle cx={cx} cy={-72} r={72} className="car-tyre" />
      <circle cx={cx} cy={-72} r={62} className="car-tyre-mark" fill="none" />
      <circle cx={cx} cy={-72} r={48} className="car-carbon-solid" />
      <circle cx={cx} cy={-72} r={40} className="car-rim" />
      <circle cx={cx} cy={-72} r={9} className="car-metal" />
      {Array.from({ length: 10 }, (_, i) => {
        const a = (i * Math.PI) / 5;
        return <path key={i} d={`M${(cx + 12 * Math.cos(a)).toFixed(1)} ${(-72 + 12 * Math.sin(a)).toFixed(1)}L${(cx + 38 * Math.cos(a + 0.22)).toFixed(1)} ${(-72 + 38 * Math.sin(a + 0.22)).toFixed(1)}`} className="car-hair" />;
      })}
    </g>
  );
}

/** Side elevation on the same x axis; the ground is y = 0. */
export function CarSide({ Part = Plain }: { Part?: PartWrapper }) {
  const id = useId();
  const u = (n: string) => `url(#${id}${n})`;
  return (
    <g strokeLinejoin="round" strokeLinecap="round">
      <defs>
        <linearGradient id={`${id}s`} gradientUnits="userSpaceOnUse" x1="0" y1="-190" x2="0" y2="-20">
          <stop offset="0" stopColor="var(--car-body-hi)" />
          <stop offset=".5" stopColor="var(--car-body)" />
          <stop offset="1" stopColor="var(--car-body-lo)" />
        </linearGradient>
      </defs>
      <Part id="floor">
        <path d="M398 -34L420 -14H846L880 -14L1016 -52V-44L884 -8H412L398 -22Z" className="car-edge" fill="var(--car-carbon-hi)" />
        <path d="M470 -18H840" className="car-line-strong" />
        <path d="M412 -7H860" className="car-plank" />
      </Part>
      <Part id="gearbox" className="car-internal">
        <path d="M716 -76L860 -82L962 -80L1040 -76V-64L960 -58L860 -40L716 -30Z" className="car-metal" />
        <path d="M760 -76V-33M810 -79V-36M862 -80V-42M912 -79V-49" className="car-hair" />
      </Part>
      <Part id="ers" className="car-internal">
        <rect x="508" y="-58" width="66" height="34" rx="4" className="car-cell" />
        <path d="M530 -58V-24M552 -58V-24" className="car-cable" />
      </Part>
      <Part id="engine" className="car-internal">
        <path d="M580 -28V-74L604 -104H684L712 -78V-28Z" className="car-metal" />
        <path d="M604 -104V-74H684V-104M612 -74V-34M642 -74V-34M672 -74V-34" className="car-hair" />
        <circle cx="722" cy="-92" r="16" className="car-metal-hi" />
        <circle cx="722" cy="-92" r="7" className="car-dark" />
        <path d="M738 -92C820 -94 900 -92 1010 -84" className="car-pipe car-pipe-wide" />
      </Part>
      <Part id="body" className="car-shell">
        <path
          d="M10 -50C12 -60 24 -66 44 -70C120 -86 200 -104 290 -116C320 -120 346 -122 372 -124L388 -118H486L494 -152C498 -176 512 -188 530 -188C552 -188 574 -180 604 -168C700 -134 820 -112 1000 -96L1008 -84C940 -76 880 -64 830 -50H440L396 -52C300 -56 200 -60 120 -52C80 -48 40 -44 22 -44C14 -44 10 -46 10 -50Z"
          className="car-edge"
          fill={u("s")}
        />
        <path d="M56 -66C140 -84 236 -102 340 -112L330 -102C236 -90 150 -72 74 -58Z" fill="var(--car-accent)" />
        <path d="M560 -162C680 -126 820 -106 980 -94C840 -100 700 -112 590 -140Z" fill="var(--car-accent)" />
        <path d="M600 -169L640 -178L980 -122L1000 -96C880 -106 720 -126 600 -169Z" className="car-edge" fill="var(--car-body-lo)" />
        <path d="M494 -154C498 -172 508 -184 522 -186L518 -156Z" className="car-dark" />
        <path d="M378 -120L386 -142H412L408 -128H388" className="car-edge" fill="var(--car-body)" />
      </Part>
      <Part id="side_pods" className="car-shell car-pods">
        <path d="M430 -96C440 -106 470 -108 510 -107C620 -102 730 -72 846 -44L850 -20H520C500 -34 470 -50 440 -62C432 -72 428 -86 430 -96Z" className="car-edge" fill={u("s")} />
        <path d="M431 -95C438 -103 446 -105 458 -106L456 -72L440 -64C433 -72 429 -84 431 -95Z" className="car-dark" />
        <path d="M480 -98C600 -92 720 -62 826 -36" className="car-crease" />
        {[0, 1, 2, 3, 4].map((i) => (
          <path key={i} d={`M${560 + i * 18} ${-88 + i * 4}L${572 + i * 18} ${-74 + i * 4}`} className="car-line-strong" />
        ))}
      </Part>
      <Part id="cockpit">
        <path d="M424 -118C424 -146 438 -156 454 -156C472 -156 482 -146 482 -128V-118Z" fill="var(--car-accent)" className="car-edge" />
        <path d="M425 -140H450V-128H424Z" className="car-dark" />
        <path d="M376 -122L394 -158C430 -166 470 -164 504 -154" className="car-halo" />
        <path d="M376 -122L394 -158C430 -166 470 -164 504 -154" className="car-halo-hi" />
      </Part>
      <Part id="suspension">
        <path d="M168 -78L220 -74L272 -92M168 -92L220 -88L272 -104M872 -74L940 -76L1000 -72M880 -92L940 -88L992 -86" className="car-arm-line" />
      </Part>
      <Part id="front_wing">
        <path d="M16 -22C36 -16 70 -18 100 -30C130 -42 144 -56 152 -66L156 -14C120 -8 60 -8 20 -14Z" className="car-edge" fill="var(--car-body)" />
        <path d="M24 -18C70 -14 112 -26 148 -50M40 -14C84 -10 120 -18 150 -34" className="car-line-strong" />
        <path d="M66 -58L74 -26" className="car-arm-line" />
      </Part>
      <Part id="rear_wing">
        <path d="M1008 -68L1030 -170" className="car-arm-line" />
        <path d="M1024 -178C1026 -186 1036 -190 1048 -190H1112C1118 -190 1120 -186 1119 -178L1112 -128C1100 -110 1070 -96 1040 -64L1012 -58C1020 -90 1026 -130 1024 -178Z" className="car-edge" fill="var(--car-body-lo)" />
        <path d="M1036 -166C1060 -160 1080 -166 1104 -182" className="car-accent-line" />
        <path d="M1032 -146C1056 -140 1080 -146 1106 -160" className="car-line-strong" />
        <path d="M1006 -84C1016 -80 1026 -82 1036 -90" className="car-line-strong" />
      </Part>
      <Part id="tyres">
        <TyreSide cx={220} />
        <TyreSide cx={940} />
      </Part>
    </g>
  );
}
