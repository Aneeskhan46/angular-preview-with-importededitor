import {
  Component,
  signal,
  ElementRef,
  OnInit,
  OnDestroy,
  ViewChild,
  AfterViewInit,
} from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { CKEditorModule, ChangeEvent } from '@ckeditor/ckeditor5-angular';
import {
  ClassicEditor,
  Bold,
  Essentials,
  Italic,
  Paragraph,
  Undo,
  Plugin,
  ButtonView,
  Widget,
  toWidget,
} from 'ckeditor5';
import * as React from 'react';
import { createRoot, Root } from 'react-dom/client';
// @ts-ignore
import { CustomMathEditor } from 'digi-mathchem-editor';

// MathInlinePlugin for beautiful rendering of Math/Chem formulas in CKEditor
export class MathInlinePlugin extends Plugin {
  static get pluginName() {
    return 'MathInlinePlugin';
  }

  static get requires() {
    return [Widget];
  }

  init() {
    const editor = this.editor;

    // Register schema
    editor.model.schema.register('mathInline', {
      isInline: true,
      isObject: true,
      allowWhere: '$text',
      allowAttributes: ['latex'],
    });

    editor.model.schema.addChildCheck((context, childDefinition) => {
      if (childDefinition.name === 'mathInline') {
        return true;
      }
      return undefined;
    });

    // Editing Downcast (How it looks IN the editor while editing)
    editor.conversion.for('editingDowncast').elementToElement({
      model: 'mathInline',
      view: (modelElement, { writer }) => {
        const latex = (modelElement.getAttribute('latex') as string) || '';
        const widgetId = 'math-' + Math.random().toString(36).substr(2, 9);
        (window as any).__ckMathWidgets = (window as any).__ckMathWidgets || new Map();
        (window as any).__ckMathWidgets.set(widgetId, modelElement);

        const container = writer.createContainerElement('span', {
          class: 'ck-math-widget ck-math-inline-word',
          contenteditable: 'false',
          'data-math-id': widgetId,
          'data-latex': latex,
        });

        const rawElement = writer.createRawElement(
          'span',
          {
            class: 'ck-math-widget-inner',
            style:
              'display:inline-block;vertical-align:middle;margin:0 2px;cursor:pointer;width:auto;max-width:100%;pointer-events:none;',
          },
          (domElement) => {
            const mf = document.createElement('math-field') as any;
            mf.setAttribute('read-only', '');
            mf.setAttribute('math-virtual-keyboard-policy', 'manual');
            mf.setAttribute('tabindex', '-1');
            mf.style.display = 'inline-block';
            mf.style.width = 'auto';
            mf.style.maxWidth = '100%';
            mf.style.verticalAlign = 'middle';
            mf.style.border = 'none';
            mf.style.background = 'transparent';
            mf.style.outline = 'none';
            mf.style.fontSize = 'inherit';
            mf.style.minHeight = 'auto';
            mf.style.padding = '0 2px';
            mf.style.margin = '0';
            mf.style.pointerEvents = 'none';

            const setLatex = () => {
              if (!mf.isConnected) {
                requestAnimationFrame(setLatex);
                return;
              }
              let displayLatex = latex.replace(
                /\\placeholder(?:\[[^\]]*\])?\{((?:[^{}]*|\{[^{}]*\})*)\}/g,
                (match: any, content: string) => {
                  return content.trim() === '' ? '\\quad ' : content;
                },
              );
              let stripped = '';
              let si = 0;
              const needle = '\\text{';
              while (si < displayLatex.length) {
                const pos = displayLatex.indexOf(needle, si);
                if (pos === -1) {
                  stripped += displayLatex.slice(si);
                  break;
                }
                stripped += displayLatex.slice(si, pos);
                let depth = 1;
                let sj = pos + needle.length;
                while (sj < displayLatex.length && depth > 0) {
                  if (displayLatex[sj] === '{') depth++;
                  else if (displayLatex[sj] === '}') depth--;
                  sj++;
                }
                stripped += displayLatex.slice(pos + needle.length, sj - 1);
                si = sj;
              }
              displayLatex = stripped;
              if (
                displayLatex.includes('\\enclose') &&
                /^\\ce\{[\s\S]*\}$/i.test(displayLatex.trim())
              ) {
                displayLatex = displayLatex.trim().replace(/^\\ce\{([\s\S]*)\}$/i, '$1');
              }
              if (mf.setValue) {
                mf.setValue(displayLatex, { silenceNotifications: true });
              } else {
                mf.value = displayLatex;
              }
            };

            if (customElements.get('math-field')) {
              requestAnimationFrame(setLatex);
            } else {
              customElements.whenDefined('math-field').then(() => requestAnimationFrame(setLatex));
            }

            domElement.appendChild(mf);

            const bindContainer = () => {
              const containerEl = domElement.parentElement;
              if (!containerEl) return;
              containerEl.addEventListener(
                'dblclick',
                (e: MouseEvent) => {
                  if (e.button !== 0) return;
                  e.preventDefault();
                  e.stopPropagation();
                  const widgetEl = (e.target as Element).closest('.ck-math-widget');
                  if (!widgetEl) return;
                  const mathId = widgetEl.getAttribute('data-math-id');
                  const clickedLatex = widgetEl.getAttribute('data-latex') || '';
                  const clickedModel = (window as any).__ckMathWidgets?.get(mathId);
                  const callbacks = editor.config.get('mathChemCallbacks') as any;

                  // determine mode
                  const mode = clickedLatex.includes('\\ce{') ? 'chem' : 'math';
                  if (callbacks) {
                    if (mode === 'chem' && callbacks.openChemEditor)
                      callbacks.openChemEditor(editor, clickedLatex, clickedModel);
                    else if (callbacks.openMathEditor)
                      callbacks.openMathEditor(editor, clickedLatex, clickedModel);
                  }
                },
                { capture: true },
              );
            };
            bindContainer();
            requestAnimationFrame(bindContainer);
          },
        );
        writer.insert(writer.createPositionAt(container, 0), rawElement);
        return toWidget(container, writer, { label: 'math formula' });
      },
    });

    // Dblclick listener on the document root
    const viewDocument = editor.editing.view.document;
    this.listenTo(
      viewDocument,
      'dblclick',
      (evt, data: any) => {
        const widgetEl = (data.domTarget as Element).closest('.ck-math-widget');
        if (!widgetEl || data.domEvent.button !== 0) return;
        evt.stop();
        data.preventDefault();
        const mathId = widgetEl.getAttribute('data-math-id');
        const clickedLatex = widgetEl.getAttribute('data-latex') || '';
        const clickedModel = (window as any).__ckMathWidgets?.get(mathId);
        const callbacks = editor.config.get('mathChemCallbacks') as any;
        const mode = clickedLatex.includes('\\ce{') ? 'chem' : 'math';
        if (callbacks) {
          if (mode === 'chem' && callbacks.openChemEditor)
            callbacks.openChemEditor(editor, clickedLatex, clickedModel);
          else if (callbacks.openMathEditor)
            callbacks.openMathEditor(editor, clickedLatex, clickedModel);
        }
      },
      { priority: 'high' },
    );

    // Data Downcast (How it looks in the raw HTML saved output)
    editor.conversion.for('dataDowncast').elementToElement({
      model: 'mathInline',
      view: (modelElement, { writer }) => {
        const latex = (modelElement.getAttribute('latex') as string) || '';
        const span = writer.createContainerElement('span', {
          class: 'math-tex',
          'data-latex': latex,
          style: 'display:inline;',
        });
        let displayLatex = latex;
        if (displayLatex.includes('\\enclose') && /^\\ce\{[\s\S]*\}$/i.test(displayLatex.trim())) {
          displayLatex = displayLatex.trim().replace(/^\\ce\{([\s\S]*)\}$/i, '$1');
        }
        writer.insert(writer.createPositionAt(span, 0), writer.createText(displayLatex));
        return span;
      },
    });

    // Upcast (How it reads from raw HTML back into editor)
    editor.conversion.for('upcast').elementToElement({
      view: {
        name: 'span',
        classes: 'math-tex',
      },
      model: (viewElement, { writer }) => {
        const latex =
          (viewElement.getAttribute('data-latex') as string) ||
          (viewElement.getChild(0) as any)?.data ||
          '';
        return writer.createElement('mathInline', { latex });
      },
    });
  }
}

// Custom Plugin for toolbar buttons
class MathChemPlugin extends Plugin {
  init() {
    const editor = this.editor;
    const callbacks = editor.config.get('mathChemCallbacks') as any;

    editor.ui.componentFactory.add('mathEditor', (locale) => {
      const view = new ButtonView(locale);
      view.set({
        label: 'Math Editor',
        icon: '<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><text y="20" font-size="20">∑</text></svg>',
        tooltip: true,
      });
      view.on('execute', () => {
        if (callbacks && callbacks.openMathEditor) callbacks.openMathEditor(editor);
      });
      return view;
    });

    editor.ui.componentFactory.add('chemEditor', (locale) => {
      const view = new ButtonView(locale);
      view.set({
        label: 'Chem Editor',
        icon: '<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><text y="20" font-size="20">⚗</text></svg>',
        tooltip: true,
      });
      view.on('execute', () => {
        if (callbacks && callbacks.openChemEditor) callbacks.openChemEditor(editor);
      });
      return view;
    });
  }
}

import { MathjaxDirective } from './mathjax.directive';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, FormsModule, CKEditorModule, MathjaxDirective],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App implements AfterViewInit, OnDestroy {
  protected readonly title = signal('my-angular-app');
  public Editor = ClassicEditor;

  @ViewChild('editorContainer', { static: false }) editorContainer!: ElementRef;
  private root!: Root;

  // State for editor bridging
  private activeEditorInstance: any = null;
  private activeModelElement: any = null;
  private currentLatex: string = '';

  public config = {
    licenseKey: 'GPL',
    toolbar: ['undo', 'redo', '|', 'bold', 'italic', '|', 'mathEditor', 'chemEditor'],
    plugins: [Bold, Essentials, Italic, Paragraph, Undo, MathChemPlugin, MathInlinePlugin],
    mathChemCallbacks: {
      openMathEditor: (editor: any, latex: string = '', modelElement: any = null) =>
        this.openEditor('math', editor, latex, modelElement),
      openChemEditor: (editor: any, latex: string = '', modelElement: any = null) =>
        this.openEditor('chem', editor, latex, modelElement),
    },
  };
  public inputText =
    '<p>Click the <span class="math-tex" data-latex="\\sum"></span> icon to add math!</p>';

  ngAfterViewInit() {
    if (this.editorContainer) {
      this.root = createRoot(this.editorContainer.nativeElement);
      this.renderReactComponent(false, 'math');
    }
  }

  ngOnDestroy() {
    if (this.root) {
      this.root.unmount();
    }
  }

  private openEditor(
    mode: string,
    editorInstance: any,
    latex: string = '',
    modelElement: any = null,
  ) {
    this.activeEditorInstance = editorInstance;
    this.activeModelElement = modelElement;
    this.currentLatex = latex;
    this.renderReactComponent(true, mode);
  }

  private closeEditor(mode: string) {
    this.renderReactComponent(false, mode);
  }

  private renderReactComponent(isOpen: boolean, mode: string) {
    if (!this.root) return;

    this.root.render(
      React.createElement(CustomMathEditor as any, {
        isOpen: isOpen,
        mode: mode,
        initialValue: this.currentLatex,
        onInsert: (latex: string) => {
          if (this.activeEditorInstance) {
            this.activeEditorInstance.model.change((writer: any) => {
              if (this.activeModelElement) {
                // Update existing math widget
                writer.setAttribute('latex', latex, this.activeModelElement);
              } else {
                // Insert new math widget at cursor
                const insertPosition =
                  this.activeEditorInstance.model.document.selection.getFirstPosition();
                writer.insertElement('mathInline', { latex }, insertPosition);
              }
            });
          }
          this.closeEditor(mode);
        },
        onClose: () => {
          this.closeEditor(mode);
        },
      }),
    );
  }
}
