import { TestBed } from '@angular/core/testing';
import { ProgressBarComponent } from './progress-bar.component';

describe('ProgressBarComponent', () => {
  const montar = (total: number, done: number, failed = 0) => {
    const fixture = TestBed.createComponent(ProgressBarComponent);
    fixture.componentRef.setInput('label', 'Avance');
    fixture.componentRef.setInput('total', total);
    fixture.componentRef.setInput('done', done);
    fixture.componentRef.setInput('failed', failed);
    fixture.componentRef.setInput('valueText', `${done + failed} / ${total}`);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  it('pinta lo hecho y lo fallido como tramos sobre el total', () => {
    const host = montar(200, 150, 10);
    expect(host.querySelector('.progress__value')?.textContent).toBe('160 / 200');
    expect(host.querySelector<HTMLElement>('.progress__fill--done')!.style.width).toBe('75%');
    expect(host.querySelector<HTMLElement>('.progress__fill--failed')!.style.width).toBe('5%');
    const bar = host.querySelector('[role="progressbar"]')!;
    expect(bar.getAttribute('aria-valuenow')).toBe('160');
    expect(bar.getAttribute('aria-valuemax')).toBe('200');
  });

  it('sin total no llena nada y nunca pasa del 100 %', () => {
    expect(montar(0, 0).querySelector<HTMLElement>('.progress__fill--done')!.style.width).toBe('0%');
    const host = montar(10, 9, 5);
    expect(host.querySelector<HTMLElement>('.progress__fill--done')!.style.width).toBe('90%');
    expect(host.querySelector<HTMLElement>('.progress__fill--failed')!.style.width).toBe('10%');
  });
});
