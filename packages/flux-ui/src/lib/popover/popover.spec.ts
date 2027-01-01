import { popoverOpen, showBeside } from './popover';

describe('showBeside', () => {
  let menu: HTMLElement;
  let trigger: HTMLButtonElement;
  let open: boolean;

  beforeEach(() => {
    document.body.innerHTML = '';
    open = false;
    menu = document.createElement('div');
    menu.setAttribute('popover', 'manual');
    // jsdom has no popover API
    Object.assign(menu, { showPopover: () => open = true, hidePopover: () => open = false });
    const matches = menu.matches.bind(menu);
    menu.matches = (selector: string) => selector === ':popover-open' ? open : matches(selector);
    trigger = document.createElement('button');
    trigger.getBoundingClientRect = () => ({ top: 100, bottom: 130, left: 300, right: 400, width: 100, height: 30, x: 300, y: 100, toJSON: () => ({}) });
    document.body.append(trigger, menu);
  });

  it('shows the menu below its trigger and closes it on Escape', () => {
    const onClose = jest.fn();
    showBeside(menu, trigger, onClose);

    expect(open).toBe(true);
    expect(popoverOpen()).toBe(true);
    expect(menu.style.top).toBe('136px');

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(open).toBe(true);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));

    expect(open).toBe(false);
    expect(popoverOpen()).toBe(false);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes on a press outside, not on one inside the menu or the trigger', () => {
    const close = showBeside(menu, trigger);

    menu.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
    trigger.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
    expect(open).toBe(true);

    document.body.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
    expect(open).toBe(false);
    close();
    expect(popoverOpen()).toBe(false);
  });

  it('keeps 6px from the trigger by default and takes a gap option, 0 for flush', () => {
    showBeside(menu, trigger);
    expect(menu.style.top).toBe('136px');
    document.body.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));

    showBeside(menu, trigger, undefined, { gap: 0 });
    expect(menu.style.top).toBe('130px');
    document.body.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));

    showBeside(menu, trigger, undefined, { gap: 12 });
    expect(menu.style.top).toBe('142px');
  });
});
