import { Group, type Scene, type WebGLRenderer } from 'three';
import type { QualitySettings, StadiumId, TeamDef } from '../core/contracts';
import type { EventBus } from '../core/EventBus';
import { createCrowd } from '../crowd';
import { createLightRig } from '../lighting';
import { createStadium } from '../stadium';
import { createNetView } from '../stadium/net';
import type { CrowdView, FrameContext, GameSystem, LightRig, NetView, StadiumView } from './viewContracts';

/** A complete venue: stadium, net, crowd and light rig, built and thrown away together. */
export class Arena implements GameSystem {
  readonly object = new Group();
  readonly stadium: StadiumView;
  readonly net: NetView;
  readonly crowd: CrowdView;
  readonly lights: LightRig;

  constructor(readonly id: StadiumId, quality: QualitySettings, bus: EventBus) {
    this.stadium = createStadium(id, quality, bus);
    this.net = createNetView(quality);
    this.crowd = createCrowd(this.stadium.seats, quality, bus);
    this.lights = createLightRig(this.stadium, quality);
    this.object.name = 'arena';
    this.object.add(this.stadium.object, this.net.object, this.crowd.object, this.lights.object);
  }

  /** Put the venue in the scene with its background, fog and environment light. */
  install(scene: Scene, renderer: WebGLRenderer): void {
    scene.add(this.object);
    this.lights.apply(scene, renderer);
  }

  setTeams(home: TeamDef, away: TeamDef): void { this.crowd.setTeams(home.colors, away.colors); }

  update(frame: FrameContext): void {
    this.stadium.update(frame);
    this.net.update(frame);
    this.crowd.update(frame);
    this.lights.update(frame);
  }

  dispose(): void {
    this.object.removeFromParent();
    this.lights.dispose();
    this.crowd.dispose();
    this.net.dispose();
    this.stadium.dispose();
  }
}
