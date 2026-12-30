import { describe, expect, it, vi } from 'vitest';
import { EventBus } from '../../../src/core/EventBus';

describe('EventBus', () => {
  it('delivers payloads in subscription order', () => {
    const bus = new EventBus();
    const seen: string[] = [];
    bus.on('pressure:change', (e) => seen.push(`a${e.value}`));
    bus.on('pressure:change', (e) => seen.push(`b${e.value}`));
    bus.emit('pressure:change', { value: 1 });
    expect(seen).toEqual(['a1', 'b1']);
  });

  it('unsubscribes one handler only', () => {
    const bus = new EventBus();
    const [a, b] = [vi.fn(), vi.fn()];
    const off = bus.on('ui:click', a);
    bus.on('ui:click', b);
    off();
    off();
    bus.emit('ui:click', {});
    expect(a).not.toHaveBeenCalled();
    expect(b).toHaveBeenCalledTimes(1);
  });

  it('tolerates handlers that subscribe or leave while an event is being delivered', () => {
    const bus = new EventBus();
    const late = vi.fn();
    const off = bus.on('ui:back', () => { off(); bus.on('ui:back', late); });
    bus.emit('ui:back', {});
    expect(late).not.toHaveBeenCalled();
    bus.emit('ui:back', {});
    expect(late).toHaveBeenCalledTimes(1);
  });

  it('forgets everything on clear', () => {
    const bus = new EventBus();
    const h = vi.fn();
    bus.on('ui:deny', h);
    bus.clear();
    bus.emit('ui:deny', {});
    expect(h).not.toHaveBeenCalled();
  });
});
