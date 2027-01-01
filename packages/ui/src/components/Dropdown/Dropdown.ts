import { LitElement, css, html } from 'lit';
import { define } from '../../define';

export type DropdownContent = {
  href: string;
  name: string;
  icon?: unknown;
  onclick?: () => void;
};

export class ChessDropdown extends LitElement {
  static properties = {
    label: {},
    contents: { attribute: false },
  };

  static styles = css`
    :host {
      display: inline-flex;
    }
    .trigger {
      all: unset;
      box-sizing: border-box;
      display: inline-flex;
      align-items: center;
      gap: 0.5rem;
      height: 2.5rem;
      padding: 0 0.75rem;
      cursor: pointer;
      font-size: var(--text-small);
      color: var(--color-foreground);
      border: var(--border-width-medium) solid var(--color-default);
      border-radius: var(--radius-medium);
    }
    .trigger:focus-visible {
      outline: 2px solid var(--color-focus);
      outline-offset: 2px;
    }
    [popover] {
      position: fixed;
      inset: auto;
      margin: 0;
      min-width: 12rem;
      padding: 0.25rem;
      border: none;
      color: var(--color-foreground);
      background: var(--color-content1);
      border-radius: var(--radius-large);
      box-shadow: var(--shadow-medium);
    }
    a {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      padding: 0.375rem 0.5rem;
      font-size: var(--text-small);
      color: inherit;
      text-decoration: none;
      border-radius: var(--radius-small);
    }
    a:hover,
    a:focus-visible {
      outline: none;
      background: var(--color-default-100);
    }
  `;

  declare label: string;
  declare contents: DropdownContent[];

  constructor() {
    super();
    this.label = '';
    this.contents = [];
  }

  private get trigger() {
    return this.renderRoot.querySelector('.trigger') as HTMLElement;
  }

  private get menu() {
    return this.renderRoot.querySelector('[popover]') as HTMLElement;
  }

  private place = (e: Event) => {
    if ((e as ToggleEvent).newState !== 'open') return;
    const rect = this.trigger.getBoundingClientRect();
    this.menu.style.top = `${rect.bottom + 4}px`;
    this.menu.style.right = `${window.innerWidth - rect.right}px`;
  };

  private select(e: Event, item: DropdownContent) {
    this.menu.hidePopover();
    if (!item.onclick) return;
    e.preventDefault();
    item.onclick();
  }

  render() {
    return html`
      <button class="trigger" part="trigger" popovertarget="menu">
        <slot name="start"></slot>${this.label}
      </button>
      <div id="menu" popover role="menu" @beforetoggle=${this.place}>
        ${this.contents.map(
          (item) =>
            html`<a
              role="menuitem"
              href=${item.href}
              @click=${(e: Event) => this.select(e, item)}
              >${item.icon}${item.name}</a
            >`,
        )}
      </div>
    `;
  }
}

define('chess-dropdown', ChessDropdown);
