import { restClock, restSeconds } from '../rest';

describe('rest timer', () => {
  it('starts from the plan, or 90 s, or 60 s for body weight', () => {
    expect(restSeconds({ planned: 120, rir: null })).toBe(120);
    expect(restSeconds({ planned: null, rir: null })).toBe(90);
    expect(restSeconds({ planned: null, rir: null, bodyweight: true })).toBe(60);
  });

  it('rests longer after a hard set and shorter after an easy one', () => {
    expect(restSeconds({ planned: 120, rir: 0 })).toBe(180);
    expect(restSeconds({ planned: 120, rir: 1 })).toBe(150);
    expect(restSeconds({ planned: 120, rir: 2 })).toBe(120);
    expect(restSeconds({ planned: 120, rir: 5 })).toBe(90);
  });

  it('stays between 30 s and 5 min, in 15 s steps', () => {
    expect(restSeconds({ planned: 20, rir: 5 })).toBe(30);
    expect(restSeconds({ planned: 280, rir: 0 })).toBe(300);
    expect(restSeconds({ planned: 100, rir: null }) % 15).toBe(0);
  });

  it('shows time left, then time over', () => {
    expect(restClock(90)).toBe('1:30');
    expect(restClock(0)).toBe('0:00');
    expect(restClock(-12)).toBe('+0:12');
  });
});
