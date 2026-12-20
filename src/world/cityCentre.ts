import type * as THREE from 'three';
import { civicById } from '../config/civic';
import type { Physics } from '../core/physics';
import type { ItemModel } from '../economy/catalog';
import { CivicHall, FONT_EN } from './civicHall';
import type { Materials } from './materials';
import { itemModel } from './tenantBuilding';

/**
 * The City Center tower: three floors (registration, market, booking), the market's sample goods,
 * a live board on the ground and top floors, and a sign sending visitors to the Bank for the wallet.
 */
const SAMPLES: Partial<Record<string, { model: ItemModel[]; colour: string }>> = {
  furniture: { model: ['chair', 'plant'], colour: '#b9773f' },
  tech: { model: ['laptop', 'router'], colour: '#38c6f4' },
};

export class CityCentre extends CivicHall {
  constructor(scene: THREE.Scene, physics: Physics, mats: Materials) {
    super(scene, physics, mats, civicById('centre'), 'city-centre');
    this.setBoard({ startups: 0, free: 0, online: false });
  }

  protected override extras(): void {
    for (const s of this.stations) {
      const kit = SAMPLES[s.id];
      if (!kit) continue;
      kit.model.forEach((kind, i) => {
        const m = itemModel(kind, kit.colour);
        m.position.set(s.x - 2.8 + i * 5.6, this.y(s.floor), s.z + 0.3);
        this.root.add(m);
      });
    }
    // Services: a waiting bench and a plant on each floor.
    const bench = itemModel('sofa', '#5fbf7a');
    bench.position.set(18, this.y(1), -66);
    this.root.add(bench);
    for (const [x, f] of [[19, 0], [-19, 1], [19, 2]] as const) {
      const p = itemModel('plant', '#3f8a3f');
      p.position.set(x, this.y(f), -50);
      this.root.add(p);
    }
    // Directional sign to City Bank next door.
    const toBank = this.sign(3.4, 0.9, 'DEPOSIT CASH & ATMs → CITY BANK', '', '#d97706', 0.7);
    toBank.position.set(this.b.x1 - this.b.wall - 0.03, this.y(0) + 2.2, -52);
    toBank.rotation.y = -Math.PI / 2;
    toBank.name = 'to-bank-sign';
    for (const f of [0, 2]) {
      const board = this.canvasPlane(7, 3.2, 1024, () => {}, 0.8);
      board.mesh.position.set(f === 0 ? 12 : -12, this.y(f) + 2.4, this.b.z0 + this.b.wall + 0.03);
      this.boards.push(board);
    }
  }

  /** Live Job Centre board: open job roles, vacant slots, and online status. */
  setBoard(s: { startups: number; free: number; online: boolean }): void {
    for (const b of this.boards) {
      const g = b.canvas.getContext('2d')!;
      const { width: w, height: h } = b.canvas;
      g.fillStyle = '#0f172a';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#0f766e';
      g.fillRect(0, 0, w, 12);
      g.textAlign = 'left';
      g.textBaseline = 'middle';
      g.fillStyle = s.online ? '#34d399' : '#f59e0b';
      g.beginPath();
      g.arc(54, 68, 16, 0, Math.PI * 2);
      g.fill();
      g.font = `700 40px ${FONT_EN}`;
      g.fillText(s.online ? 'JOB CENTRE · LIVE' : 'JOB CENTRE · CITY DESK', 86, 70);
      g.fillStyle = '#ffffff';
      g.font = `800 116px ${FONT_EN}`;
      g.fillText(String(s.startups), 40, 210);
      g.fillText(String(s.free), 540, 210);
      g.fillStyle = '#94a3b8';
      g.font = `600 34px ${FONT_EN}`;
      g.fillText('active jobs', 40, 300);
      g.fillText('open vacancies', 540, 300);
      g.fillStyle = '#cbd5e1';
      g.font = `500 30px ${FONT_EN}`;
      g.fillText('Press E at any desk or press P to open Phone → Jobs', 40, 396);
      g.fillText('Deposit pocket cash safely next door at City Bank', 40, h - 28);
      b.tex.needsUpdate = true;
    }
  }
}
