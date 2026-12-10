import 'reflect-metadata';
import { App } from '@microphi/flux';
import { RatingPanel } from './rating-panel.component';
import { StarRating } from './star-rating.component';

@App({ declarations: [RatingPanel, StarRating] })
class TestApp {}

type Panel = HTMLElement & { controller: RatingPanel };

const settle = () => new Promise((resolve) => setTimeout(resolve));

describe('rating-panel', () => {
  let panel: Panel;
  const stars = () => panel.shadowRoot!.querySelector('star-rating')!.shadowRoot!;
  const summary = () => panel.shadowRoot!.querySelector('h3')!.textContent;

  beforeEach(async () => {
    sessionStorage.clear();
    panel = document.createElement('rating-panel') as Panel;
    document.body.appendChild(panel);
    await settle();
    await settle();
  });

  afterEach(() => panel.remove());

  it('renders the child with the input passed down, and the pipe', () => {
    expect(TestApp).toBeDefined();
    expect(stars().querySelectorAll('button')).toHaveLength(5);
    expect(summary()).toBe('not rated');
    expect(panel.controller.summaryText).toBe('not rated');
  });

  it('updates from the child output, and the child from the parent', async () => {
    (stars().querySelectorAll('button')[2] as HTMLButtonElement).click();
    await settle();
    expect(summary()).toBe('3/5');
    expect(stars().querySelectorAll('button.on')).toHaveLength(3);
    expect(stars().querySelector('button')!.getAttribute('aria-label')).toBe('Rate 1 of 5');
    // stored as JSON under <ClassName>_###_<property>
    expect(sessionStorage.getItem('RatingPanel_###_rating')).toBe('3');
  });

  it('handles key events from the stars', async () => {
    stars().querySelector('button')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    await settle();
    expect(summary()).toBe('1/5');
  });

  it('re-renders a property assigned from a timer', () => {
    expect(panel.shadowRoot!.querySelector('p.hint')!.textContent).toBe('Use the arrow keys too');
  });
});
