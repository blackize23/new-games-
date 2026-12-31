/** Seconds without a step forward after which the run counts as frozen: longer than any slow picture, shorter than a breath. */
const STILL = 0.15;

/**
 * Follows the run of the shooter as the picture shows it. The stands rise only while he comes closer: when the run is taken back, or a
 * pause freezes it, they let go; when he moves again they rise again, from where he is.
 */
export class RunUp {
  private at = 0;
  private still = 0;
  private rising = false;

  /** One picture later: `rise` when the stands must start, `fall` when they must let go, null when nothing changes. */
  follow(run01: number, dt: number): 'rise' | 'fall' | null {
    if (run01 > this.at) {
      this.at = run01;
      this.still = 0;
      if (this.rising) return null;
      this.rising = true;
      return 'rise';
    }
    const back = run01 < this.at;
    this.at = run01;
    this.still += dt;
    if (!this.rising || (!back && this.still < STILL)) return null;
    this.rising = false;
    return 'fall';
  }

  /** The stands have let go for another reason. The run goes on from where it is. */
  release(): void { this.rising = false; this.still = 0; }

  /** Nobody is running. */
  reset(): void { this.release(); this.at = 0; }
}
