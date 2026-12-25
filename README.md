# PIC18 Pipeline Lab

### 👉 [Open the live lab](https://mohammed-saray.github.io/pic18-pipeline-simulator/)

![HTML](https://img.shields.io/badge/built%20with-HTML%20%2B%20SVG%20%2B%20JS-orange)
![Offline](https://img.shields.io/badge/runs-offline-brightgreen)
![Dependencies](https://img.shields.io/badge/dependencies-0-brightgreen)
[![License: MIT](https://img.shields.io/badge/license-MIT-yellow.svg)](LICENSE)

An interactive teaching model of the PIC18 Harvard architecture. The signal map shows how the CPU can fetch an instruction from Flash and access RAM in the same instruction cycle.

## Run the lab

Open `index.html` in a browser or choose **Open in Integrated Browser** from its editor tab in VS Code. The lab uses HTML, CSS, SVG and JavaScript and runs offline.

Choose **Next cycle** to step through the instructions or **Play** to run the sequence. Select a live component card or a circle to inspect its role and current value. Use the timeline to revisit any cycle. On eligible desktops, the M7 AI.G orbital component navigator opens by default with the original logo linking to Instagram; its icon toggles the static grid. The center reticle restores the logo without changing the inspected component: choose a component to move it to the center while its fixed live values and diagram remain unchanged. The pause icon stops the orbit, the speed selector offers 1×, 2×, and 3×, and nearby pointer interaction slows motion. Keyboard focus pauses it; mobile and reduced-motion preferences keep the static grid. Four icon-only quick links jump to the actual signal map, component inspector, instruction timeline, and datasheet notes, without resetting the simulation.

| Cycle | Fetch | Execute |
| --- | --- | --- |
| 1 | `MOVLW 0x25` | — |
| 2 | `MOVWF 0x40, ACCESS` | Load `0x25` into WREG |
| 3 | `INCF 0x40, F, ACCESS` | Write `0x25` from WREG to RAM address `0x40` |
| 4 | — | Read and increment RAM at `0x40` to `0x26` |

The lab models three sequential, single-word instructions and displays register values after each instruction cycle. The diagram and timing are simplified for teaching.

Reference: [Microchip PIC18FXX2 data sheet](https://ww1.microchip.com/downloads/en/devicedoc/39564c.pdf), section 4.2 and the instruction set summary.

## Who it's for

- Students learning microcontrollers and computer architecture (fetch/execute overlap, Harvard vs. von Neumann).
- Teachers who want a visual to project in class: step forward and back through each instruction cycle.

## Local regression test

Run `node tests/smoke.mjs` from this directory using Node.js 26+ and Chrome. The test starts an isolated headless Chrome profile, checks all four cycles, component selection, timeline, play/pause, Arabic/English responsive layouts, keyboard access, pointer reading guide, orbital selection, speed and slowdown, keyboard pause, reduced motion, and browser errors. Set `CHROME_EXE` if Chrome is installed elsewhere. No npm packages, sign-in, or network access are required by the lab.

## Contributing

Ideas for more instructions (branches, `CALL`/`RETURN`, flushing the pipeline) are welcome. Open an issue or a pull request.

## License

[MIT](LICENSE)
