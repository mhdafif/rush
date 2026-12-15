import * as THREE from "three";

import type { KeyClass } from "./layout";

export interface LegendColors {
  alpha: string;
  mod: string;
  acc: string;
}

interface LegendEntry {
  label: string;
  shift?: string;
  cls: KeyClass;
}

const SIZE = 2048;
const CELL = 128;
const PER_ROW = SIZE / CELL;
const FONT = "'Geist Variable', Inter, system-ui, sans-serif";

export class LegendAtlas {
  readonly texture: THREE.CanvasTexture;
  private readonly canvas: HTMLCanvasElement;
  private readonly entries: LegendEntry[] = [];
  private colors: LegendColors | null = null;
  private readonly onRedraw: () => void;
  private disposed = false;

  constructor(onRedraw: () => void) {
    this.onRedraw = onRedraw;
    this.canvas = document.createElement("canvas");
    this.canvas.width = SIZE;
    this.canvas.height = SIZE;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 8;
    void document.fonts.ready.then(() => {
      if (this.disposed) return;
      if (this.colors) {
        this.draw(this.colors);
        this.onRedraw();
      }
    });
  }

  register(entry: LegendEntry): number {
    this.entries.push(entry);
    return this.entries.length - 1;
  }

  applyUv(geometry: THREE.PlaneGeometry, cell: number) {
    const col = cell % PER_ROW;
    const row = Math.floor(cell / PER_ROW);
    const uv = geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(
        i,
        (col + uv.getX(i)) / PER_ROW,
        1 - (row + 1) / PER_ROW + uv.getY(i) / PER_ROW
      );
    }
    uv.needsUpdate = true;
  }

  draw(colors: LegendColors) {
    this.colors = colors;
    const g = this.canvas.getContext("2d");
    if (!g) return;
    g.clearRect(0, 0, SIZE, SIZE);
    g.textAlign = "center";
    g.textBaseline = "middle";
    this.entries.forEach((e, i) => {
      const cx = (i % PER_ROW) * CELL + CELL / 2;
      const cy = Math.floor(i / PER_ROW) * CELL + CELL / 2;
      g.fillStyle =
        e.cls === "acc"
          ? colors.acc
          : e.cls === "mod"
            ? colors.mod
            : colors.alpha;
      if (e.shift) {
        g.font = `600 40px ${FONT}`;
        g.fillText(e.shift, cx, cy - 24);
        g.font = `600 46px ${FONT}`;
        g.fillText(e.label, cx, cy + 22);
      } else if (e.label.length === 1) {
        g.font = `600 62px ${FONT}`;
        g.fillText(e.label, cx, cy);
      } else {
        g.font = `600 38px ${FONT}`;
        g.fillText(e.label, cx, cy);
      }
    });
    this.texture.needsUpdate = true;
  }

  dispose() {
    this.disposed = true;
    this.texture.dispose();
  }
}
