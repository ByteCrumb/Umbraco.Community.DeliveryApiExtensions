import {UmbElementMixin} from '@umbraco-cms/backoffice/element-api';
import {
  css, html, LitElement, nothing,
} from 'lit';
import {customElement, state} from 'lit/decorators.js';

import {KebabCaseAttributesMixin} from '../mixins/kebab-case-attributes.mixin';
import { UMB_DOCUMENT_WORKSPACE_CONTEXT, type UmbDocumentVariantModel } from '@umbraco-cms/backoffice/document';
import { UMB_WORKSPACE_SPLIT_VIEW_CONTEXT } from '@umbraco-cms/backoffice/workspace';
import { UMB_MEDIA_WORKSPACE_CONTEXT } from '@umbraco-cms/backoffice/media';
import { PublishableVariantStateModel } from '@umbraco-cms/backoffice/external/backend-api';
import { API_PREVIEW_CONTEXT, ApiPreviewContentType, ApiPreviewContext } from '../contexts/api-preview.context';
import { UMB_PROPERTY_DATASET_CONTEXT } from '@umbraco-cms/backoffice/property';
import { UmbRequestReloadChildrenOfEntityEvent, UmbRequestReloadStructureForEntityEvent } from '@umbraco-cms/backoffice/entity-action';
import { UMB_ACTION_EVENT_CONTEXT } from '@umbraco-cms/backoffice/action';
import { ApiPreviewContentChangedEvent } from '../events/api-preview-content-changed';

/**
 * The Delivery Api Extensions Preview element.
 */
@customElement('bc-api-preview')
export default class ApiPreviewElement extends UmbElementMixin(KebabCaseAttributesMixin(LitElement)) {
  static styles = css`
    :host {
        display: flex;
        flex-direction: column;
        gap: 1rem;
    }

    @media (min-width: 1024px) {
      :host {
        flex-direction: row;
      }

      :host > * {
        flex: 1;
      }
     }
  `;

  #apiPreviewContext = new ApiPreviewContext(this);

  #documentVariants?: Array<UmbDocumentVariantModel>;

  @state()
  private _hasPreview = false;

  @state()
  private _isPublished = false;

  constructor(){
    super();
    this.provideContext(API_PREVIEW_CONTEXT, this.#apiPreviewContext);

    this.consumeContext(UMB_PROPERTY_DATASET_CONTEXT, (instance) => {
      const currentVariant = instance?.getVariantId();
      this.#apiPreviewContext?.setCulture(currentVariant?.culture ?? undefined);
      this.#apiPreviewContext?.setSegment(currentVariant?.segment ?? undefined);
    });

    this.consumeContext(UMB_WORKSPACE_SPLIT_VIEW_CONTEXT, (context) => {
      this.observe(context?.variantId, (variantId) => {
        if (!variantId) return;
        const culture = variantId.culture ?? undefined;
        const segment = variantId.segment ?? undefined;
        if (culture === this.#apiPreviewContext.getCulture() && segment === this.#apiPreviewContext.getSegment()) return;

        this.#apiPreviewContext.setCulture(culture);
        this.#apiPreviewContext.setSegment(segment);
        this.#updateDocumentState();
        this.#onContentChanged();
      }, '_observeSplitViewVariantId');
    });

    this.consumeContext(UMB_DOCUMENT_WORKSPACE_CONTEXT, (context) => {
      if(!context) return;
      this._hasPreview = true;
      this.#apiPreviewContext?.setType(ApiPreviewContentType.Document);

      this.observe(
        context.unique,
        (unique) => {
          this.#apiPreviewContext?.setUniqueId(unique!);
        }
      );

      this.observe(context.variants, (variants) => {
        this.#documentVariants = variants;
        this.#updateDocumentState();
			});
    });

    // Media context
    this.consumeContext(UMB_MEDIA_WORKSPACE_CONTEXT, (context) => {
      if(!context) return;
      this.#apiPreviewContext?.setType(ApiPreviewContentType.Media);
      this._hasPreview = false;

      this.observe(
        context.unique,
        (unique) => {
          if(!unique) return;
          this.#apiPreviewContext?.setUniqueId(unique);
        }
      );

      this.observe(context.isNew, (isNew) => {
        this._isPublished = !isNew;
      });
    });

    // Listen to Umbraco events triggered on save
    this.consumeContext(UMB_ACTION_EVENT_CONTEXT, (instance) => {
			instance?.removeEventListener(
				UmbRequestReloadChildrenOfEntityEvent.TYPE,
				this.#onContentChanged as EventListener,
			);

			instance?.removeEventListener(
				UmbRequestReloadStructureForEntityEvent.TYPE,
				this.#onContentChanged as EventListener,
			);

			instance?.addEventListener(
				UmbRequestReloadChildrenOfEntityEvent.TYPE,
				this.#onContentChanged as EventListener,
			);

			instance?.addEventListener(
				UmbRequestReloadStructureForEntityEvent.TYPE,
				this.#onContentChanged as EventListener,
			);
		});
  }

  #onContentChanged = () => {
		this.#apiPreviewContext.dispatchEvent(new ApiPreviewContentChangedEvent());
	};

  #updateDocumentState() {
    if (!this.#documentVariants) return;

    const currentVariant = this.#documentVariants.find((variant) => variant.culture === (this.#apiPreviewContext.getCulture() ?? null));
    const state = currentVariant?.state;

    this._hasPreview = !!(state && state !== PublishableVariantStateModel.NOT_CREATED);
    this._isPublished = state === PublishableVariantStateModel.PUBLISHED || state === PublishableVariantStateModel.PUBLISHED_PENDING_CHANGES;
  }

  render() {
    return html`
      ${this._hasPreview ? html`
        <bc-api-preview-section headline="Preview" preview></bc-api-preview-section>
      ` : nothing}
      ${this._isPublished ? html`
        <bc-api-preview-section headline="Published"></bc-api-preview-section>
      ` : nothing}
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'bc-api-preview': ApiPreviewElement;
  }
}
